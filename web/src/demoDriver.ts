import type { AuditAction, AuditEntry, AuditInfo, Collection, Driver, Row } from "./backend";
import { Dates, LocalFile, UserProfile } from "./model";
import type { FileMeta } from "./storage";
import { addBusyDemo } from "./demoBusy";

/**
 * Sample data in memory, used when no Firebase config is built in. Same sample data as the
 * Android DemoRepository. Sign in as staff@demo with any password. Nothing is saved.
 */
export class DemoDriver implements Driver {
  readonly isDemo = true;
  protected user: UserProfile | null = null;
  protected authCbs = new Set<(u: UserProfile | null) => void>();
  private listeners = new Map<Collection, Set<(rows: Row[]) => void>>();
  private files = new Map<string, LocalFile>();
  protected data: Record<Collection, Row[]>;
  protected seq = 0;

  /** busy: add about 50 more patients (?demo&busy), to see how full pages look. */
  constructor(busy = false) {
    const t0 = Date.now();
    this.messages.set("c1", [
      { id: "m1", fromUid: "p2", fromName: "Rahul Menon", fromDoctor: false, kind: "TEXT", text: "Namaste doctor. My PSA was 4.2 before cycle 2 and now it is 6.8. Attaching the report.", fileUrl: "", fileName: "", mime: "", durationSec: 0, advice: null, createdAt: t0 - 7_000_000 },
      { id: "m2", fromUid: "p2", fromName: "Rahul Menon", fromDoctor: false, kind: "FILE", text: "PSA report", fileUrl: "fs://demo-psa", fileName: "PSA_Dec2026.pdf", mime: "application/pdf", durationSec: 0, advice: null, createdAt: t0 - 6_900_000 },
      { id: "m3", fromUid: "s1", fromName: "Dr. K. Rao", fromDoctor: true, kind: "TEXT", text: "Thank you. A small rise after cycle 2 can be a flare. Do you have bone pain or difficulty passing urine?", fileUrl: "", fileName: "", mime: "", durationSec: 0, advice: null, createdAt: t0 - 5_000_000 },
      { id: "m4", fromUid: "p2", fromName: "Rahul Menon", fromDoctor: false, kind: "VOICE", text: "", fileUrl: "fs://demo-voice", fileName: "voice.m4a", mime: "audio/mp4", durationSec: 24, advice: null, createdAt: t0 - 1_800_000 },
    ]);
    this.messages.set("fur:fr1", [
      { id: "r1", fromUid: "p2", fromName: "Rahul Menon", fromStaff: false, text: "Biopsy report attached. I'm feeling better, mild cough only.", fileUrl: "fs://demo-psa", fileName: "Histopath_report.pdf", mime: "application/pdf", createdAt: t0 - 86_400_000 },
    ]);
    this.messages.set("teamPosts/tp1/comments", [
      { id: "tc1", text: "Noted. I'll move Thursday's thyroid scans to Friday.", authorUid: "s3", authorName: "Sr. Mary Thomas", mentions: [], createdAt: t0 - 20 * 3_600_000 },
    ]);
    this.messages.set("enquiries/q1/messages", [
      { id: "e1", fromUid: "p1", fromStaff: false, fromName: "Anita Sharma", text: "Is the FDG scan working again? My doctor wants it before 30/12/2026.", createdAt: t0 - 3 * 3_600_000 },
    ]);
    this.messages.set("enquiries/q2/messages", [
      { id: "e2", fromUid: "p2", fromStaff: false, fromName: "Rahul Menon", text: "Can I drink tea before my bone scan?", createdAt: t0 - 2 * 86_400_000 },
      { id: "e3", fromUid: "s3", fromStaff: true, fromName: "Sr. Mary Thomas", text: "Yes, tea is fine. Please drink plenty of water after the injection.", createdAt: t0 - 40 * 3_600_000 },
    ]);
    this.messages.set("c2", [
      { id: "m5", fromUid: "s1", fromName: "Dr. K. Rao", fromDoctor: true, kind: "ADVICE", text: "", fileUrl: "", fileName: "", mime: "", durationSec: 0, createdAt: t0 - 2 * 86_400_000,
        advice: { investigations: "S. Calcium\nALP", medicines: [{ name: "Paracetamol 650 mg", dose: "1 tab", frequency: "SOS", duration: "5 days" }], advice: "The scan dose does not cause pain. Keep active and drink water.", followUp: "Review in OPD with reports" } },
    ]);
    const today = Dates.today();
    const at = (days: number, h: number, m = 0) => Dates.at(Dates.addDays(today, days), h, m);
    const now = Date.now();
    const p1 = "Anita Sharma", p2 = "Rahul Menon";
    /** The next given weekday (1 = Mon … 7 = Sun) after today, plus `weeks`. */
    const nextDow = (dow: number, weeks = 0) => { const d = (new Date(today).getDay() + 6) % 7 + 1; return ((dow - d + 7) % 7 || 7) + 7 * weeks; };
    const on = (dow: number, h: number, m = 0, weeks = 0) => at(nextDow(dow, weeks), h, m);
    // Sample patients added at reception (no app), so planning, the worklist and the printed schedule look full in demo mode.
    const xp = (id: string, name: string, sex: "MALE" | "FEMALE", age: number, category: "SERVICE" | "VETERAN" | "CIVIL", servingRank: string, servingName: string, relation: "SELF" | "SPOUSE" | "FATHER" | "MOTHER" | "SON", mobile: string, unit = "") =>
      ({ id, accountId: "", name, sex, age, mobility: "WALKING", category, servingName, servingRank, relation, mobile, hospitalId: "NM-2026-" + id.slice(1).padStart(4, "0"), createdAt: now, serviceNumber: "", unit, addedByStaff: true });
    const xa = (id: string, personId: string, patientName: string, type: string, dateTime: number, extra: Record<string, unknown> = {}) =>
      ({ id, personId, patientId: "", patientName, type, dateTime, doctorName: dateTime ? "Dr. K. Rao" : "", status: dateTime ? "CONFIRMED" : "REQUESTED", notes: "", queueNumber: 0, createdAt: now - 86_400_000,
        source: "OPD", priorityReason: "", requisitionUrl: "fs://demo-form", requisitionName: "Requisition.pdf", referrerRank: "Col", referrerName: "A. Verma", referrerSpeciality: "Oncology", previousScanId: "", ...extra });
    const year = new Date().getFullYear();
    this.data = {
      closedAccounts: [],
      files: [],
      users: [
        { id: "p1", uid: "p1", name: p1, email: "patient@demo", phone: "9000000001", role: "PATIENT", hospitalId: "NM-2026-0142", appUsed: "IPHONE" },
        { id: "p3", uid: "p3", name: "Lakshmi Nair", email: "lakshmi@demo", phone: "9000000003", role: "PATIENT", hospitalId: "NM-2026-0203" },
        { id: "p2", uid: "p2", name: p2, email: "rahul@demo", phone: "9000000002", role: "PATIENT", hospitalId: "NM-2026-0188" },
        // Staff logins (job titles: staffRoles.ts). staff@demo is the Admin.
        { id: "s1", uid: "s1", name: "Dept. Front Desk", email: "staff@demo", role: "STAFF", staffRole: "RECEPTION", admin: true },
        { id: "s2", uid: "s2", name: "Dr. S. Iyer", email: "iyer@demo", role: "STAFF", staffRole: "DOCTOR", admin: true },
        { id: "s3", uid: "s3", name: "Sr. Mary Thomas", email: "mary@demo", role: "STAFF", staffRole: "NURSING_OFFICER" },
        { id: "s4", uid: "s4", name: "Arun Kumar", email: "arun@demo", role: "STAFF", staffRole: "TECHNOLOGIST" },
        { id: "s5", uid: "s5", name: "Dr. K. Rao", email: "rao@demo", role: "STAFF", staffRole: "DOCTOR" },
        { id: "s6", uid: "s6", name: "Priya Das", email: "priya@demo", role: "FORMER_STAFF", staffRole: "TECHNOLOGIST" },
        // Made with a mistyped email and never signed in, so the Admin can delete it (Staff & roles).
        { id: "s8", uid: "s8", name: "Anil Joseph", email: "anil.joseph@gmial.com", role: "STAFF", staffRole: "TECHNOLOGIST", mustChangePassword: true },
        { id: "s7", uid: "s7", name: "Ravi Menon", email: "ravi@demo", phone: "9000000007", role: "PATIENT", hospitalId: "" },
      ],
      appointments: [
        { id: "a1", personId: "pp1", patientConfirmedAt: now, patientId: "p1", patientName: p1, type: "PET_CT_FDG", dateTime: at(3, 9, 30), doctorName: "Dr. K. Rao", status: "CONFIRMED", notes: "Bring previous CT CD", queueNumber: 0, createdAt: now },
        { id: "a2", personId: "pp1", patientId: "p1", patientName: p1, type: "BONE_SCAN", dateTime: at(-10, 10, 30), doctorName: "Dr. S. Iyer", status: "REPORT_READY", notes: "", queueNumber: 4, createdAt: now },
        { id: "a3", personId: "pp1", source: "WARD", patientId: "p1", patientName: p1, type: "I131_THERAPY", dateTime: at(21, 8, 30), doctorName: "Dr. K. Rao", status: "CONFIRMED", notes: "Admission for 2 nights, isolation ward", queueNumber: 0, createdAt: now },
        { id: "a4", personId: "pp2", patientConfirmedAt: now, patientId: "p2", patientName: p2, type: "THYROID_SCAN", dateTime: at(0, 10, 30), doctorName: "Dr. S. Iyer", status: "CONFIRMED", notes: "", queueNumber: 0, createdAt: now },
        { id: "a5", personId: "pp2", patientId: "p2", patientName: p2, type: "OPD_CONSULT", dateTime: at(2, 11, 30), doctorName: "", status: "REQUESTED", notes: "Follow-up after Lu-177 cycle 2", queueNumber: 0, createdAt: now },
        { id: "a6", personId: "pp1", patientId: "p1", patientName: p1, type: "RENAL_DTPA", dateTime: at(1, 11, 30), doctorName: "", status: "CANCELLED", notes: "Gamma camera under maintenance", queueNumber: 0, createdAt: now },
        { id: "a7", personId: "pp1", patientId: "p1", patientName: p1, type: "PET_CT_PSMA", dateTime: at(0, 8, 30), doctorName: "Dr. K. Rao", status: "CHECKED_IN", statusBy: "s4", notes: "", queueNumber: 1, createdAt: now },
        { id: "a9", personId: "pp1b", patientId: "p1", patientName: "Suresh Sharma", source: "OPD", type: "BONE_SCAN", dateTime: 0, doctorName: "", status: "REQUESTED", notes: "Known Ca breast, staging", queueNumber: 0, createdAt: now - 3 * 86_400_000, requisitionUrl: "fs://demo-form", requisitionName: "Requisition_bone.pdf" },
        { id: "a10", personId: "pp2", source: "WARD", priorityReason: "Pre-surgery staging, surgery on Monday", patientId: "p2", patientName: p2, type: "BONE_SCAN", dateTime: 0, doctorName: "", status: "REQUESTED", notes: "", queueNumber: 0, createdAt: now - 86_400_000, requisitionUrl: "fs://demo-form", requisitionName: "Bone scan form.jpg" },
        { id: "a11", personId: "pp3", patientId: "p3", patientName: "Lakshmi Nair", type: "BONE_SCAN", dateTime: 0, doctorName: "", status: "REQUESTED", notes: "Prostate Ca, PSA rising", queueNumber: 0, createdAt: now - 3_600_000, requisitionUrl: "fs://demo-form", requisitionName: "IMG_2041.jpg" },
        { id: "a12", personId: "pp2", source: "ICU", priorityReason: "Suspected renal scarring, ventilated", patientId: "p2", patientName: p2, type: "RENAL_DMSA", dateTime: 0, doctorName: "", status: "REQUESTED", notes: "Paediatric referral", queueNumber: 0, createdAt: now - 2 * 86_400_000, requisitionUrl: "", requisitionName: "" },
        { id: "a13", personId: "pp3", patientId: "p3", patientName: "Lakshmi Nair", type: "PET_CT_PSMA", dateTime: 0, doctorName: "", status: "REQUESTED", notes: "", queueNumber: 0, createdAt: now - 5 * 3_600_000, requisitionUrl: "fs://demo-form", requisitionName: "PSMA requisition.pdf" },
        { id: "a14", personId: "pp2", patientId: "p2", patientName: p2, type: "PET_CT_FDG", dateTime: at(-24, 8, 30), doctorName: "Dr. K. Rao", status: "REPORT_READY", notes: "", queueNumber: 1, createdAt: now },
        xa("x1", "x101", "Vikram Singh", "PET_CT_FDG", on(1, 9, 0), { diagnosis: "Ca lung (adenocarcinoma)", indication: "Initial staging", petCategory: "FRESH" }),
        xa("x2", "x102", "Meena Devi", "PET_CT_FDG", on(1, 9, 30), { diagnosis: "Lymphoma (HL)", indication: "Interim response after 2 cycles", petCategory: "INTERIM", referrerSpeciality: "Haematology" }),
        xa("x3", "x103", "Harish Patil", "PET_CT_FDG", on(1, 10, 0), { diagnosis: "Ca oesophagus", indication: "Post-treatment response", petCategory: "FOLLOW_UP", source: "WARD" }),
        xa("x4", "x104", "Joseph Mathew", "PET_CT_PSMA", on(3, 9, 0), { diagnosis: "Ca prostate", indication: "Biochemical recurrence, PSA 2.1", petCategory: "RECURRENCE", referrerSpeciality: "Urology" }),
        xa("x5", "x105", "Sunita Rao", "BONE_SCAN", on(2, 10, 30), { diagnosis: "Ca breast", indication: "Bone pain, staging", referrerSpeciality: "Surgery" }),
        xa("x6", "x106", "Gurpreet Kaur", "THYROID_SCAN", on(2, 11, 0), { diagnosis: "Hyperthyroidism", indication: "Graves vs toxic nodule", referrerSpeciality: "Endocrinology" }),
        xa("x7", "x107", "Arjun Nair", "RENAL_DTPA", on(4, 10, 0), { diagnosis: "Hydronephrosis (L)", indication: "Split function, obstruction", referrerSpeciality: "Urology" }),
        xa("x8", "x108", "Kavita Joshi", "PET_CT_DOTA", 0, { diagnosis: "Pancreatic NET", indication: "Staging before PRRT", petCategory: "FRESH", referrerSpeciality: "Oncology" }),
        xa("x9", "x109", "Ramesh Yadav", "MYOCARDIAL_PERFUSION", 0, { diagnosis: "Atypical chest pain", indication: "Ischaemia evaluation", referrerSpeciality: "Cardiology", requisitionUrl: "" }),
        // FDG requests waiting for a date, so "Suggested FDG dates" has something to show (round 9).
        xa("x10", "x110", "Mohan Lal", "PET_CT_FDG", 0, { diagnosis: "Ca lung (squamous)", indication: "Initial staging", petCategory: "FRESH", createdAt: now - 4 * 86_400_000 }),
        xa("x11", "x111", "Shalini Gupta", "PET_CT_FDG", 0, { diagnosis: "Ca cervix", indication: "Suspected recurrence, rising CA-125", petCategory: "RECURRENCE", createdAt: now - 6 * 86_400_000 }),
        xa("x12", "x112", "Abdul Karim", "PET_CT_FDG", 0, { diagnosis: "DLBCL", indication: "End of treatment response", petCategory: "INTERIM", createdAt: now - 2 * 86_400_000 }),
        xa("x13", "x113", "Neha Sinha", "PET_CT_FDG", 0, { diagnosis: "Ca breast", indication: "Routine 1-year follow-up", petCategory: "FOLLOW_UP", createdAt: now - 9 * 86_400_000 }),
        xa("x14", "x114", "Pradeep Kumar", "PET_CT_FDG", 0, { diagnosis: "Ca colon", indication: "Staging before surgery", petCategory: "FRESH", priorityReason: "Surgery next week", createdAt: now - 86_400_000 }),
        xa("x15", "x115", "Bhola Prasad", "PET_CT_FDG", 0, { diagnosis: "PUO", indication: "Fever of unknown origin", petCategory: "FRESH", source: "WARD", dischargeBy: Dates.addDays(today, 5), createdAt: now - 2 * 86_400_000 }),
        xa("x16", "x116", "Sarita Devi", "PET_CT_FDG", 0, { diagnosis: "Lymphoma (NHL)", indication: "Interim response", petCategory: "INTERIM", source: "WARD", createdAt: now - 3 * 86_400_000 }),
        xa("x17", "x117", "Raghav Menon", "PET_CT_FDG", 0, { diagnosis: "Sepsis, ? occult malignancy", indication: "Source of infection", petCategory: "FOLLOW_UP", source: "ICU", createdAt: now - 86_400_000 }),
        xa("x18", "x118", "Tenzing Bhutia", "PET_CT_FDG", 0, { diagnosis: "Ca stomach", indication: "Post-treatment follow-up", petCategory: "FOLLOW_UP", source: "WARD", createdAt: now - 5 * 86_400_000 }),
        xa("x19", "x119", "Farida Begum", "PET_CT_FDG", 0, { diagnosis: "Ca ovary", indication: "Recurrence", petCategory: "RECURRENCE", source: "WARD", unavailableDates: [Dates.addDays(today, nextDow(3))], createdAt: now - 2 * 86_400_000 }),
        // Added at reception from the paper register; Ravi Menon has since installed the app (round 16 linking demo).
        xa("x20", "x120", "Ravi Menon", "BONE_SCAN", at(-3, 10, 0), { status: "REPORT_READY", diagnosis: "Ca prostate", indication: "Staging", referrerSpeciality: "Urology" }),
        xa("x21", "x121", "Kamala Menon", "THYROID_SCAN", 0, { diagnosis: "Thyroid nodule", indication: "Hot vs cold nodule", referrerSpeciality: "Endocrinology" }),
        { id: "a8", personId: "pp2", patientId: "p2", patientName: p2, type: "RENAL_DMSA", dateTime: at(-1, 9, 30), doctorName: "Dr. S. Iyer", status: "COMPLETED", notes: "", queueNumber: 2, createdAt: now },
      ],
      changeRequests: [
        { id: "r1", appointmentId: "a4", patientId: "p2", patientName: p2, appointmentLabel: "Thyroid scan", kind: "RESCHEDULE", preferredDate: Dates.addDays(today, 7), reason: "Travelling for work", status: "PENDING", staffNote: "", createdAt: now },
      ],
      reports: [
        { id: "rep1", patientId: "p1", personId: "pp1", patientName: p1, type: "BONE_SCAN", appointmentId: "a2", title: "Whole-body bone scan", summary: "No scintigraphic evidence of skeletal metastases. (Sample text for demo.)", fileUrl: "", readyAt: at(-8, 15), collectedAt: 0, collectedBy: "", collectedByMobile: "" },
        { id: "rep2", patientId: "p2", personId: "pp2", patientName: p2, type: "PET_CT_FDG", appointmentId: "a14", title: "FDG PET-CT", summary: "", fileUrl: "", readyAt: at(-20, 15), collectedAt: at(-18, 11), collectedBy: "Priya Menon (wife)", collectedByMobile: "9000000009" },
        { id: "rep9", patientId: "", personId: "x120", patientName: "Ravi Menon", type: "BONE_SCAN", appointmentId: "x20", title: "Whole-body bone scan", summary: "No scintigraphic evidence of skeletal metastases. (Sample text for demo.)", fileUrl: "", readyAt: at(-1, 15), collectedAt: 0, collectedBy: "", collectedByMobile: "" },
        // Older reports, for the storage page: some ready to archive, one archived, one the patient asked for again.
        { id: "rep3", patientId: "p1", personId: "pp1", patientName: p1, type: "THYROID_SCAN", appointmentId: "", title: "Thyroid scan", summary: "", fileUrl: "fs://demo-old1", readyAt: at(-130, 15), collectedAt: 0, collectedBy: "", collectedByMobile: "", openedAt: at(-129, 19) },
        { id: "rep4", patientId: "", personId: "x101", patientName: "Vikram Singh", type: "PET_CT_FDG", appointmentId: "", title: "FDG PET-CT", summary: "", fileUrl: "fs://demo-old2", readyAt: at(-100, 15), collectedAt: at(-95, 11), collectedBy: "Self", collectedByMobile: "" },
        { id: "rep5", patientId: "p3", personId: "pp3", patientName: "Lakshmi Nair", type: "RENAL_DTPA", appointmentId: "", title: "Renal DTPA scan", summary: "", fileUrl: "fs://demo-old3", readyAt: at(-120, 15), collectedAt: 0, collectedBy: "", collectedByMobile: "" },
        { id: "rep6", patientId: "p2", personId: "pp2", patientName: p2, type: "BONE_SCAN", appointmentId: "", title: "Whole-body bone scan", summary: "", fileUrl: "fs://demo-old4", readyAt: at(-210, 15), collectedAt: 0, collectedBy: "", collectedByMobile: "" },
        { id: "rep7", patientId: "p1", personId: "pp1", patientName: p1, type: "RENAL_DMSA", appointmentId: "", title: "Renal DMSA scan", summary: "", fileUrl: "", readyAt: at(-300, 15), collectedAt: at(-290, 10), collectedBy: "Self", collectedByMobile: "", openedAt: at(-299, 9), archivedAt: at(-150, 10), archivedIn: "NMConnect-reports-archive-2026-07-17-1030.zip" },
        { id: "rep8", patientId: "p2", personId: "pp2", patientName: p2, type: "THYROID_SCAN", appointmentId: "", title: "Thyroid scan", summary: "", fileUrl: "", readyAt: at(-260, 15), collectedAt: at(-250, 10), collectedBy: "Self", collectedByMobile: "", openedAt: at(-259, 9), archivedAt: at(-150, 10), archivedIn: "NMConnect-reports-archive-2026-07-17-1030.zip", reRequestedAt: now - 2 * 3_600_000 },
      ],
      settings: [],
      patientNotices: [
        { id: "pn1", title: "FDG PET-CT scans paused for now", text: "The isotope for FDG scans isn't available at the moment. We will let you know as soon as scans restart. Other scans go ahead as booked.",
          createdAt: now - 26 * 3_600_000, authorUid: "s1", authorName: "Dr. K. Rao", endedAt: 0, endedBy: "", notificationId: "" },
      ],
      enquiries: [
        { id: "q1", patientId: "p1", personId: "pp1", patientName: p1, mobile: "9876543210", topic: "Scan availability", text: "Is the FDG scan working again? My doctor wants it before 30/12/2026.",
          status: "OPEN", createdAt: now - 3 * 3_600_000, lastMessageAt: now - 3 * 3_600_000, lastFromStaff: false, lastPreview: "Is the FDG scan working again? My doctor wants it before 30/12/2026.", lastByName: p1, closedBy: "" },
        { id: "q2", patientId: "p2", personId: "pp2", patientName: p2, mobile: "9123456780", topic: "Preparing for a scan", text: "Can I drink tea before my bone scan?",
          status: "ANSWERED", createdAt: now - 2 * 86_400_000, lastMessageAt: now - 40 * 3_600_000, lastFromStaff: true, lastPreview: "Yes, tea is fine. Please drink plenty of water after the injection.", lastByName: "Sr. Mary Thomas", closedBy: "" },
      ],
      appMeta: [
        { id: "storage", fileBytes: 742 * 1024 ** 2, fileCount: 412, chunkCount: 1260, countedUntil: now - 3_600_000, otherDocs: 5200, recountedAt: now - 9 * 86_400_000,
          updatedAt: now - 3_600_000, archiveAfterDays: 90, archiveUnopenedAfterDays: 180, archivedCount: 61, archivedBytes: 118 * 1024 ** 2,
          lastArchiveAt: at(-150, 10), lastArchiveName: "NMConnect-reports-archive-2026-07-17-1030.zip" },
      ],
      documents: [
        { id: "d2", patientId: "p2", patientName: p2, kind: "CONDITION_UPDATE", fileName: "Condition update", fileUrl: "", note: "Feeling tired, appetite okay. Mild dry mouth.", uploadedAt: now - 3_600_000, reviewed: false },
        { id: "d1", patientId: "p2", patientName: p2, kind: "FOLLOW_UP_REPORT", fileName: "PSA_Nov2026.pdf", fileUrl: "", note: "PSA after cycle 2", uploadedAt: now - 86_400_000, reviewed: false },
      ],
      doctors: [
        { id: "doc1", name: "Dr. K. Rao", designation: "Professor & Head", opdDays: [1, 3, 5], hours: "9:00 AM – 1:00 PM", availableToday: true, note: "", uid: "s1", teleAvailable: true, teleDays: [1, 2, 3, 4, 5], teleNote: "" },
        { id: "doc2", name: "Dr. S. Iyer", designation: "Associate Professor", opdDays: [2, 4, 6], hours: "9:00 AM – 1:00 PM", availableToday: true, note: "", teleAvailable: true, teleDays: [2, 4, 6], teleNote: "" },
        { id: "doc3", name: "Dr. P. Das", designation: "Assistant Professor", opdDays: [1, 2, 3, 4, 5], hours: "2:00 PM – 4:00 PM", availableToday: false, note: "On leave till Monday", teleAvailable: true, teleDays: [1, 2, 3, 4, 5], teleNote: "" },
      ],
      holidays: [
        { id: "h1", date: new Date(year, 11, 25).getTime(), name: "Christmas" },
        { id: "h2", date: new Date(year + 1, 0, 26).getTime(), name: "Republic Day" },
      ],
      notifications: [],
      staffNotes: [
        { id: "sn1", appointmentId: "a10", personId: "pp2", patientName: p2, about: "Bone scan (whole body) · not planned yet",
          text: "Surgery is on Monday. @Arun Kumar can we fit him in on Friday morning?", authorUid: "s2", authorName: "Dr. S. Iyer", mentions: ["s4"], createdAt: now - 3 * 3_600_000 },
      ],
      teamPosts: [
        { id: "tp1", kind: "ANNOUNCEMENT", text: "Gamma camera service visit on Thursday, 9 to 11 AM. Please don't plan gamma scans in that window.",
          authorUid: "s2", authorName: "Dr. S. Iyer", mentions: [], createdAt: now - 26 * 3_600_000, lastActivityAt: now - 20 * 3_600_000, commentCount: 1, answered: false },
        { id: "tp2", kind: "QUESTION", text: "Has the new Tc-99m generator arrived? @Sr. Mary Thomas",
          authorUid: "s4", authorName: "Arun Kumar", mentions: ["s3"], createdAt: now - 5 * 3_600_000, lastActivityAt: now - 5 * 3_600_000, commentCount: 0, answered: false },
      ],
      people: [
        xp("x101", "Vikram Singh", "MALE", 61, "VETERAN", "Hav (Retd)", "Vikram Singh", "SELF", "9000001101", "4 Sikh"),
        xp("x102", "Meena Devi", "FEMALE", 34, "SERVICE", "Nb Sub", "Rajesh Kumar", "SPOUSE", "9000001102", "17 Mech Inf"),
        xp("x103", "Harish Patil", "MALE", 58, "CIVIL", "", "", "SELF", "9000001103"),
        xp("x104", "Joseph Mathew", "MALE", 69, "VETERAN", "Col (Retd)", "Joseph Mathew", "SELF", "9000001104"),
        xp("x105", "Sunita Rao", "FEMALE", 47, "SERVICE", "Maj", "Anil Rao", "SPOUSE", "9000001105", "21 Fd Regt"),
        xp("x106", "Gurpreet Kaur", "FEMALE", 29, "SERVICE", "Capt", "Gurpreet Kaur", "SELF", "9000001106", "MH Kolkata"),
        xp("x107", "Arjun Nair", "MALE", 8, "SERVICE", "Sub", "Prakash Nair", "SON", "9000001107", "3 Madras"),
        xp("x108", "Kavita Joshi", "FEMALE", 52, "CIVIL", "", "", "SELF", "9000001108"),
        xp("x109", "Ramesh Yadav", "MALE", 74, "VETERAN", "Nk (Retd)", "Ramesh Yadav", "SELF", "9000001109"),
        xp("x110", "Mohan Lal", "MALE", 63, "VETERAN", "Sub (Retd)", "Mohan Lal", "SELF", "9000001110"),
        xp("x111", "Shalini Gupta", "FEMALE", 51, "SERVICE", "Lt Col", "Amit Gupta", "SPOUSE", "9000001111", "Sig Regt"),
        xp("x112", "Abdul Karim", "MALE", 44, "SERVICE", "Hav", "Abdul Karim", "SELF", "9000001112", "9 Grenadiers"),
        xp("x113", "Neha Sinha", "FEMALE", 39, "CIVIL", "", "", "SELF", "9000001113"),
        xp("x114", "Pradeep Kumar", "MALE", 66, "VETERAN", "Nb Sub (Retd)", "Pradeep Kumar", "SELF", "9000001114"),
        xp("x115", "Bhola Prasad", "MALE", 70, "VETERAN", "Sep (Retd)", "Bhola Prasad", "FATHER", "9000001115"),
        xp("x116", "Sarita Devi", "FEMALE", 55, "SERVICE", "Sub Maj", "Ram Prasad", "SPOUSE", "9000001116", "1 Bihar"),
        xp("x117", "Raghav Menon", "MALE", 48, "SERVICE", "Col", "Raghav Menon", "SELF", "9000001117", "HQ EC"),
        xp("x118", "Tenzing Bhutia", "MALE", 59, "VETERAN", "Hav (Retd)", "Tenzing Bhutia", "SELF", "9000001118"),
        xp("x120", "Ravi Menon", "MALE", 58, "VETERAN", "Sub (Retd)", "Ravi Menon", "SELF", "09000000007"),
        xp("x121", "Kamala Menon", "FEMALE", 81, "VETERAN", "Sub (Retd)", "Ravi Menon", "MOTHER", "9000000007"),
        xp("x119", "Farida Begum", "FEMALE", 57, "SERVICE", "Sub", "Imran Khan", "SPOUSE", "9000001119", "5 Assam"),
        { id: "pp1", accountId: "p1", name: p1, sex: "FEMALE", age: 52, mobility: "WALKING", category: "SERVICE", servingName: "Suresh Sharma", servingRank: "Lt Col", relation: "SPOUSE", mobile: "9000000001", hospitalId: "NM-2026-0142", createdAt: now },
        { id: "pp1b", accountId: "p1", name: "Suresh Sharma", sex: "MALE", age: 55, mobility: "WALKING", category: "SERVICE", servingName: "Suresh Sharma", servingRank: "Lt Col", relation: "SELF", mobile: "9000000001", hospitalId: "NM-2026-0311", createdAt: now },
        { id: "pp2", accountId: "p2", name: p2, sex: "MALE", age: 67, mobility: "WHEELCHAIR", category: "VETERAN", servingName: p2, servingRank: "Sub Maj (Retd)", relation: "SELF", mobile: "9000000002", hospitalId: "NM-2026-0188", createdAt: now },
        // Ravi Menon signed up in the app after his scan (no hospital ID typed yet).
        { id: "pp7", accountId: "s7", name: "Ravi Menon", sex: "MALE", age: 58, mobility: "WALKING", category: "VETERAN", servingName: "Ravi Menon", servingRank: "Sub (Retd)", relation: "SELF", mobile: "9000000007", hospitalId: "", createdAt: now - 3_600_000 },
        { id: "pp3", accountId: "p3", name: "Lakshmi Nair", sex: "FEMALE", age: 71, mobility: "BEDRIDDEN", category: "CIVIL", servingName: "", servingRank: "", relation: "SELF", mobile: "9000000003", hospitalId: "NM-2026-0203", createdAt: now },
      ],
      scanDays: [
        { id: "PET_CT_FDG", type: "PET_CT_FDG", weekdays: [1, 3, 5], extraDates: [], closedDates: [], capacity: 6 },
        { id: "BONE_SCAN", type: "BONE_SCAN", weekdays: [1, 2, 3, 4, 5, 6], extraDates: [], closedDates: [], capacity: 4 },
      ],
      consults: [
        { id: "c1", patientId: "p2", personId: "pp2", patientName: p2, patientSummary: "Male, 67 y · Veteran · Self · No. JC-45821 · 7 Madras", doctorId: "doc1", doctorUid: "s1", doctorName: "Dr. K. Rao", preferredDate: today, question: "PSA has gone up after cycle 2 of Lu-177. Should I continue with cycle 3? Reports attached.", status: "OPEN", createdAt: now - 7_200_000, closedAt: 0, closedBy: "", movedToDoctorName: "", lastMessageAt: now - 1_800_000, lastMessageBy: "p2", lastMessagePreview: "Voice note" },
        { id: "c2", patientId: "p1", personId: "pp1", patientName: p1, patientSummary: "Female, 52 y · Service · Spouse of Lt Col Suresh Sharma · No. IC-55210 · 12 Sikh LI", doctorId: "doc1", doctorUid: "s1", doctorName: "Dr. K. Rao", preferredDate: Dates.addDays(today, -2), question: "Mild bone pain after the bone scan, is it related?", status: "CLOSED", createdAt: now - 3 * 86_400_000, closedAt: now - 2 * 86_400_000, closedBy: "s1", movedToDoctorName: "", lastMessageAt: now - 2 * 86_400_000, lastMessageBy: "s1", lastMessagePreview: "Advice" },
        { id: "c3", patientId: "p3", personId: "pp3", patientName: "Lakshmi Nair", patientSummary: "Female, 71 y · Civilian · Self", doctorId: "doc2", doctorUid: "s2", doctorName: "Dr. S. Iyer", preferredDate: today, question: "Not visible to Dr. K. Rao", status: "OPEN", createdAt: now, closedAt: 0, closedBy: "", movedToDoctorName: "", lastMessageAt: now, lastMessageBy: "p3", lastMessagePreview: "hello" },
      ],
      therapyPlans: [
        { id: "t1", patientId: "p2", personId: "pp2", patientName: p2, type: "LU177_PSMA", totalCycles: 4, investigationsNeeded: "CBC, KFT, LFT, PSA", notes: "Hb borderline before cycle 2", active: true, updatedAt: now - 86_400_000, updatedBy: "Dept. Front Desk",
          cycles: [
            { number: 1, date: at(-84, 8, 30), status: "DONE", appointmentId: "", note: "" },
            { number: 2, date: at(-42, 8, 30), status: "DONE", appointmentId: "", note: "" },
            { number: 3, date: 0, status: "PLANNED", appointmentId: "", note: "" },
            { number: 4, date: 0, status: "PLANNED", appointmentId: "", note: "" },
          ] },
      ],
      followUps: [
        { id: "f1", appointmentId: "a14", patientId: "p2", personId: "pp2", patientName: p2, type: "PET_CT_FDG", histopathStatus: "Biopsy done, report awaited", investigations: "CECT chest done", presentCondition: "Stable, mild cough", notes: "", nextDate: at(5, 0), status: "OPEN", updatedAt: at(-6, 12), updatedBy: "Dept. Front Desk" },
      ],
      followUpRequests: [
        { id: "fr1", patientId: "p2", personId: "pp2", patientName: p2, appointmentId: "a14", reportId: "", type: "PET_CT_FDG", message: "Please send your histopathology report and tell us how you are.", createdBy: "PET/CT reporting app", createdAt: at(-3, 11), status: "ANSWERED", lastReplyAt: at(-1, 18), lastReplyBy: "p2" },
        { id: "fr2", patientId: "p1", personId: "pp1", patientName: p1, appointmentId: "a1", reportId: "", type: "BONE_SCAN", message: "Please send your latest PSA value.", createdBy: "Dept. Front Desk", createdAt: at(-1, 10), status: "OPEN", lastReplyAt: 0, lastReplyBy: "" },
      ],
      openSlots: [
        { id: "s1", type: "PET_CT_PSMA", dateTime: at(2, 9, 30), doctorName: "Dr. K. Rao", sourceAppointmentId: "x", status: "CLAIMED", claimedBy: "p3", claimedByName: "Lakshmi Nair", claimedAppointmentId: "a13", createdAt: now - 7_200_000, notifiedBy: "s3", notifiedByName: "Sr. Mary Thomas", notifiedAt: now - 5_400_000, notifiedCount: 2 },
        { id: "s2", type: "BONE_SCAN", dateTime: at(4, 10, 30), doctorName: "Dr. S. Iyer", sourceAppointmentId: "y", status: "NEW", claimedBy: "", claimedByName: "", claimedAppointmentId: "", createdAt: now - 1_800_000, notifiedBy: "", notifiedByName: "", notifiedAt: 0, notifiedCount: 0 },
      ],
    };
    if (busy) addBusyDemo(this.data);
  }

  protected emit(col: Collection) {
    const rows = this.data[col].map((r) => ({ ...r }));
    this.listeners.get(col)?.forEach((cb) => cb(rows));
  }

  onAuth(cb: (u: UserProfile | null) => void) {
    this.authCbs.add(cb);
    cb(this.user);
    return () => void this.authCbs.delete(cb);
  }

  /** Starting passwords of accounts made on the Staff & roles page in this demo, so they can sign in. */
  private passwords = new Map<string, string>();

  async signIn(email: string, password = "") {
    const e = email.trim().toLowerCase();
    if (e !== "staff@demo") {
      // Demo: a colleague added on Staff & roles signs in with the starting password the Admin chose.
      const r = this.data.users.find((u) => String(u.email).toLowerCase() === e && u.role === "STAFF");
      if (!r || this.passwords.get(e) !== password) throw new Error("Demo mode: sign in as staff@demo with any password, or as a colleague you added on Staff & roles.");
      this.user = {
        uid: String(r.uid ?? r.id), name: String(r.name ?? ""), email: e, phone: "", role: "STAFF", hospitalId: "",
        staffRole: String(r.staffRole ?? ""), admin: r.admin === true, mustChangePassword: r.mustChangePassword === true,
      };
    } else {
      this.user = { uid: "s1", name: "Dept. Front Desk", email: "staff@demo", phone: "", role: "STAFF", hospitalId: "", staffRole: "RECEPTION", admin: true };
    }
    this.authCbs.forEach((cb) => cb(this.user));
    return this.user;
  }

  async createLogin(email: string, password: string, record: Record<string, unknown>) {
    const e = email.trim().toLowerCase();
    if (this.data.users.some((u) => String(u.email).toLowerCase() === e)) {
      throw Object.assign(new Error("An account with this email already exists."), { code: "auth/email-already-in-use" });
    }
    const uid = `demo${++this.seq}`;
    await this.set("users", uid, { ...record, uid });
    this.passwords.set(e, password);
    return uid;
  }

  async changePassword(current: string, next: string) {
    const u = this.user;
    if (!u) throw new Error("Please sign in again.");
    const known = this.passwords.get(u.email.toLowerCase());
    if (known !== undefined && known !== current) throw Object.assign(new Error("wrong"), { code: "auth/invalid-credential" });
    this.passwords.set(u.email.toLowerCase(), next);
    await this.update("users", u.uid, { mustChangePassword: false, passwordChangedAt: Date.now() });
    this.user = { ...u, mustChangePassword: false };
    this.authCbs.forEach((cb) => cb(this.user));
  }

  async signOut() {
    this.user = null;
    this.authCbs.forEach((cb) => cb(null));
  }

  async sendPasswordReset() {
    throw new Error("Password reset isn't available in Demo mode.");
  }

  listen(col: Collection, cb: (rows: Row[]) => void, _onError?: (e: Error) => void, filter?: [string, string]) {
    // Like the live database: "users" lists patients only (staff come from listenStaff).
    const own = (rows: Row[]) => (col === "users" ? rows.filter((r) => r.role === "PATIENT") : rows);
    const wrapped = (rows: Row[]) => cb(own(filter ? rows.filter((r) => r[filter[0]] === filter[1]) : rows));
    if (!this.listeners.has(col)) this.listeners.set(col, new Set());
    this.listeners.get(col)!.add(wrapped);
    queueMicrotask(() => wrapped(this.data[col].map((r) => ({ ...r }))));
    return () => void this.listeners.get(col)!.delete(wrapped);
  }

  private messages = new Map<string, Row[]>();
  private msgListeners = new Map<string, Set<(rows: Row[]) => void>>();

  listenMessages(consultId: string, cb: (rows: Row[]) => void) {
    if (!this.msgListeners.has(consultId)) this.msgListeners.set(consultId, new Set());
    this.msgListeners.get(consultId)!.add(cb);
    queueMicrotask(() => cb([...(this.messages.get(consultId) ?? [])]));
    return () => void this.msgListeners.get(consultId)!.delete(cb);
  }

  async addMessage(consultId: string, data: Record<string, unknown>) {
    const id = `msg${++this.seq}`;
    this.messages.set(consultId, [...(this.messages.get(consultId) ?? []), { ...data, id }]);
    this.msgListeners.get(consultId)?.forEach((cb) => cb([...(this.messages.get(consultId) ?? [])]));
    return id;
  }

  listenReplies(requestId: string, cb: (rows: Row[]) => void) {
    return this.listenMessages("fur:" + requestId, cb);
  }

  addReply(requestId: string, data: Record<string, unknown>) {
    return this.addMessage("fur:" + requestId, data);
  }

  listenSub(col: Collection, id: string, sub: string, cb: (rows: Row[]) => void) {
    return this.listenMessages(`${col}/${id}/${sub}`, cb);
  }

  addSub(col: Collection, id: string, sub: string, data: Record<string, unknown>) {
    return this.addMessage(`${col}/${id}/${sub}`, data);
  }

  /** Where a sub-collection's rows are kept here: replies and consult messages use their own older keys. */
  private subKey(col: Collection, id: string, sub: string) {
    return col === "followUpRequests" && sub === "replies" ? "fur:" + id : col === "consults" && sub === "messages" ? id : `${col}/${id}/${sub}`;
  }

  async removeSub(col: Collection, id: string, sub: string, subId: string) {
    const key = this.subKey(col, id, sub);
    this.messages.set(key, (this.messages.get(key) ?? []).filter((r) => r.id !== subId));
    this.msgListeners.get(key)?.forEach((cb) => cb([...(this.messages.get(key) ?? [])]));
  }

  async readSub(col: Collection, id: string, sub: string) {
    const key = this.subKey(col, id, sub);
    return (this.messages.get(key) ?? []).map((r) => ({ ...r }));
  }

  async increment(col: Collection, id: string, field: string, by: number, extra: Record<string, unknown> = {}) {
    const row = this.data[col].find((r) => r.id === id);
    await this.update(col, id, { ...extra, [field]: Number(row?.[field] ?? 0) + by });
  }

  listenStaff(cb: (rows: Row[]) => void, _onError?: (e: Error) => void, includeFormer = false) {
    const keep = includeFormer ? ["STAFF", "FORMER_STAFF"] : ["STAFF"];
    const wrapped = (rows: Row[]) => cb(rows.filter((r) => keep.includes(String(r.role))));
    if (!this.listeners.has("users")) this.listeners.set("users", new Set());
    this.listeners.get("users")!.add(wrapped);
    queueMicrotask(() => wrapped(this.data.users.map((r) => ({ ...r }))));
    return () => void this.listeners.get("users")!.delete(wrapped);
  }

  currentUser() {
    return this.user;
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
    if (col === "users" && this.user && id === this.user.uid) {
      const u = this.user;
      this.user = { ...u, staffRole: String(patch.staffRole ?? u.staffRole ?? ""), admin: patch.admin === undefined ? u.admin : patch.admin === true };
      this.authCbs.forEach((cb) => cb(this.user));
    }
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

  private auditRows: AuditEntry[] = [];
  private auditCbs = new Set<(rows: AuditEntry[]) => void>();

  audit(action: AuditAction, info: AuditInfo = {}) {
    if (!this.user) return;
    this.auditRows = [{ ...info, id: `l${Date.now()}`, action, byUid: this.user.uid, byName: this.user.name, at: Date.now() }, ...this.auditRows];
    this.auditCbs.forEach((cb) => cb(this.auditRows));
  }

  listenAudit(max: number, cb: (rows: AuditEntry[]) => void) {
    const send = (rows: AuditEntry[]) => cb(rows.slice(0, max));
    this.auditCbs.add(send);
    queueMicrotask(() => send(this.auditRows));
    return () => { this.auditCbs.delete(send); };
  }

  /** Small sample PDFs, so the archive download works in Demo mode. */
  private demoFile(ref: string): LocalFile | undefined {
    const m = ref.match(/^fs:\/\/demo-old(\d)$/);
    if (!m) return undefined;
    const r = this.data.reports.find((x) => x.fileUrl === ref);
    return { name: "Report.pdf", mime: "application/pdf", bytes: samplePdf(`Sample report ${m[1]}: ${String(r?.patientName ?? "")}, ${String(r?.title ?? "")}`) };
  }

  async listFiles(since: number): Promise<FileMeta[]> {
    // Demo: the tally already holds the sample data; nothing new to add.
    return since > 0 ? [] : [{ id: "all", size: 742 * 1024 ** 2, chunkCount: 1260, createdAt: Date.now() - 3_600_000 }];
  }

  async countDocs(col: string) {
    return col in this.data ? this.data[col as Collection].length * 40 : 0;
  }

  async deleteFile(ref: string): Promise<FileMeta | null> {
    const f = this.files.get(ref.slice(5));
    this.files.delete(ref.slice(5));
    return f ? { id: ref.slice(5), size: f.bytes.length, chunkCount: 1, createdAt: Date.now() } : null;
  }

  async setIf(col: Collection, id: string, field: string, expected: number, data: Record<string, unknown>) {
    const cur = this.data[col].find((r) => r.id === id);
    if (Number(cur?.[field] ?? 0) !== expected) return false;
    await this.set(col, id, { ...(cur ?? {}), ...data });
    return true;
  }

  async query(col: Collection, field: string, value: string) {
    return this.data[col].filter((r) => r[field] === value).map((r) => ({ ...r }));
  }

  /** Demo files have no owner record; nothing to change. */
  async setFileOwner(_ref: string, _patientId: string) {}

  async fetchFile(ref: string) {
    const sample = this.demoFile(ref);
    if (sample) return sample;
    const f = this.files.get(ref.slice(5));
    if (!f) throw new Error("Sample files can't be opened in Demo mode.");
    this.audit("VIEW_FILE", { fileRef: ref, fileName: f.name });
    return f;
  }
}

/** A one-page PDF with one line of text. */
function samplePdf(text: string): Uint8Array {
  const t = text.replace(/[()\\]/g, " ").replace(/[^\x20-\x7e]/g, "?");
  const stream = `BT /F1 14 Tf 60 760 Td (${t}) Tj 0 -24 Td (NMConnect demo - not a real report) Tj ET`;
  const objs = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let out = "%PDF-1.4\n";
  const offs: number[] = [];
  objs.forEach((o, i) => { offs.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offs.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("");
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new TextEncoder().encode(out);
}
