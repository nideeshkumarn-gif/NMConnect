import {
  Appointment, AppointmentStatus, ChangeRequest, Dates, Doctor, LocalFile, MAX_FILE_BYTES, Messages,
  PatientDocument, Rules, ServiceType, Holiday, UserProfile, serviceLabel, OpenSlot, isScan, scanDayFor, Person, Report, ScanDay, FollowUp, Source, Consult, ConsultMessage, Cycle, TherapyPlan, FollowUpRequest, NO_SCAN_DETAILS, ScanDetails, slotRecipients, AppNotification, announces, reopens, shouldSayOpen,
} from "./model";
import type { FileMeta } from "./storage";
import { staffRoleLabel } from "./staffRoles";
import { fillBlanks } from "./linking";
import { describeChanges, personChanges } from "./personEdit";
import { DELETE_BY_ACCOUNT, DELETE_BY_APPOINTMENT, DELETE_BY_PERSON, addRecord, auditDetail, fileRefs, samePatient, type DeletePlan } from "./personDelete";
import { describeRuleChanges, FDG_SETTINGS_ID, type FdgRules } from "./fdgSuggest";
import { AuditText } from "./auditLog";
import { STORE, notificationLink, testAuditDetail, type TestItem } from "./testItems";

/** Records that belong to one patient profile (personId) and move with it when staff link it to an app account. */
const PERSON_RECORDS = ["appointments", "reports", "followUpRequests", "followUps", "therapyPlans"] as const;
/** Records that hang off an appointment (they follow it on unlink even if made after the link). */
const APPOINTMENT_RECORDS = ["reports", "followUpRequests", "followUps"] as const;
const fsRefs = (r: Row) => [r.requisitionUrl, r.fileUrl].filter((u): u is string => typeof u === "string" && u.startsWith("fs://"));

export type Collection =
  | "users" | "appointments" | "changeRequests" | "reports" | "documents" | "doctors" | "holidays" | "notifications" | "openSlots" | "people" | "scanDays" | "followUps" | "consults" | "therapyPlans" | "followUpRequests" | "staffNotes" | "teamPosts" | "appMeta" | "settings" | "patientNotices" | "enquiries" | "closedAccounts" | "files";

export type Row = Record<string, unknown> & { id: string };

/** What the audit log records: a staff member opening a patient's file, taking a patient list out of the app, or booking and changing visits. */
export type AuditAction = "VIEW_FILE" | "EXPORT_WORKLIST" | "PRINT_SCHEDULE" | "EXPORT_LIST" | "STAFF_CHANGE" | "NOTIFY_SLOT" | "LINK_PATIENT" | "UNLINK_PATIENT" | "EDIT_PATIENT" | "FDG_SETTINGS" | "DELETE_PATIENT" | "DELETE_STAFF" | "REACTIVATE_ACCOUNT" | "DELETE_ITEM"
  // Who added a patient, gave, moved, took off or cancelled an appointment, changed a visit's status or answered a request.
  | "ADD_PATIENT" | "BOOK" | "WAITLIST" | "CHANGE_DATE" | "CHANGE_TIME" | "UNPLAN" | "CANCEL" | "STATUS" | "ANSWER_REQUEST";
export type AuditInfo = { fileRef?: string; fileName?: string; patientId?: string; detail?: string };
export type AuditEntry = AuditInfo & { id: string; action: AuditAction; byUid: string; byName: string; at: number };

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

  /** Live list of a collection, optionally where field == value. For "users" only patients are returned. */
  listen(col: Collection, cb: (rows: Row[]) => void, onError: (e: Error) => void, where?: [string, string]): () => void;
  /** consults/{id}/messages, live. */
  listenMessages(consultId: string, cb: (rows: Row[]) => void, onError: (e: Error) => void): () => void;
  addMessage(consultId: string, data: Record<string, unknown>): Promise<string>;
  /** followUpRequests/{id}/replies, live. */
  listenReplies(requestId: string, cb: (rows: Row[]) => void, onError: (e: Error) => void): () => void;
  addReply(requestId: string, data: Record<string, unknown>): Promise<string>;
  /** A subcollection such as teamPosts/{id}/comments, live. */
  listenSub(col: Collection, id: string, sub: string, cb: (rows: Row[]) => void, onError: (e: Error) => void): () => void;
  addSub(col: Collection, id: string, sub: string, data: Record<string, unknown>): Promise<string>;
  removeSub(col: Collection, id: string, sub: string, subId: string): Promise<void>;
  /** A subcollection such as followUpRequests/{id}/replies, read once. */
  readSub(col: Collection, id: string, sub: string): Promise<Row[]>;
  /** Adds `by` to a number field (safe when two people do it at once), plus any other fields. */
  increment(col: Collection, id: string, field: string, by: number, extra?: Record<string, unknown>): Promise<void>;
  /** Everyone with a staff login, for @tagging: rows with uid, name, staffRole, admin. With `includeFormer`, also
   *  accounts whose staff access was removed (role FORMER_STAFF), for the Admin's staff page. */
  listenStaff(cb: (rows: Row[]) => void, onError: (e: Error) => void, includeFormer?: boolean): () => void;
  /**
   * Admin only: makes a new login (email + starting password) without signing the Admin out, then writes its
   * users/{uid} record (`record`). Returns the new uid. Fails with auth/email-already-in-use if the email has a login.
   */
  createLogin(email: string, password: string, record: Record<string, unknown>): Promise<string>;
  /** The signed-in person changes their own password (checked against the current one) and clears mustChangePassword. */
  changePassword(current: string, next: string): Promise<void>;
  /** The signed-in staff member. */
  currentUser(): UserProfile | null;
  get(col: Collection, id: string): Promise<Row | null>;
  add(col: Collection, data: Record<string, unknown>): Promise<string>;
  update(col: Collection, id: string, patch: Record<string, unknown>): Promise<void>;
  set(col: Collection, id: string | null, data: Record<string, unknown>): Promise<string>;
  remove(col: Collection, id: string): Promise<void>;

  /** Stores a file and returns its reference ("fs://id"). */
  saveFile(patientId: string, file: LocalFile): Promise<string>;
  fetchFile(ref: string): Promise<LocalFile>;
  /** Rows of a collection where field == value, read once from the server. */
  query(col: Collection, field: string, value: string): Promise<Row[]>;
  /** Sets which patient account may open a stored file (files/{id}.patientId; "" = staff only). */
  setFileOwner(ref: string, patientId: string): Promise<void>;

  /** Adds an entry to the append-only audit log (best effort: never blocks or fails the action). */
  audit(action: AuditAction, info?: AuditInfo): void;
  /** The latest audit entries, newest first. */
  listenAudit(max: number, cb: (rows: AuditEntry[]) => void, onError: (e: Error) => void): () => void;
  // Storage meter and archiving (round 10).
  /** Size records of files created after `since` (0 = every file). Reads the files/{id} records only, never chunks. */
  listFiles(since: number): Promise<FileMeta[]>;
  /** How many documents a collection holds (an aggregate count: about 1 read per 1000 documents). */
  countDocs(col: string): Promise<number>;
  /** Deletes a stored file (its chunks, then its record). Returns its size record, or null if it was not there. */
  deleteFile(ref: string): Promise<FileMeta | null>;
  /** Merges `data` into col/id only if its `field` still equals `expected` (missing = 0). True if written. */
  setIf(col: Collection, id: string, field: string, expected: number, data: Record<string, unknown>): Promise<boolean>;
}

const strip = <T extends { id: string }>(x: T) => {
  const { id: _id, ...rest } = x;
  return rest;
};

/** Staff actions, written once on top of a Driver. Same behaviour as FirebaseRepository.kt. */
export class Staff {
  constructor(readonly d: Driver) {}

  private async notify(userId: string, [title, body]: [string, string]) {
    if (!userId) return; // patient added by staff, without the app
    await this.d.add("notifications", { userId, title, body, createdAt: Date.now(), read: false });
  }

  /** A message to every patient (userId ""). Kept apart from notify, which skips a blank id. */
  private async tellEveryone([title, body]: [string, string]) {
    await this.d.add("notifications", { userId: "", title, body, createdAt: Date.now(), read: false });
  }

  private async deleteBroadcasts(match: (n: AppNotification) => boolean) {
    const rows = await this.d.query("notifications", "userId", "");
    for (const n of rows.filter((r) => match(r as unknown as AppNotification))) await this.d.remove("notifications", n.id);
  }

  /** Puts an archived report's PDF back in the app (from the archive file) and tells the patient. */
  async restoreReport(r: Report, file: LocalFile) {
    const url = await this.d.saveFile(r.patientId, file);
    await this.d.update("reports", r.id, { fileUrl: url, archivedAt: 0, reRequestedAt: 0, restoredAt: Date.now() });
    await this.notify(r.patientId, Messages.reportRestored(r));
  }

  /**
   * Admin only (enforced by the database rules): gives or removes staff access, sets the job title or admin rights
   * of users/{uid}, and writes a STAFF_CHANGE line in the access log.
   */
  async changeStaff(target: { uid: string; name: string }, patch: { role?: "STAFF" | "FORMER_STAFF"; staffRole?: string; admin?: boolean }, detail: string) {
    const me = this.d.currentUser();
    const data: Record<string, unknown> = { ...patch, staffUpdatedAt: Date.now(), staffUpdatedBy: me?.name ?? "" };
    if (patch.role === "FORMER_STAFF") data.admin = false;
    await this.d.update("users", target.uid, data);
    this.d.audit("STAFF_CHANGE", { detail: `${target.name}: ${detail}` });
  }

  /**
   * Admin only: adds a new colleague in one step. Makes their login with the starting password the Admin chose and
   * gives staff access with the job title. They must change the password when they first sign in.
   */
  async createStaff(f: { name: string; email: string; staffRole: string; password: string }) {
    const me = this.d.currentUser();
    const email = f.email.trim().toLowerCase();
    const now = Date.now();
    const uid = await this.d.createLogin(email, f.password, {
      name: f.name.trim(), email, phone: "", role: "STAFF", hospitalId: "", staffRole: f.staffRole, admin: false,
      mustChangePassword: true, createdAt: now, createdBy: me?.name ?? "", staffUpdatedAt: now, staffUpdatedBy: me?.name ?? "",
    });
    this.d.audit("STAFF_CHANGE", { detail: `${f.name.trim()}: new staff account made (${email}) as ${staffRoleLabel(f.staffRole)}` });
    return uid;
  }

  /**
   * Admin only: emails a colleague who forgot their password a Firebase link to choose a new one. Only for a current
   * staff login (role STAFF), never a patient account; writes a STAFF_CHANGE line in the access log. Their old password
   * keeps working until they use the link.
   */
  async resetStaffPassword(target: { name: string; email: string; role: string }) {
    const email = target.email.trim().toLowerCase();
    if (target.role !== "STAFF" || !email) throw new Error("A reset email can only be sent to a current staff login.");
    if (!this.d.isDemo) await this.d.sendPasswordReset(email);
    this.d.audit("STAFF_CHANGE", { detail: `${target.name}: password reset email sent (${email})` });
  }

  /**
   * Admin only: permanently deletes a staff entry that was made by mistake (usually a wrong email). Allowed only for
   * someone who has never signed in (still has their starting password), is not an Admin and is not the person
   * deleting; the database rules check the same. Their unused Firebase login stays (the browser can't delete another
   * person's login without Cloud Functions) but has no access to anything. Writes a DELETE_STAFF line in the access log.
   */
  async deleteStaff(target: { uid: string; name: string; email: string; role: string; admin: boolean; mustChangePassword: boolean }) {
    const why = staffDeleteBlock(target, this.d.currentUser()?.uid ?? "");
    if (why) throw new Error(why);
    await this.d.remove("users", target.uid);
    this.d.audit("DELETE_STAFF", { detail: `${target.name}: staff entry deleted (${target.email.trim().toLowerCase()}), never signed in` });
  }

  async setStatus(a: Appointment, status: AppointmentStatus, queueNumber = a.queueNumber) {
    // statusBy: who made this change, so the day list can show "Checked in by Arun · Technologist".
    await this.d.update("appointments", a.id, { status, queueNumber, statusBy: this.d.currentUser()?.uid ?? "", statusAt: Date.now() });
    const msg = Messages.statusMessage({ ...a, queueNumber }, status);
    if (msg) await this.notify(a.patientId, msg);
    const ward = status === "CONFIRMED" && a.dateTime > 0 ? Messages.wardNote(a.source) : null;
    if (ward) await this.notify(a.patientId, ward);
    if (status !== a.status) this.d.audit(status === "CANCELLED" ? "CANCEL" : "STATUS", { detail: AuditText.status(a, status) });
  }

  async schedule(person: Person, type: ServiceType, dateTime: number, doctorName: string, notes: string, holidays: Holiday[], source: Source, priorityReason: string, details: Partial<ScanDetails> = {}) {
    const err = Rules.validateDate(dateTime, holidays);
    if (err) throw new Error(err);
    const appt: Omit<Appointment, "id"> = {
      patientId: person.accountId, patientName: person.name, type, dateTime, doctorName,
      status: "CONFIRMED", notes, queueNumber: 0, createdAt: Date.now(), requisitionUrl: "", requisitionName: "", doctorId: "",
      personId: person.id, source, priorityReason, patientConfirmedAt: 0, ...NO_SCAN_DETAILS, ...details,
    };
    await this.d.add("appointments", appt);
    this.d.audit("BOOK", { detail: AuditText.booked(appt) });
    await this.notify(person.accountId, [Messages.scheduledTitle(type), Messages.scheduledBody(type, dateTime)]);
    const ward = Messages.wardNote(source);
    if (ward) await this.notify(person.accountId, ward);
  }

  setPriority(a: Appointment, source: Source, priorityReason: string) {
    return this.d.update("appointments", a.id, { source, priorityReason });
  }

  /** FDG auto-suggest limits (round 9): expected discharge, not before, days the patient can't come. */
  setPlanLimits(a: Appointment, limits: { dischargeBy: number; notBefore: number; unavailableDates: number[] }) {
    return this.d.update("appointments", a.id, limits);
  }

  /** Confirms suggested dates, one by one; each patient is told, like Plan. */
  async confirmSuggestions(list: { a: Appointment; dateTime: number }[], holidays: Holiday[]) {
    for (const { a, dateTime } of list) {
      const err = Rules.validateDate(dateTime, holidays);
      if (err) throw new Error(`${a.patientName}: ${err}`);
      await this.confirmAt(a, dateTime, "");
    }
  }

  async resolveRequest(r: ChangeRequest, approve: boolean, staffNote: string) {
    await this.d.update("changeRequests", r.id, { status: approve ? "APPROVED" : "DECLINED", staffNote });
    this.d.audit("ANSWER_REQUEST", { detail: AuditText.answered(r, approve) });
    if (approve && r.kind === "CHANGE_DOCTOR") {
      // Same date and status, another doctor.
      await this.d.update("appointments", r.appointmentId, { doctorId: r.newDoctorId, doctorName: r.newDoctorName });
    } else if (approve) {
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

  /**
   * Puts a freed scan time on the staff's "Freed slots" list. Nobody is told yet: patients hear about it only
   * when a staff member presses Notify (notifySlot).
   */
  private async openSlot(a: Appointment) {
    const slot: Omit<OpenSlot, "id"> = {
      type: a.type, dateTime: a.dateTime, doctorName: a.doctorName, sourceAppointmentId: a.id, status: "NEW",
      claimedBy: "", claimedByName: "", claimedAppointmentId: "", createdAt: Date.now(),
      notifiedBy: "", notifiedByName: "", notifiedAt: 0, notifiedCount: 0,
    };
    await this.d.add("openSlots", slot);
  }

  /**
   * Staff pressed Notify: the slot opens in the app and each patient (with the app) waiting for the same scan gets
   * "A time has opened up for you". Only once per slot: the rules refuse a second notify after the first one,
   * even if two staff press it at the same moment. Returns how many patients were told.
   */
  async notifySlot(slot: OpenSlot): Promise<number> {
    const fresh = (await this.d.get("openSlots", slot.id)) as unknown as OpenSlot | null;
    if (!fresh) throw new Error("This slot is no longer there.");
    if (fresh.status !== "NEW") {
      const by = fresh.notifiedByName ? ` by ${fresh.notifiedByName}` : "";
      throw new Error(fresh.notifiedAt ? `Patients were already told${by} at ${Dates.time(fresh.notifiedAt)}.` : "This slot is no longer waiting to be notified.");
    }
    if (slot.dateTime <= Date.now()) throw new Error("This time has already passed.");
    const me = this.d.currentUser();
    try {
      await this.d.update("openSlots", slot.id, { status: "OPEN", notifiedBy: me?.uid ?? "", notifiedByName: me?.name ?? "", notifiedAt: Date.now() });
    } catch {
      throw new Error("Someone else has just notified patients about this slot.");
    }
    const source = await this.d.get("appointments", slot.sourceAppointmentId);
    const told = await this.tellWaiting(slot, (source?.patientId as string) || "");
    await this.d.update("openSlots", slot.id, { notifiedCount: told });
    this.d.audit("NOTIFY_SLOT", { detail: `${serviceLabel(slot.type)} ${Dates.dateTime(slot.dateTime)}: told ${told} waiting patient${told === 1 ? "" : "s"}` });
    return told;
  }

  /** Tells each patient (with the app) waiting for the same scan that a time has opened up. Returns how many. */
  private async tellWaiting(slot: OpenSlot, sourcePatientId: string): Promise<number> {
    const rows = await new Promise<Row[]>((resolve) => {
      let stop: (() => void) | null = null, done = false;
      stop = this.d.listen("appointments", (r) => { if (done) return; done = true; resolve(r); setTimeout(() => stop?.(), 0); }, () => { done = true; resolve([]); }, ["type", slot.type]);
    });
    const source = { id: slot.sourceAppointmentId, patientId: sourcePatientId } as Appointment;
    const list = slotRecipients(slot, [source, ...(rows as unknown as Appointment[])]);
    for (const r of list) await this.notify(r.patientId, Messages.slotOpened(slot));
    return list.length;
  }

  /** Gives each waiting scan request a date and time, and tells each patient. */
  async plan(requests: Appointment[], dateTime: number, doctorName: string, holidays: Holiday[]) {
    const err = Rules.validateDate(dateTime, holidays);
    if (err) throw new Error(err);
    for (const a of requests) await this.confirmAt(a, dateTime, doctorName);
  }

  private async confirmAt(a: Appointment, dateTime: number, doctorName: string) {
    await this.d.update("appointments", a.id, { dateTime, doctorName, status: "CONFIRMED" });
    this.d.audit(a.dateTime ? "CHANGE_DATE" : "BOOK", { detail: a.dateTime ? AuditText.moved(a, dateTime) : AuditText.booked(a, dateTime) });
    await this.notify(a.patientId, [Messages.scheduledTitle(a.type), Messages.scheduledBody(a.type, dateTime)]);
    const ward = Messages.wardNote(a.source);
    if (ward) await this.notify(a.patientId, ward);
  }

  /** Moves a planned appointment to another day/time; the patient is told, with the reason if given. */
  async moveAppointment(a: Appointment, dateTime: number, reason: string, holidays: Holiday[]) {
    const err = Rules.validateDate(dateTime, holidays);
    if (err) throw new Error(err);
    if (dateTime === a.dateTime) throw new Error("That's the same date and time.");
    await this.d.update("appointments", a.id, { dateTime, patientConfirmedAt: 0 });
    this.d.audit("CHANGE_DATE", { detail: AuditText.moved(a, dateTime, reason) });
    if (isScan(a.type) && a.dateTime > Date.now()) await this.openSlot(a);
    await this.notify(a.patientId, Messages.appointmentMoved(a, dateTime, reason));
    const ward = Messages.wardNote(a.source);
    if (ward) await this.notify(a.patientId, ward);
  }

  /** Changes only the reporting time on the same day (e.g. for an OPD patient); the patient is told. */
  async setTime(a: Appointment, dateTime: number) {
    if (!a.dateTime || dateTime === a.dateTime) return;
    if (!Dates.sameDay(a.dateTime, dateTime)) throw new Error("Use Move to change the date.");
    await this.d.update("appointments", a.id, { dateTime, patientConfirmedAt: 0 });
    this.d.audit("CHANGE_TIME", { detail: AuditText.moved(a, dateTime) });
    await this.notify(a.patientId, Messages.timeChanged(a, dateTime));
  }

  /**
   * Takes a planned scan off its date and puts the patient back on the "to be planned" list.
   * The old time is offered to others waiting, and the patient is told gently.
   */
  async unplan(a: Appointment, reason: string) {
    if (!a.dateTime) return;
    await this.d.update("appointments", a.id, { dateTime: 0, status: "REQUESTED", queueNumber: 0, patientConfirmedAt: 0 });
    this.d.audit("UNPLAN", { detail: AuditText.unplanned(a, reason) });
    if (isScan(a.type) && a.dateTime > Date.now()) await this.openSlot(a);
    await this.notify(a.patientId, Messages.appointmentUnplanned(a, reason));
  }

  /**
   * The patient asked to use the app again after closing their app account (round 24). Marks every profile of that
   * account, and closedAccounts/{email}, as reactivated by this staff member and writes REACTIVATE_ACCOUNT in the
   * access log. Nothing is sent from here: staff email the patient the app links themselves (reactivationMail).
   */
  async reactivateAccount(p: Person): Promise<void> {
    const me = this.d.currentUser();
    if (!me) throw new Error("Please sign in again.");
    if (!p.accountId || !p.accountClosedAt) throw new Error("This patient's app account isn't closed.");
    const now = Date.now();
    const email = (p.accountEmail ?? "").trim().toLowerCase();
    if (email && await this.d.get("closedAccounts", email)) {
      await this.d.update("closedAccounts", email, { reactivatedAt: now, reactivatedBy: me.uid, reactivatedByName: me.name });
    }
    for (const r of await this.d.query("people", "accountId", p.accountId)) {
      await this.d.update("people", r.id, { accountReactivatedAt: now, accountReactivatedByName: me.name });
    }
    this.d.audit("REACTIVATE_ACCOUNT", {
      patientId: p.accountId, detail: `${p.name}: app account reactivated${email ? `, app links to be emailed to ${email}` : ", no email on the account"}`,
    });
  }

  /**
   * Links a patient added at reception to the app account they made later (round 16). Staff check it with the
   * patient first; nothing is linked automatically. The reception record's scans, requisition forms, reports,
   * follow-up questions and therapy plans move to the account, so the patient sees them in the app.
   *
   * `into`: the app profile that is the same person (the reception record is then merged into it and hidden), or
   * null to add the reception record to the account as another family profile (e.g. a parent on the same mobile).
   * Every moved record keeps linkedFromPersonId, so Unlink can put everything back. Returns how many records moved.
   */
  async linkPerson(rec: Person, account: { uid: string; email: string; name: string }, into: Person | null): Promise<number> {
    if (!rec.id) throw new Error("Only patients added at reception can be linked.");
    if (into && into.accountId !== account.uid) throw new Error("That profile belongs to another app account.");
    const fresh = await this.d.get("people", rec.id);
    if (!fresh) throw new Error("This patient record is no longer there.");
    if (fresh.accountId || fresh.mergedInto) throw new Error("This patient is already linked to an app account.");
    const me = this.d.currentUser();
    const now = Date.now();
    const targetId = into?.id ?? rec.id;
    // Claim the record first: if anything below fails half way, Unlink puts back whatever had moved.
    const mark = { linkedAccountId: account.uid, linkedAt: now, linkedBy: me?.uid ?? "", linkedByName: me?.name ?? "" };
    await this.d.update("people", rec.id, into ? { ...mark, mergedInto: into.id } : { ...mark, accountId: account.uid });
    if (into) {
      const blanks = fillBlanks(into, rec);
      if (Object.keys(blanks).length) await this.d.update("people", into.id, blanks);
    }
    let moved = 0, scans = 0, reports = 0;
    const files = new Set<string>();
    for (const col of PERSON_RECORDS) {
      for (const r of await this.d.query(col, "personId", rec.id)) {
        // A record already on another login is left alone (it is not this reception patient's to move).
        if (r.patientId && r.patientId !== account.uid) continue;
        await this.d.update(col, r.id, { patientId: account.uid, personId: targetId, linkedFromPersonId: rec.id });
        fsRefs(r).forEach((f) => files.add(f));
        moved++;
        if (col === "appointments") scans++;
        if (col === "reports") reports++;
      }
    }
    for (const f of files) await this.d.setFileOwner(f, account.uid);
    await this.notify(account.uid, Messages.recordsLinked(rec.name, scans, reports));
    this.d.audit("LINK_PATIENT", {
      patientId: account.uid,
      detail: `${rec.name} (added at reception) linked to app account ${account.email || account.name}${into ? `, profile ${into.name}` : ", as a new profile"}: ${moved} record${moved === 1 ? "" : "s"}`,
    });
    return moved;
  }

  /**
   * Undoes a link made by mistake: every record that came from the reception record (and reports or follow-ups made
   * since for those scans) goes back to staff only, and the reception record shows again on its own.
   */
  async unlinkPerson(rec: Person) {
    const uid = rec.linkedAccountId ?? "";
    if (!uid) throw new Error("This patient is not linked to an app account.");
    let moved = 0;
    const files = new Set<string>();
    const back = async (col: Collection, r: Row) => {
      await this.d.update(col, r.id, { patientId: "", personId: rec.id, linkedFromPersonId: "" });
      fsRefs(r).forEach((f) => files.add(f));
      moved++;
    };
    const apptIds: string[] = [];
    const done = new Set<string>();
    for (const col of PERSON_RECORDS) {
      for (const r of await this.d.query(col, "linkedFromPersonId", rec.id)) {
        await back(col, r);
        done.add(`${col}/${r.id}`);
        if (col === "appointments") apptIds.push(r.id);
      }
    }
    for (const id of apptIds) {
      for (const col of APPOINTMENT_RECORDS) {
        for (const r of await this.d.query(col, "appointmentId", id)) {
          if (!done.has(`${col}/${r.id}`) && r.patientId === uid) { await back(col, r); done.add(`${col}/${r.id}`); }
        }
      }
    }
    for (const f of files) await this.d.setFileOwner(f, "");
    const me = this.d.currentUser();
    await this.d.update("people", rec.id, {
      accountId: "", mergedInto: "", linkedAccountId: "", linkedAt: 0, linkedBy: "", linkedByName: "",
      unlinkedAt: Date.now(), unlinkedByName: me?.name ?? "",
    });
    await this.notify(uid, Messages.recordsUnlinked(rec.name));
    this.d.audit("UNLINK_PATIENT", { patientId: uid, detail: `${rec.name}: link to the app account undone, ${moved} record${moved === 1 ? "" : "s"} back to staff only` });
    return moved;
  }

  /** Saves a patient profile. Returns its id (new profiles get one). */
  async savePerson(p: Person): Promise<string> {
    const { id, ...rest } = p;
    if (id) { await this.d.update("people", id, rest); return id; } // update keeps fields this page doesn't know
    return this.d.set("people", null, { ...rest, createdAt: Date.now() });
  }

  /**
   * Staff correct a patient's details (typos in name, mobile, age, sex and so on). Only the patient fields change:
   * the app account and link details are never touched, so linking keeps working. A corrected name is copied to
   * the patient's scans, reports, follow-ups and therapy plans that still show the old name. Each change goes into
   * the audit log. Returns the profile id (an older account without a profile gets one).
   */
  async editPerson(before: Person, after: Person): Promise<string> {
    if (!after.name.trim()) throw new Error("Please enter the patient's name.");
    const changes = personChanges(before, after);
    if (!changes.length) return before.id;
    const patch: Record<string, unknown> = {};
    for (const c of changes) patch[c.field] = after[c.field] ?? "";
    let id = before.id;
    if (id) {
      const fresh = await this.d.get("people", id);
      if (!fresh) throw new Error("This patient record is no longer there.");
      if (fresh.mergedInto) throw new Error("This record was joined to the patient's app profile. Please edit that profile instead.");
      await this.d.update("people", id, patch);
    } else {
      id = await this.savePerson({ ...after, id: "", accountId: before.accountId });
    }
    const oldName = before.name.trim();
    const newName = after.name.trim();
    if (oldName !== newName) {
      for (const col of PERSON_RECORDS) {
        const rows = before.id ? await this.d.query(col, "personId", before.id) : [];
        for (const r of rows) if (r.patientName === before.name || r.patientName === oldName) await this.d.update(col, r.id, { patientName: newName });
      }
    }
    this.d.audit("EDIT_PATIENT", { patientId: before.accountId, detail: `${newName}: ${describeChanges(changes)}` });
    return id;
  }

  /**
   * Admin only: gathers everything that belongs to a (test) patient, for the Delete test patient box. Nothing is
   * changed. The profile's scans, reports, follow-ups, therapy plans and staff notes always go, with the reception
   * records joined into it. The app account record and what hangs off the account (uploads, change requests, app
   * messages) go only when no other family profile is left on that account, and never for a staff account.
   */
  async planDeletePerson(p: Person): Promise<DeletePlan> {
    const me = this.d.currentUser();
    if (!me?.admin) throw new Error("Only an Admin can delete a patient.");
    const uid = p.accountId;
    const plan: DeletePlan = {
      name: p.name, profileIds: [], accountUid: "", accountEmail: "", otherProfiles: [], records: [], replies: [], files: [], notifications: [], claims: [],
    };
    if (p.id) {
      const fresh = await this.d.get("people", p.id);
      if (fresh?.mergedInto) throw new Error("This record was joined to the patient's app profile. Please delete that profile instead.");
      plan.profileIds = [p.id, ...(await this.d.query("people", "mergedInto", p.id)).map((r) => r.id)];
    }
    let wholeAccount = false;
    if (uid) {
      plan.otherProfiles = (await this.d.query("people", "accountId", uid))
        .filter((x) => !plan.profileIds.includes(x.id) && !x.mergedInto).map((x) => String(x.name ?? ""));
      const user = await this.d.get("users", uid);
      // Staff accounts are never removed here (staff access is managed on Staff & roles).
      wholeAccount = plan.otherProfiles.length === 0 && (!user || user.role === "PATIENT");
      if (wholeAccount && user) { plan.accountUid = uid; plan.accountEmail = String(user.email ?? ""); }
    }
    const rows = new Map<string, Row>();
    const take = (col: Collection, r: Row) => { addRecord(plan, col, r.id); rows.set(`${col}/${r.id}`, r); };
    for (const pid of plan.profileIds) {
      for (const col of DELETE_BY_PERSON) for (const r of await this.d.query(col, "personId", pid)) take(col, r);
    }
    if (wholeAccount) {
      for (const col of DELETE_BY_ACCOUNT) for (const r of await this.d.query(col, "patientId", uid)) take(col, r);
    }
    const apptIds = plan.records.filter((r) => r.col === "appointments").map((r) => r.id);
    for (const id of apptIds) {
      for (const col of DELETE_BY_APPOINTMENT) {
        for (const r of await this.d.query(col, "appointmentId", id)) if (samePatient(r, uid)) take(col, r);
      }
    }
    const files = new Set<string>();
    for (const r of rows.values()) fileRefs(r).forEach((f) => files.add(f));
    for (const q of plan.records.filter((r) => r.col === "followUpRequests")) {
      for (const reply of await this.d.readSub("followUpRequests", q.id, "replies")) {
        plan.replies.push({ requestId: q.id, id: reply.id });
        fileRefs(reply).forEach((f) => files.add(f));
      }
    }
    plan.files = [...files];
    if (wholeAccount) {
      plan.notifications = (await this.d.query("notifications", "userId", uid)).map((r) => r.id);
      plan.claims = (await this.d.query("openSlots", "claimedBy", uid)).map((r) => r.id);
    }
    return plan;
  }

  /**
   * Admin only: deletes what planDeletePerson gathered, files first and the patient record last, then writes a
   * DELETE_PATIENT line in the access log. If it stops half way, pressing Delete again finishes the rest.
   */
  async deletePerson(plan: DeletePlan) {
    if (!this.d.currentUser()?.admin) throw new Error("Only an Admin can delete a patient.");
    await this.removeFiles(plan.files);
    for (const r of plan.replies) await this.d.removeSub("followUpRequests", r.requestId, "replies", r.id);
    // Appointments last among the records, so nothing is left pointing at a scan that is gone.
    const ordered = [...plan.records.filter((r) => r.col !== "appointments"), ...plan.records.filter((r) => r.col === "appointments")];
    for (const r of ordered) await this.d.remove(r.col, r.id);
    for (const id of plan.notifications) await this.d.remove("notifications", id);
    for (const id of plan.claims) {
      const slot = await this.d.get("openSlots", id);
      if (!slot) continue;
      await this.d.update("openSlots", id, {
        claimedBy: "", claimedByName: "", claimedAppointmentId: "", ...(slot.status === "CLAIMED" ? { status: "OPEN" } : {}),
      });
    }
    for (const id of plan.profileIds) await this.d.remove("people", id);
    if (plan.accountUid) await this.d.remove("users", plan.accountUid);
    this.d.audit("DELETE_PATIENT", { patientId: plan.accountUid, detail: auditDetail(plan) });
  }

  /** Deletes stored files and keeps the storage meter right (these files may already be in its tally). */
  private async removeFiles(refs: string[]) {
    if (!refs.length) return;
    const tally = await this.d.get("appMeta", "storage");
    const countedUntil = Number(tally?.countedUntil ?? 0);
    let bytes = 0, chunks = 0, count = 0;
    for (const ref of refs) {
      const f = await this.d.deleteFile(ref);
      if (f && f.createdAt <= countedUntil) { bytes += f.size; chunks += f.chunkCount; count++; }
    }
    if (tally && count) {
      await this.d.increment("appMeta", "storage", "fileBytes", -bytes, { updatedAt: Date.now() });
      await this.d.increment("appMeta", "storage", "fileCount", -count);
      await this.d.increment("appMeta", "storage", "chunkCount", -chunks);
    }
  }

  /**
   * Admin only: deletes an item made while testing (testItems.ts) with its messages, files and notifications, then
   * writes a DELETE_ITEM line in the access log. If it stops half way, pressing Delete again finishes the rest.
   */
  async deleteTestItem(item: TestItem) {
    if (!this.d.currentUser()?.admin) throw new Error("Only an Admin can delete test items.");
    const { col, sub } = STORE[item.kind];
    const messages = sub ? await this.d.readSub(col, item.id, sub) : [];
    const files = item.kind === "consult" ? messages.map((m) => m.fileUrl).filter((u): u is string => typeof u === "string" && u.startsWith("fs://")) : [];
    const link = notificationLink(item.kind, item.id);
    const notes = link ? (await this.d.query("notifications", "link", link)).map((r) => r.id) : [];
    if (item.kind === "notice") {
      const own = String((await this.d.get("patientNotices", item.id))?.notificationId ?? "");
      if (own && !notes.includes(own)) notes.push(own);
    }
    await this.removeFiles(files);
    for (const m of messages) await this.d.removeSub(col, item.id, sub, m.id);
    for (const id of notes) await this.d.remove("notifications", id).catch(() => undefined);
    await this.d.remove(col, item.id);
    this.d.audit("DELETE_ITEM", { detail: testAuditDetail(item, { messages: messages.length, files: files.length, notifications: notes.length }) });
  }

  /** Staff fill in missing patient and scan details for the worklist. */
  async saveDetails(a: Appointment, person: Person, details: ScanDetails, source: Source, before?: Person) {
    const personId = before?.id && before.id === person.id ? await this.editPerson(before, person) : await this.savePerson(person);
    await this.d.update("appointments", a.id, { ...details, source, personId, patientName: person.name || a.patientName });
  }

  /**
   * Reception: adds a patient by hand, with or without a scan. A scan with no date yet goes on the
   * "to be planned" list (status REQUESTED, dateTime 0), the same as a request from the app.
   */
  async addPatientAtReception(person: Person, type: ServiceType | null, source: Source, priorityReason: string, details: ScanDetails, notes: string) {
    if (!person.name.trim()) throw new Error("Please enter the patient's name.");
    const personId = person.id ? (await this.savePerson(person), person.id) : await this.savePerson({ ...person, addedByStaff: !person.accountId });
    if (!person.id) this.d.audit("ADD_PATIENT", { detail: AuditText.added(person.name) });
    if (!type) return;
    const appt: Omit<Appointment, "id"> = {
      patientId: person.accountId, patientName: person.name, type, dateTime: 0, doctorName: "",
      status: "REQUESTED", notes, queueNumber: 0, createdAt: Date.now(), requisitionUrl: "", requisitionName: "", doctorId: "",
      personId, source, priorityReason, patientConfirmedAt: 0, ...NO_SCAN_DETAILS, ...details,
    };
    await this.d.add("appointments", appt);
    this.d.audit("WAITLIST", { detail: AuditText.waitlisted(appt) });
  }

  /** Adds a patient by hand for a scan on a given day (no app account needed). */
  async addPatientForScan(person: Person, type: ServiceType, dateTime: number, source: Source, priorityReason: string, details: ScanDetails, holidays: Holiday[]) {
    if (!person.name.trim()) throw new Error("Please enter the patient's name.");
    const personId = person.id || await this.savePerson({ ...person, addedByStaff: !person.accountId });
    if (!person.id) this.d.audit("ADD_PATIENT", { detail: AuditText.added(person.name) });
    await this.schedule({ ...person, id: personId }, type, dateTime, "", "", holidays, source, priorityReason, details);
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
      patientName: a.patientName, personId: a.personId, type: a.type, collectedAt: 0, collectedBy: "", collectedByMobile: "",
    });
    await this.setStatus(a, "REPORT_READY");
  }

  async markReviewed(doc: PatientDocument) {
    await this.d.update("documents", doc.id, { reviewed: true });
    await this.notify(doc.patientId, Messages.documentReviewed(doc));
  }

  /** Records that the ink-signed hard copy was handed over, with today's date. */
  markCollected(r: Report, collectedBy: string, collectedByMobile: string) {
    return this.d.update("reports", r.id, { collectedAt: Date.now(), collectedBy, collectedByMobile });
  }

  undoCollected(r: Report) {
    return this.d.update("reports", r.id, { collectedAt: 0, collectedBy: "", collectedByMobile: "" });
  }

  saveScanDay(sd: ScanDay) {
    return this.d.set("scanDays", sd.type, { ...sd, weekdays: [...sd.weekdays].sort(), extraDates: [...sd.extraDates].sort(), closedDates: [...sd.closedDates].sort() });
  }

  /**
   * Admin: Settings → FDG planning (settings/fdgPlanning). Saved as a whole, with who and when; the access log
   * records what changed. The FDG calendar limit (scanDays capacity) follows the two pools added up.
   */
  async saveFdgRules(before: FdgRules, after: FdgRules, by: UserProfile) {
    const changes = describeRuleChanges(before, after);
    await this.d.set("settings", FDG_SETTINGS_ID, { ...after, updatedAt: Date.now(), updatedBy: by.uid, updatedByName: by.name });
    const sd = await this.d.get("scanDays", "PET_CT_FDG");
    if (sd) await this.d.update("scanDays", "PET_CT_FDG", { capacity: after.opdPerDay + after.wardPerDay });
    else await this.saveScanDay({ ...scanDayFor("PET_CT_FDG", []), capacity: after.opdPerDay + after.wardPerDay });
    this.d.audit("FDG_SETTINGS", { detail: changes || "Saved without changes" });
  }

  saveFollowUp(f: FollowUp, staffName: string) {
    return this.d.set("followUps", f.id || null, { ...strip(f), updatedAt: Date.now(), updatedBy: staffName });
  }

  /** Creates a follow-up request the patient sees in the app and can answer, with documents. */
  async askForFollowUp(a: Appointment, message: string, createdBy: string) {
    if (!message.trim()) throw new Error("Please write what you'd like to ask.");
    const req: Omit<FollowUpRequest, "id"> = {
      patientId: a.patientId, personId: a.personId, patientName: a.patientName, appointmentId: a.id, reportId: "",
      type: a.type, message: message.trim(), createdBy, createdAt: Date.now(), status: "OPEN", lastReplyAt: 0, lastReplyBy: "",
    };
    await this.d.add("followUpRequests", req);
    await this.notify(a.patientId, Messages.followUpRequestCreated(message));
  }

  async replyFollowUp(r: FollowUpRequest, from: { uid: string; name: string }, text: string, file?: LocalFile) {
    if (!text.trim() && !file) throw new Error("Write a reply or attach a file.");
    const fileUrl = file ? await this.d.saveFile(r.patientId, file) : "";
    const now = Date.now();
    await this.d.addReply(r.id, {
      fromUid: from.uid, fromName: from.name, fromStaff: true, text: text.trim(),
      fileUrl, fileName: file?.name ?? "", mime: file?.mime ?? "", createdAt: now,
    });
    await this.d.update("followUpRequests", r.id, { lastReplyAt: now, lastReplyBy: from.uid });
    await this.notify(r.patientId, ["A reply from the department", `${text.trim() || "We've sent you a file."} You can see it in the app under Follow-up.`]);
  }

  setFollowUpRequestStatus(r: FollowUpRequest, status: FollowUpRequest["status"]) {
    return this.d.update("followUpRequests", r.id, { status });
  }

  // ---------- Teleconsultation ----------

  /** Links a doctor card to a staff login. One login belongs to one doctor. */
  async linkDoctor(doc: Doctor, uid: string, all: Doctor[]) {
    for (const other of all) if (other.id !== doc.id && other.uid === uid) await this.d.update("doctors", other.id, { uid: "" });
    await this.d.update("doctors", doc.id, { uid });
  }

  async sendMessage(c: Consult, from: { uid: string; name: string }, msg: Partial<ConsultMessage>, file?: LocalFile) {
    if (c.status !== "OPEN") throw new Error("This teleconsultation is closed.");
    const fileUrl = file ? await this.d.saveFile(c.patientId, file) : "";
    const kind = msg.kind ?? "TEXT";
    const createdAt = Date.now();
    await this.d.addMessage(c.id, {
      fromUid: from.uid, fromName: from.name, fromDoctor: true, kind, text: msg.text ?? "", fileUrl,
      fileName: file?.name ?? "", mime: file?.mime ?? "", durationSec: msg.durationSec ?? 0, advice: msg.advice ?? null, createdAt,
    });
    const preview = kind === "VOICE" ? "Voice note" : kind === "ADVICE" ? "Advice" : kind === "FILE" ? (file?.name ?? "File") : (msg.text ?? "").slice(0, 80);
    await this.d.update("consults", c.id, { lastMessageAt: createdAt, lastMessageBy: from.uid, lastMessagePreview: preview });
    await this.notify(c.patientId, kind === "ADVICE" ? Messages.doctorAdvice(c.doctorName) : Messages.doctorReplied(c.doctorName));
  }

  async closeConsult(c: Consult, uid: string) {
    await this.d.update("consults", c.id, { status: "CLOSED", closedAt: Date.now(), closedBy: uid });
    await this.notify(c.patientId, Messages.consultClosed(c.doctorName));
  }

  // ---------- Therapy cycles ----------

  /**
   * Saves a plan and keeps appointments and patient messages in step with it, the same way the
   * staff app does: new dated cycle -> appointment + "date is set"; date moved -> "date has changed";
   * postponed / cancelled -> appointment cancelled + message; done -> appointment completed.
   */
  async saveTherapyPlan(prev: TherapyPlan | null, next: TherapyPlan, staffName: string) {
    const cycles: Cycle[] = [];
    for (const c of next.cycles) {
      const old = prev?.cycles.find((x) => x.number === c.number);
      let cur = { ...c };
      if (cur.status === "PLANNED" && cur.date > 0 && !cur.appointmentId) {
        const appt: Omit<Appointment, "id"> = {
          patientId: next.patientId, patientName: next.patientName, type: next.type, dateTime: cur.date, doctorName: "",
          status: "CONFIRMED", notes: `Cycle ${cur.number} of ${next.totalCycles}`, queueNumber: 0, createdAt: Date.now(),
          requisitionUrl: "", requisitionName: "", doctorId: "", personId: next.personId, source: "OPD", priorityReason: "", patientConfirmedAt: 0, ...NO_SCAN_DETAILS,
        };
        cur.appointmentId = await this.d.add("appointments", appt);
        await this.notify(next.patientId, Messages.therapyPlanned(next, cur));
      } else if (cur.appointmentId && old) {
        if (cur.status === "PLANNED" && cur.date > 0 && old.date !== cur.date) {
          await this.d.update("appointments", cur.appointmentId, { dateTime: cur.date, status: "CONFIRMED", patientConfirmedAt: 0 });
          await this.notify(next.patientId, Messages.therapyMoved(next, cur, old.date));
        } else if ((cur.status === "POSTPONED" || cur.status === "CANCELLED") && old.status !== cur.status) {
          await this.d.update("appointments", cur.appointmentId, { status: "CANCELLED" });
          await this.notify(next.patientId, cur.status === "POSTPONED" ? Messages.therapyPostponed(next, cur) : Messages.therapyCancelled(next, cur));
          // Like the app: a re-dated cycle later gets a fresh appointment and "date is set".
          cur = { ...cur, appointmentId: "" };
        } else if (cur.status === "DONE" && old.status !== "DONE") {
          await this.d.update("appointments", cur.appointmentId, { status: "COMPLETED" });
        }
      }
      cycles.push(cur);
    }
    const saved = { ...next, cycles, updatedAt: Date.now(), updatedBy: staffName };
    return this.d.set("therapyPlans", next.id || null, strip(saved));
  }

  askTherapyUpdate(p: TherapyPlan) {
    return this.notify(p.patientId, Messages.therapyAskUpdate(p));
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
    // An older "we're open after all" for this day is no longer true.
    await this.deleteBroadcasts((n) => reopens(n, { date: day }));
    await this.tellEveryone(Messages.holiday(day, name));
  }

  /** Removes the holiday, takes back its "closed" message and, for a coming day, says we're open after all. */
  async removeHoliday(id: string, holidays: Holiday[]) {
    const row = await this.d.get("holidays", id);
    await this.d.remove("holidays", id);
    if (!row) return;
    const gone = { date: Number(row.date), name: String(row.name ?? "") };
    const left = holidays.filter((h) => h.id !== id);
    await this.deleteBroadcasts((n) => announces(n, gone) && !left.some((h) => announces(n, h)));
    if (shouldSayOpen(gone, left)) await this.tellEveryone(Messages.openAfterAll(gone.date, gone.name));
  }
}

/**
 * Why a staff entry can't be deleted, or "" when it can. Delete is for entries made by mistake: never signed in,
 * not an Admin, not yourself. Anyone who has used their login stays under Access removed so past records keep their name.
 */
export function staffDeleteBlock(t: { uid: string; role: string; admin: boolean; mustChangePassword: boolean }, myUid: string): string {
  if (t.uid === myUid) return "You can't delete your own staff entry.";
  if (t.role !== "STAFF" && t.role !== "FORMER_STAFF") return "Only staff entries can be deleted here.";
  if (t.admin) return "Take away their Admin rights first.";
  if (!t.mustChangePassword) return "They have already signed in, so their entry is kept. Use Remove access instead.";
  return "";
}
