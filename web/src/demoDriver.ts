import type { Collection, Driver, Row } from "./backend";
import { Dates, LocalFile, UserProfile } from "./model";

/**
 * Sample data in memory, used when no Firebase config is built in. Same sample data as the
 * Android DemoRepository. Sign in as staff@demo with any password. Nothing is saved.
 */
export class DemoDriver implements Driver {
  readonly isDemo = true;
  private user: UserProfile | null = null;
  private authCbs = new Set<(u: UserProfile | null) => void>();
  private listeners = new Map<Collection, Set<(rows: Row[]) => void>>();
  private files = new Map<string, LocalFile>();
  private data: Record<Collection, Row[]>;
  private seq = 0;

  constructor() {
    const today = Dates.today();
    const at = (days: number, h: number, m = 0) => Dates.at(Dates.addDays(today, days), h, m);
    const now = Date.now();
    const p1 = "Anita Sharma", p2 = "Rahul Menon";
    const year = new Date().getFullYear();
    this.data = {
      users: [
        { id: "p1", uid: "p1", name: p1, email: "patient@demo", phone: "+919000000001", role: "PATIENT", hospitalId: "NM-2026-0142" },
        { id: "p3", uid: "p3", name: "Lakshmi Nair", email: "lakshmi@demo", phone: "+91 90000 00003", role: "PATIENT", hospitalId: "NM-2026-0203" },
        { id: "p2", uid: "p2", name: p2, email: "rahul@demo", phone: "+91 90000 00002", role: "PATIENT", hospitalId: "NM-2026-0188" },
      ],
      appointments: [
        { id: "a1", personId: "pp1", patientConfirmedAt: now, patientId: "p1", patientName: p1, type: "PET_CT_FDG", dateTime: at(3, 9, 30), doctorName: "Dr. K. Rao", status: "CONFIRMED", notes: "Bring previous CT CD", queueNumber: 0, createdAt: now },
        { id: "a2", personId: "pp1", patientId: "p1", patientName: p1, type: "BONE_SCAN", dateTime: at(-10, 10, 30), doctorName: "Dr. S. Iyer", status: "REPORT_READY", notes: "", queueNumber: 4, createdAt: now },
        { id: "a3", personId: "pp1", source: "WARD", patientId: "p1", patientName: p1, type: "I131_THERAPY", dateTime: at(21, 8, 30), doctorName: "Dr. K. Rao", status: "CONFIRMED", notes: "Admission for 2 nights, isolation ward", queueNumber: 0, createdAt: now },
        { id: "a4", personId: "pp2", patientConfirmedAt: now, patientId: "p2", patientName: p2, type: "THYROID_SCAN", dateTime: at(0, 10, 30), doctorName: "Dr. S. Iyer", status: "CONFIRMED", notes: "", queueNumber: 0, createdAt: now },
        { id: "a5", personId: "pp2", patientId: "p2", patientName: p2, type: "OPD_CONSULT", dateTime: at(2, 11, 30), doctorName: "", status: "REQUESTED", notes: "Follow-up after Lu-177 cycle 2", queueNumber: 0, createdAt: now },
        { id: "a6", personId: "pp1", patientId: "p1", patientName: p1, type: "RENAL_DTPA", dateTime: at(1, 11, 30), doctorName: "", status: "CANCELLED", notes: "Gamma camera under maintenance", queueNumber: 0, createdAt: now },
        { id: "a7", personId: "pp1", patientId: "p1", patientName: p1, type: "PET_CT_PSMA", dateTime: at(0, 8, 30), doctorName: "Dr. K. Rao", status: "CHECKED_IN", notes: "", queueNumber: 1, createdAt: now },
        { id: "a9", personId: "pp1b", patientId: "p1", patientName: "Suresh Sharma", source: "OPD", type: "BONE_SCAN", dateTime: 0, doctorName: "", status: "REQUESTED", notes: "Known Ca breast, staging", queueNumber: 0, createdAt: now - 3 * 86_400_000, requisitionUrl: "fs://demo-form", requisitionName: "Requisition_bone.pdf" },
        { id: "a10", personId: "pp2", source: "WARD", priorityReason: "Pre-surgery staging, surgery on Monday", patientId: "p2", patientName: p2, type: "BONE_SCAN", dateTime: 0, doctorName: "", status: "REQUESTED", notes: "", queueNumber: 0, createdAt: now - 86_400_000, requisitionUrl: "fs://demo-form", requisitionName: "Bone scan form.jpg" },
        { id: "a11", personId: "pp3", patientId: "p3", patientName: "Lakshmi Nair", type: "BONE_SCAN", dateTime: 0, doctorName: "", status: "REQUESTED", notes: "Prostate Ca, PSA rising", queueNumber: 0, createdAt: now - 3_600_000, requisitionUrl: "fs://demo-form", requisitionName: "IMG_2041.jpg" },
        { id: "a12", personId: "pp2", source: "ICU", priorityReason: "Suspected renal scarring, ventilated", patientId: "p2", patientName: p2, type: "RENAL_DMSA", dateTime: 0, doctorName: "", status: "REQUESTED", notes: "Paediatric referral", queueNumber: 0, createdAt: now - 2 * 86_400_000, requisitionUrl: "", requisitionName: "" },
        { id: "a13", personId: "pp3", patientId: "p3", patientName: "Lakshmi Nair", type: "PET_CT_PSMA", dateTime: 0, doctorName: "", status: "REQUESTED", notes: "", queueNumber: 0, createdAt: now - 5 * 3_600_000, requisitionUrl: "fs://demo-form", requisitionName: "PSMA requisition.pdf" },
        { id: "a14", personId: "pp2", patientId: "p2", patientName: p2, type: "PET_CT_FDG", dateTime: at(-24, 8, 30), doctorName: "Dr. K. Rao", status: "REPORT_READY", notes: "", queueNumber: 1, createdAt: now },
        { id: "a8", personId: "pp2", patientId: "p2", patientName: p2, type: "RENAL_DMSA", dateTime: at(-1, 9, 30), doctorName: "Dr. S. Iyer", status: "COMPLETED", notes: "", queueNumber: 2, createdAt: now },
      ],
      changeRequests: [
        { id: "r1", appointmentId: "a4", patientId: "p2", patientName: p2, appointmentLabel: "Thyroid scan", kind: "RESCHEDULE", preferredDate: Dates.addDays(today, 7), reason: "Travelling for work", status: "PENDING", staffNote: "", createdAt: now },
      ],
      reports: [
        { id: "rep1", patientId: "p1", personId: "pp1", patientName: p1, type: "BONE_SCAN", appointmentId: "a2", title: "Whole-body bone scan", summary: "No scintigraphic evidence of skeletal metastases. (Sample text for demo.)", fileUrl: "", readyAt: at(-8, 15), collectedAt: 0, collectedBy: "", collectedByMobile: "" },
        { id: "rep2", patientId: "p2", personId: "pp2", patientName: p2, type: "PET_CT_FDG", appointmentId: "a14", title: "FDG PET-CT", summary: "", fileUrl: "", readyAt: at(-20, 15), collectedAt: at(-18, 11), collectedBy: "Priya Menon (wife)", collectedByMobile: "+91 90000 00009" },
      ],
      documents: [
        { id: "d1", patientId: "p2", patientName: p2, kind: "FOLLOW_UP_REPORT", fileName: "PSA_Nov2026.pdf", fileUrl: "", note: "PSA after cycle 2", uploadedAt: now - 86_400_000, reviewed: false },
      ],
      doctors: [
        { id: "doc1", name: "Dr. K. Rao", designation: "Professor & Head", opdDays: [1, 3, 5], hours: "9:00 AM – 1:00 PM", availableToday: true, note: "" },
        { id: "doc2", name: "Dr. S. Iyer", designation: "Associate Professor", opdDays: [2, 4, 6], hours: "9:00 AM – 1:00 PM", availableToday: true, note: "" },
        { id: "doc3", name: "Dr. P. Das", designation: "Assistant Professor", opdDays: [1, 2, 3, 4, 5], hours: "2:00 PM – 4:00 PM", availableToday: false, note: "On leave till Monday" },
      ],
      holidays: [
        { id: "h1", date: new Date(year, 11, 25).getTime(), name: "Christmas" },
        { id: "h2", date: new Date(year + 1, 0, 26).getTime(), name: "Republic Day" },
      ],
      notifications: [],
      people: [
        { id: "pp1", accountId: "p1", name: p1, sex: "FEMALE", age: 52, mobility: "WALKING", category: "SERVICE", servingName: "Suresh Sharma", servingRank: "Lt Col", relation: "SPOUSE", mobile: "+91 90000 00001", hospitalId: "NM-2026-0142", createdAt: now },
        { id: "pp1b", accountId: "p1", name: "Suresh Sharma", sex: "MALE", age: 55, mobility: "WALKING", category: "SERVICE", servingName: "Suresh Sharma", servingRank: "Lt Col", relation: "SELF", mobile: "+91 90000 00001", hospitalId: "NM-2026-0311", createdAt: now },
        { id: "pp2", accountId: "p2", name: p2, sex: "MALE", age: 67, mobility: "WHEELCHAIR", category: "VETERAN", servingName: p2, servingRank: "Sub Maj (Retd)", relation: "SELF", mobile: "+91 90000 00002", hospitalId: "NM-2026-0188", createdAt: now },
        { id: "pp3", accountId: "p3", name: "Lakshmi Nair", sex: "FEMALE", age: 71, mobility: "BEDRIDDEN", category: "CIVIL", servingName: "", servingRank: "", relation: "SELF", mobile: "+91 90000 00003", hospitalId: "NM-2026-0203", createdAt: now },
      ],
      scanDays: [],
      followUps: [
        { id: "f1", appointmentId: "a14", patientId: "p2", personId: "pp2", patientName: p2, type: "PET_CT_FDG", histopathStatus: "Biopsy done, report awaited", investigations: "CECT chest done", presentCondition: "Stable, mild cough", notes: "", nextDate: at(5, 0), status: "OPEN", updatedAt: at(-6, 12), updatedBy: "Dept. Front Desk" },
      ],
      openSlots: [
        { id: "s1", type: "PET_CT_PSMA", dateTime: at(2, 9, 30), doctorName: "Dr. K. Rao", sourceAppointmentId: "x", status: "CLAIMED", claimedBy: "p3", claimedByName: "Lakshmi Nair", claimedAppointmentId: "a13", createdAt: now },
        { id: "s2", type: "BONE_SCAN", dateTime: at(4, 10, 30), doctorName: "Dr. S. Iyer", sourceAppointmentId: "y", status: "OPEN", claimedBy: "", claimedByName: "", claimedAppointmentId: "", createdAt: now },
      ],
    };
  }

  private emit(col: Collection) {
    const rows = this.data[col].map((r) => ({ ...r }));
    this.listeners.get(col)?.forEach((cb) => cb(rows));
  }

  onAuth(cb: (u: UserProfile | null) => void) {
    this.authCbs.add(cb);
    cb(this.user);
    return () => void this.authCbs.delete(cb);
  }

  async signIn(email: string) {
    if (email.trim().toLowerCase() !== "staff@demo") throw new Error("Demo mode: sign in as staff@demo with any password.");
    this.user = { uid: "s1", name: "Dept. Front Desk", email: "staff@demo", phone: "", role: "STAFF", hospitalId: "" };
    this.authCbs.forEach((cb) => cb(this.user));
    return this.user;
  }

  async signOut() {
    this.user = null;
    this.authCbs.forEach((cb) => cb(null));
  }

  async sendPasswordReset() {
    throw new Error("Password reset isn't available in Demo mode.");
  }

  listen(col: Collection, cb: (rows: Row[]) => void) {
    if (!this.listeners.has(col)) this.listeners.set(col, new Set());
    this.listeners.get(col)!.add(cb);
    queueMicrotask(() => cb(this.data[col].map((r) => ({ ...r }))));
    return () => void this.listeners.get(col)!.delete(cb);
  }

  async get(col: Collection, id: string) {
    const r = this.data[col].find((x) => x.id === id);
    return r ? { ...r } : null;
  }

  async add(col: Collection, data: Record<string, unknown>) {
    return this.set(col, null, data);
  }

  async update(col: Collection, id: string, patch: Record<string, unknown>) {
    this.data[col] = this.data[col].map((r) => (r.id === id ? { ...r, ...patch } : r));
    this.emit(col);
  }

  async set(col: Collection, id: string | null, data: Record<string, unknown>) {
    const newId = id ?? `demo${++this.seq}`;
    const row = { ...data, id: newId };
    const exists = this.data[col].some((r) => r.id === newId);
    this.data[col] = exists ? this.data[col].map((r) => (r.id === newId ? row : r)) : [...this.data[col], row];
    this.emit(col);
    return newId;
  }

  async remove(col: Collection, id: string) {
    this.data[col] = this.data[col].filter((r) => r.id !== id);
    this.emit(col);
  }

  async saveFile(_patientId: string, file: LocalFile) {
    const id = `file${++this.seq}`;
    this.files.set(id, file);
    return "fs://" + id;
  }

  async fetchFile(ref: string) {
    const f = this.files.get(ref.slice(5));
    if (!f) throw new Error("Sample files can't be opened in Demo mode.");
    return f;
  }
}
