import {
  Appointment, AppointmentStatus, ChangeRequest, Dates, Doctor, LocalFile, MAX_FILE_BYTES, Messages,
  PatientDocument, Rules, ServiceType, UserProfile, Holiday, serviceLabel, OpenSlot, isScan,
} from "./model";

export type Collection =
  | "users" | "appointments" | "changeRequests" | "reports" | "documents" | "doctors" | "holidays" | "notifications" | "openSlots";

export type Row = Record<string, unknown> & { id: string };

/**
 * The few storage operations the dashboard needs. Implemented by FirebaseDriver (live, the same
 * Firestore project as the Android app) and DemoDriver (sample data in memory).
 */
export interface Driver {
  readonly isDemo: boolean;
  onAuth(cb: (user: UserProfile | null) => void): () => void;
  signIn(email: string, password: string): Promise<UserProfile>;
  signOut(): Promise<void>;
  sendPasswordReset(email: string): Promise<void>;

  /** Live list of a collection. For "users" only patients are returned. */
  listen(col: Collection, cb: (rows: Row[]) => void, onError: (e: Error) => void): () => void;
  get(col: Collection, id: string): Promise<Row | null>;
  add(col: Collection, data: Record<string, unknown>): Promise<string>;
  update(col: Collection, id: string, patch: Record<string, unknown>): Promise<void>;
  set(col: Collection, id: string | null, data: Record<string, unknown>): Promise<string>;
  remove(col: Collection, id: string): Promise<void>;

  /** Stores a file and returns its reference ("fs://id"). */
  saveFile(patientId: string, file: LocalFile): Promise<string>;
  fetchFile(ref: string): Promise<LocalFile>;
}

const strip = <T extends { id: string }>(x: T) => {
  const { id: _id, ...rest } = x;
  return rest;
};

/** Staff actions, written once on top of a Driver. Same behaviour as FirebaseRepository.kt. */
export class Staff {
  constructor(readonly d: Driver) {}

  private notify(userId: string, [title, body]: [string, string]) {
    return this.d.add("notifications", { userId, title, body, createdAt: Date.now(), read: false });
  }

  async setStatus(a: Appointment, status: AppointmentStatus, queueNumber = a.queueNumber) {
    await this.d.update("appointments", a.id, { status, queueNumber });
    const msg = Messages.statusMessage({ ...a, queueNumber }, status);
    if (msg) await this.notify(a.patientId, msg);
  }

  async schedule(patient: UserProfile, type: ServiceType, dateTime: number, doctorName: string, notes: string, holidays: Holiday[]) {
    const err = Rules.validateDate(dateTime, holidays);
    if (err) throw new Error(err);
    const appt: Omit<Appointment, "id"> = {
      patientId: patient.uid, patientName: patient.name, type, dateTime, doctorName,
      status: "CONFIRMED", notes, queueNumber: 0, createdAt: Date.now(), requisitionUrl: "", requisitionName: "", doctorId: "",
    };
    await this.d.add("appointments", appt);
    await this.notify(patient.uid, [Messages.scheduledTitle(type), Messages.scheduledBody(type, dateTime)]);
  }

  async resolveRequest(r: ChangeRequest, approve: boolean, staffNote: string) {
    await this.d.update("changeRequests", r.id, { status: approve ? "APPROVED" : "DECLINED", staffNote });
    if (approve) {
      const row = await this.d.get("appointments", r.appointmentId);
      if (row) {
        const a = row as unknown as Appointment;
        const plannedScan = isScan(a.type) && a.dateTime > Date.now() && (a.status === "CONFIRMED" || a.status === "REQUESTED");
        // A planned scan that is given up frees its time for someone else waiting for the same scan.
        if (plannedScan && a.dateTime > 0) await this.openSlot(a);
        if (isScan(a.type) && r.kind === "RESCHEDULE") {
          // Scans go back to the planning queue; staff choose the new date.
          await this.d.update("appointments", a.id, { dateTime: 0, status: "REQUESTED", queueNumber: 0 });
        } else {
          const updated = Rules.applyApprovedRequest(a, r);
          await this.d.update("appointments", a.id, { dateTime: updated.dateTime, status: updated.status });
        }
      }
    }
    await this.notify(r.patientId, Messages.requestResolved(r, approve, staffNote));
  }

  private openSlot(a: Appointment) {
    const slot: Omit<OpenSlot, "id"> = {
      type: a.type, dateTime: a.dateTime, doctorName: a.doctorName, sourceAppointmentId: a.id, status: "OPEN",
      claimedBy: "", claimedByName: "", claimedAppointmentId: "", createdAt: Date.now(),
    };
    return this.d.add("openSlots", slot);
  }

  /** Gives each waiting scan request a date and time, and tells each patient. */
  async plan(requests: Appointment[], dateTime: number, doctorName: string, holidays: Holiday[]) {
    const err = Rules.validateDate(dateTime, holidays);
    if (err) throw new Error(err);
    for (const a of requests) await this.confirmAt(a, dateTime, doctorName);
  }

  private async confirmAt(a: Appointment, dateTime: number, doctorName: string) {
    await this.d.update("appointments", a.id, { dateTime, doctorName, status: "CONFIRMED" });
    await this.notify(a.patientId, [Messages.scheduledTitle(a.type), Messages.scheduledBody(a.type, dateTime)]);
  }

  /** Confirms a patient's claim on a freed slot: their waiting request gets that time. */
  async fillSlot(slot: OpenSlot) {
    const row = await this.d.get("appointments", slot.claimedAppointmentId);
    if (!row) throw new Error("The patient's request was not found. Release the slot instead.");
    await this.confirmAt(row as unknown as Appointment, slot.dateTime, slot.doctorName);
    await this.d.update("openSlots", slot.id, { status: "FILLED" });
  }

  /** Gives a freed slot straight to a waiting request chosen by staff. */
  async giveSlot(slot: OpenSlot, a: Appointment) {
    await this.confirmAt(a, slot.dateTime, slot.doctorName);
    await this.d.update("openSlots", slot.id, {
      status: "FILLED", claimedBy: a.patientId, claimedByName: a.patientName, claimedAppointmentId: a.id,
    });
  }

  releaseSlot(slot: OpenSlot) {
    return this.d.update("openSlots", slot.id, { status: "OPEN", claimedBy: "", claimedByName: "", claimedAppointmentId: "" });
  }

  withdrawSlot(slot: OpenSlot) {
    return this.d.update("openSlots", slot.id, { status: "WITHDRAWN" });
  }

  async publishReport(a: Appointment, summary: string, file: LocalFile | null) {
    if (file && file.bytes.length > MAX_FILE_BYTES) throw new Error("Files can be up to 5 MB.");
    const fileUrl = file ? await this.d.saveFile(a.patientId, file) : "";
    await this.d.add("reports", {
      patientId: a.patientId, appointmentId: a.id, title: serviceLabel(a.type), summary, fileUrl, readyAt: Date.now(),
    });
    await this.setStatus(a, "REPORT_READY");
  }

  async markReviewed(doc: PatientDocument) {
    await this.d.update("documents", doc.id, { reviewed: true });
    await this.notify(doc.patientId, Messages.documentReviewed(doc));
  }

  saveDoctor(doc: Doctor) {
    return this.d.set("doctors", doc.id || null, strip(doc));
  }

  removeDoctor(id: string) {
    return this.d.remove("doctors", id);
  }

  async addHoliday(date: number, name: string) {
    const day = Dates.startOfDay(date);
    await this.d.add("holidays", { date: day, name });
    await this.notify("", Messages.holiday(day, name));
  }

  removeHoliday(id: string) {
    return this.d.remove("holidays", id);
  }
}
