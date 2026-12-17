import {
  Advice, Appointment, Consult, ConsultMessage, Dates, DocKind, Doctor, Holiday, LocalFile, MAX_FILE_BYTES, MessageKind, OpenSlot,
  Person, PERSON_CATEGORY_LABEL, RELATION_LABEL, RequestKind, Rules, SEX_LABEL, MOBILITY_LABEL, ServiceType, Source, UserProfile, serviceLabel,
  NO_SCAN_DETAILS, SERVICE_TYPES, type ScanDetails,
} from "../model";
import type { PatientDriver } from "./driver";

const strip = <T extends { id: string }>(x: T) => {
  const { id: _id, ...rest } = x;
  return rest;
};

/** Same as Person.summary in Models.kt, e.g. "Male, 62 y · Veteran · Self of Sub Maj X · No. 123 · 5 Grenadiers". */
export function personSummary(p: Person) {
  const military = p.category !== "CIVIL";
  return [
    `${SEX_LABEL[p.sex]}, ${p.age} y`,
    p.mobility !== "WALKING" ? MOBILITY_LABEL[p.mobility] : null,
    PERSON_CATEGORY_LABEL[p.category],
    military && p.servingName.trim() ? `${RELATION_LABEL[p.relation]} of ${[p.servingRank, p.servingName].filter((x) => x.trim()).join(" ")}` : null,
    military && p.serviceNumber.trim() ? `No. ${p.serviceNumber}` : null,
    military && p.unit.trim() ? p.unit : null,
  ].filter(Boolean).join(" · ");
}

/** Same as Messages.preview in the app. */
export function preview(kind: MessageKind, text: string, fileName: string) {
  return kind === "VOICE" ? "Voice note" : kind === "ADVICE" ? "Advice and prescription" : kind === "FILE" ? (fileName || "File") : text.slice(0, 80);
}

export const canTeleconsult = (d: Doctor) => !!d.uid;
export const isActive = (a: Appointment) => a.status === "REQUESTED" || a.status === "CONFIRMED" || a.status === "CHECKED_IN";

/** Everything a patient can do. Writes exactly what FirebaseRepository.kt writes. */
export class PatientActions {
  constructor(readonly d: PatientDriver, readonly user: UserProfile) {}

  private get uid() { return this.user.uid; }

  private baseAppointment(person: Person): Omit<Appointment, "id" | keyof ScanDetails> {
    return {
      patientId: this.uid, patientName: person.name, type: "OPD_CONSULT", dateTime: 0, doctorName: "", status: "REQUESTED",
      notes: "", queueNumber: 0, createdAt: Date.now(), requisitionUrl: "", requisitionName: "", doctorId: "",
      personId: person.id, source: "OPD", priorityReason: "", patientConfirmedAt: 0,
    };
  }

  /** PET and gamma scans: a request with the requisition form, no date. Staff plan the date. */
  async requestScan(person: Person, type: ServiceType, form: LocalFile, notes: string, source: Source, priorityReason: string, details: ScanDetails = NO_SCAN_DETAILS) {
    const url = await this.d.saveFile(this.uid, form);
    const pet = SERVICE_TYPES[type].category === "PET";
    const scan = Object.fromEntries(Object.entries(details).map(([k, v]) => [k, String(v).trim()])) as ScanDetails;
    await this.d.add("appointments", {
      ...this.baseAppointment(person), ...scan, petCategory: pet ? scan.petCategory : "", type, notes, requisitionUrl: url, requisitionName: form.name, source, priorityReason: priorityReason.trim(),
    });
  }

  /** OPD: the patient picks the doctor and one of their OPD days. */
  async requestOpd(person: Person, dateTime: number, doctor: Doctor, notes: string, holidays: Holiday[]) {
    const err = Rules.validateDate(dateTime, holidays);
    if (err) throw new Error(err);
    await this.d.add("appointments", {
      ...this.baseAppointment(person), type: "OPD_CONSULT", dateTime, doctorName: doctor.name, doctorId: doctor.id, notes,
    });
  }

  /** First time the patient opens a report (lets staff archive it sooner). Quiet: never shows an error. */
  async markReportOpened(r: { id: string; openedAt: number }) {
    if (r.openedAt) return;
    await this.d.update("reports", r.id, { openedAt: Date.now() }).catch(() => undefined);
  }

  /** The patient asks to have an archived report back in the app. */
  askReportAgain(r: { id: string }) {
    return this.d.update("reports", r.id, { reRequestedAt: Date.now() });
  }

  confirmAttendance(a: Appointment) {
    return this.d.update("appointments", a.id, { patientConfirmedAt: Date.now() });
  }

  async claimSlot(slot: OpenSlot, waiting: Appointment) {
    try {
      await this.d.update("openSlots", slot.id, { status: "CLAIMED", claimedBy: this.uid, claimedByName: this.user.name, claimedAppointmentId: waiting.id });
    } catch {
      throw new Error("Sorry, someone was just a little quicker. We'll keep looking for a time for you.");
    }
  }

  submitChange(a: Appointment, kind: RequestKind, preferredDate: number, reason: string, newDoctor: Doctor | null) {
    return this.d.add("changeRequests", {
      appointmentId: a.id, patientId: this.uid, patientName: a.patientName || this.user.name, appointmentLabel: serviceLabel(a.type),
      kind, preferredDate, reason, status: "PENDING", staffNote: "", createdAt: Date.now(),
      newDoctorId: newDoctor?.id ?? "", newDoctorName: newDoctor?.name ?? "",
    });
  }

  /**
   * Saves a family profile. [before] is the profile as it was and [visits] the patient's own appointments: a
   * corrected name is carried onto that person's scan requests and visits that still show the old spelling, as in
   * FirebaseRepository.kt. Their other details (age, hospital ID, rank, unit…) are read from the profile itself.
   */
  async savePerson(p: Person, before?: Person, visits: Appointment[] = []) {
    // Link details are written by staff only (round 16); the driver merges, so they are kept as they are.
    const { mergedInto: _m, linkedAccountId: _l, linkedAt: _a, linkedByName: _b, ...rest } = strip(p);
    const name = p.name.trim();
    const data = { ...rest, name, accountId: p.accountId || this.uid, createdAt: p.createdAt || Date.now() };
    const id = await this.d.set("people", p.id || null, data);
    const oldName = before?.name.trim() ?? "";
    if (before?.id && oldName && name && oldName !== name) {
      for (const a of visits) {
        if (a.personId === before.id && a.patientId === this.uid && a.patientName.trim() === oldName) {
          await this.d.update("appointments", a.id, { patientName: name });
        }
      }
    }
    return id;
  }

  async uploadDocument(kind: DocKind, file: LocalFile, note: string) {
    if (file.bytes.length > MAX_FILE_BYTES) throw new Error("Files can be up to 5 MB.");
    const fileUrl = await this.d.saveFile(this.uid, file);
    await this.d.add("documents", {
      patientId: this.uid, patientName: this.user.name, kind, fileName: file.name, fileUrl, note, uploadedAt: Date.now(), reviewed: false,
    });
  }

  /** "How I'm feeling" for the therapy team: a document with no file. */
  sendConditionUpdate(note: string) {
    return this.d.add("documents", {
      patientId: this.uid, patientName: this.user.name, kind: "CONDITION_UPDATE", fileName: "Condition update", fileUrl: "", note,
      uploadedAt: Date.now(), reviewed: false,
    });
  }

  markRead(id: string) {
    return this.d.update("notifications", id, { read: true }).catch(() => undefined);
  }

  // ---------- Teleconsultation ----------

  private async addMessage(c: Pick<Consult, "id">, m: Omit<ConsultMessage, "id">) {
    await this.d.addMessage(c.id, { ...m });
    await this.d.update("consults", c.id, { lastMessageAt: m.createdAt, lastMessageBy: m.fromUid, lastMessagePreview: preview(m.kind, m.text, m.fileName) });
  }

  private msg(name: string, kind: MessageKind, extra: Partial<ConsultMessage> = {}): Omit<ConsultMessage, "id"> {
    return {
      fromUid: this.uid, fromName: name, fromDoctor: false, kind, text: "", fileUrl: "", fileName: "", mime: "", durationSec: 0,
      advice: null as Advice | null, createdAt: Date.now(), ...extra,
    };
  }

  async startConsult(person: Person, doctor: Doctor, preferredDate: number, question: string, files: LocalFile[]) {
    if (!canTeleconsult(doctor)) throw new Error(`${doctor.name} is not taking teleconsultations yet.`);
    const now = Date.now();
    const c: Omit<Consult, "id"> = {
      patientId: this.uid, personId: person.id, patientName: person.name, patientSummary: person.age > 0 ? personSummary(person) : "",
      doctorId: doctor.id, doctorUid: doctor.uid, doctorName: doctor.name, preferredDate, question, status: "OPEN",
      createdAt: now, closedAt: 0, closedBy: "", movedToDoctorName: "", lastMessageAt: now, lastMessageBy: this.uid, lastMessagePreview: "",
    };
    const id = await this.d.add("consults", c);
    await this.addMessage({ id }, this.msg(person.name, "TEXT", { text: question }));
    for (const f of files) {
      const url = await this.d.saveFile(this.uid, f);
      await this.addMessage({ id }, this.msg(person.name, "FILE", { fileUrl: url, fileName: f.name, mime: f.mime }));
    }
    return id;
  }

  async send(c: Consult, kind: MessageKind, text: string, file?: LocalFile, durationSec = 0) {
    if (c.status !== "OPEN") throw new Error("This teleconsultation is closed.");
    const url = file ? await this.d.saveFile(c.patientId, file) : "";
    await this.addMessage(c, this.msg(c.patientName, kind, { text, fileUrl: url, fileName: file?.name ?? "", mime: file?.mime ?? "", durationSec }));
  }

  closeConsult(c: Consult) {
    return this.d.update("consults", c.id, { status: "CLOSED", closedAt: Date.now(), closedBy: this.uid });
  }

  /** Moves an open consult to another doctor: copies only the patient's own messages, then closes the old one. */
  async switchDoctor(c: Consult, doctor: Doctor) {
    if (!canTeleconsult(doctor)) throw new Error(`${doctor.name} is not taking teleconsultations yet.`);
    const mine = (await this.d.messagesOnce(c.id))
      .filter((m) => m.fromUid === c.patientId)
      .sort((a, b) => Number(a.createdAt) - Number(b.createdAt));
    const now = Date.now();
    const fresh = {
      ...strip(c), doctorId: doctor.id, doctorUid: doctor.uid, doctorName: doctor.name, createdAt: now, status: "OPEN",
      closedAt: 0, closedBy: "", movedToDoctorName: "", preferredDate: Dates.today(),
    };
    const id = await this.d.add("consults", fresh);
    for (const m of mine) {
      const { id: _id, ...rest } = m;
      await this.addMessage({ id }, rest as unknown as Omit<ConsultMessage, "id">);
    }
    await this.d.update("consults", c.id, { status: "CLOSED", closedAt: Date.now(), closedBy: this.uid, movedToDoctorName: doctor.name });
    return id;
  }
}
