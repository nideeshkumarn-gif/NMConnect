// Mirrors app/src/main/java/com/nmconnect/data/Models.kt and the Rules / Messages objects in
// DemoRepository.kt. Field names and enum values must stay identical to the Android app,
// because both read and write the same Firestore collections.

export type Role = "PATIENT" | "STAFF";

export interface UserProfile {
  uid: string;
  name: string;
  email: string;
  phone: string;
  role: Role;
  /** Hospital registration number (MRN / UHID). */
  hospitalId: string;
}

export type ServiceCategory = "PET" | "GAMMA" | "THERAPY" | "OPD";
export const CATEGORY_LABEL: Record<ServiceCategory, string> = {
  PET: "PET scans",
  GAMMA: "Gamma camera scans",
  THERAPY: "Radionuclide therapy",
  OPD: "OPD consultation",
};

export const SERVICE_TYPES = {
  PET_CT_FDG: { label: "FDG PET-CT", category: "PET" },
  PET_CT_PSMA: { label: "PSMA PET-CT", category: "PET" },
  PET_CT_DOTA: { label: "DOTA PET-CT", category: "PET" },
  BONE_SCAN: { label: "Whole-body bone scan", category: "GAMMA" },
  THYROID_SCAN: { label: "Thyroid scan", category: "GAMMA" },
  RENAL_DTPA: { label: "Renal scan (DTPA)", category: "GAMMA" },
  RENAL_DMSA: { label: "Renal scan (DMSA)", category: "GAMMA" },
  MYOCARDIAL_PERFUSION: { label: "Myocardial perfusion scan", category: "GAMMA" },
  HIDA: { label: "Hepatobiliary (HIDA) scan", category: "GAMMA" },
  PARATHYROID: { label: "Parathyroid scan", category: "GAMMA" },
  OPD_CONSULT: { label: "OPD consultation", category: "OPD" },
  I131_THERAPY: { label: "I-131 therapy (thyroid)", category: "THERAPY" },
  LU177_PSMA: { label: "Lu-177 PSMA therapy", category: "THERAPY" },
  LU177_DOTATATE: { label: "Lu-177 DOTATATE therapy", category: "THERAPY" },
} as const satisfies Record<string, { label: string; category: ServiceCategory }>;
export type ServiceType = keyof typeof SERVICE_TYPES;
export const serviceLabel = (t: ServiceType) => SERVICE_TYPES[t]?.label ?? t;

export type AppointmentStatus =
  | "REQUESTED" | "CONFIRMED" | "CHECKED_IN" | "COMPLETED" | "REPORT_READY" | "CANCELLED" | "NO_SHOW";
export const STATUS_LABEL: Record<AppointmentStatus, string> = {
  REQUESTED: "Requested",
  CONFIRMED: "Confirmed",
  CHECKED_IN: "Checked in",
  COMPLETED: "Completed",
  REPORT_READY: "Report ready",
  CANCELLED: "Cancelled",
  NO_SHOW: "Did not attend",
};

export interface Appointment {
  id: string;
  patientId: string;
  patientName: string;
  type: ServiceType;
  /** Date and time of the appointment, epoch milliseconds. */
  dateTime: number;
  doctorName: string;
  status: AppointmentStatus;
  notes: string;
  /** Token number in the day's queue, set at check-in. */
  queueNumber: number;
  createdAt: number;
  /** Scan requisition form the patient sent, "fs://id", or empty. */
  requisitionUrl: string;
  requisitionName: string;
  /** Doctor the patient chose for an OPD visit. */
  doctorId: string;
}

/** PET and gamma scans are requested without a date; staff plan the date later. */
export const isScan = (t: ServiceType) => {
  const c = SERVICE_TYPES[t]?.category;
  return c === "PET" || c === "GAMMA";
};
/** dateTime 0 always means "not planned yet". */
export const isUnplanned = (a: Appointment) => a.status === "REQUESTED" && a.dateTime === 0;

export type SlotStatus = "OPEN" | "CLAIMED" | "FILLED" | "WITHDRAWN";

/** A planned scan time freed by a cancellation, offered to patients waiting for the same scan. */
export interface OpenSlot {
  id: string;
  type: ServiceType;
  dateTime: number;
  doctorName: string;
  sourceAppointmentId: string;
  status: SlotStatus;
  /** uid of the patient who asked for it, or "". */
  claimedBy: string;
  claimedByName: string;
  /** The claimant's waiting (unplanned) request. */
  claimedAppointmentId: string;
  createdAt: number;
}

export type RequestKind = "RESCHEDULE" | "UNABLE_TO_COME" | "CANCEL";
export const REQUEST_KIND_LABEL: Record<RequestKind, string> = {
  RESCHEDULE: "Reschedule",
  UNABLE_TO_COME: "Unable to come",
  CANCEL: "Cancel",
};
export type RequestStatus = "PENDING" | "APPROVED" | "DECLINED";
export const REQUEST_STATUS_LABEL: Record<RequestStatus, string> = {
  PENDING: "Pending",
  APPROVED: "Approved",
  DECLINED: "Declined",
};

export interface ChangeRequest {
  id: string;
  appointmentId: string;
  patientId: string;
  patientName: string;
  appointmentLabel: string;
  kind: RequestKind;
  /** Preferred new date for a reschedule, epoch ms, or 0. */
  preferredDate: number;
  reason: string;
  status: RequestStatus;
  staffNote: string;
  createdAt: number;
}

export interface Report {
  id: string;
  patientId: string;
  appointmentId: string;
  title: string;
  summary: string;
  /** "fs://{id}" for a file stored in Firestore, or empty. */
  fileUrl: string;
  readyAt: number;
}

export type DocKind = "THERAPY_DOCUMENT" | "FOLLOW_UP_REPORT" | "PREVIOUS_SCAN" | "PRESCRIPTION" | "OTHER";
export const DOC_KIND_LABEL: Record<DocKind, string> = {
  THERAPY_DOCUMENT: "Therapy document",
  FOLLOW_UP_REPORT: "Follow-up report",
  PREVIOUS_SCAN: "Previous scan / report",
  PRESCRIPTION: "Referral / prescription",
  OTHER: "Other",
};

export interface PatientDocument {
  id: string;
  patientId: string;
  patientName: string;
  kind: DocKind;
  fileName: string;
  fileUrl: string;
  note: string;
  uploadedAt: number;
  reviewed: boolean;
}

export interface Doctor {
  id: string;
  name: string;
  designation: string;
  /** Days of OPD, 1 = Monday … 7 = Sunday. */
  opdDays: number[];
  hours: string;
  availableToday: boolean;
  note: string;
}

export interface Holiday {
  id: string;
  /** Local midnight of the holiday, epoch ms. */
  date: number;
  name: string;
}

export interface AppNotification {
  id: string;
  /** "" means a notice for every patient. */
  userId: string;
  title: string;
  body: string;
  createdAt: number;
  read: boolean;
}

export interface LocalFile {
  name: string;
  mime: string;
  bytes: Uint8Array;
}

export const MAX_FILE_BYTES = 5 * 1024 * 1024;
export const DAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

// ---------- Dates (browser local time, like the app's device time zone) ----------

export const Dates = {
  startOfDay(ms: number) {
    const d = new Date(ms);
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  },
  today() {
    return Dates.startOfDay(Date.now());
  },
  addDays(dayStart: number, n: number) {
    const d = new Date(dayStart);
    d.setDate(d.getDate() + n);
    return d.getTime();
  },
  sameDay(a: number, b: number) {
    return Dates.startOfDay(a) === Dates.startOfDay(b);
  },
  /** "Tue, 8 Dec 2026", same as the app. */
  date(ms: number) {
    const d = new Date(ms);
    const wd = d.toLocaleDateString("en-GB", { weekday: "short" });
    const rest = d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
    return `${wd}, ${rest}`;
  },
  time(ms: number) {
    return new Date(ms).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  },
  dateTime(ms: number) {
    return `${Dates.date(ms)} · ${Dates.time(ms)}`;
  },
  /** Value for <input type="date">. */
  toInput(ms: number) {
    const d = new Date(ms);
    const p = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  },
  /** Local midnight from an <input type="date"> value. */
  fromInput(v: string) {
    const [y, m, d] = v.split("-").map(Number);
    return new Date(y, m - 1, d).getTime();
  },
  at(dayStart: number, hour: number, minute: number) {
    const d = new Date(dayStart);
    d.setHours(hour, minute, 0, 0);
    return d.getTime();
  },
  slots: [
    [8, 30], [9, 30], [10, 30], [11, 30], [12, 30], [14, 0], [15, 0],
  ] as [number, number][],
  slotLabel([h, m]: [number, number]) {
    return Dates.time(new Date(2000, 0, 1, h, m).getTime());
  },
};

// ---------- Booking rules shared with the app ----------

export const Rules = {
  /** Returns an error message, or null when the date can be booked. */
  validateDate(dateTime: number, holidays: Holiday[]): string | null {
    if (Dates.startOfDay(dateTime) < Dates.today()) return "Please choose a future date.";
    if (new Date(dateTime).getDay() === 0) return "The department is closed on Sundays.";
    const h = holidays.find((x) => Dates.sameDay(x.date, dateTime));
    if (h) return `The department is closed on ${Dates.date(h.date)} (${h.name}).`;
    return null;
  },

  applyApprovedRequest(a: Appointment, r: ChangeRequest): Appointment {
    if (r.kind === "RESCHEDULE") {
      const old = new Date(a.dateTime);
      const dateTime = r.preferredDate > 0
        ? Dates.at(Dates.startOfDay(r.preferredDate), old.getHours(), old.getMinutes())
        : a.dateTime;
      return { ...a, dateTime, status: "CONFIRMED" };
    }
    return { ...a, status: "CANCELLED" };
  },
};

// ---------- Text of notifications sent to patients (same warm wording as the app) ----------

export const Messages = {
  scheduledTitle(type: ServiceType) {
    return SERVICE_TYPES[type].category === "THERAPY" ? "Your therapy date is set" : "We've booked a time for you";
  },
  scheduledBody(type: ServiceType, dateTime: number) {
    return `${serviceLabel(type)} on ${Dates.dateTime(dateTime)}. We've added a few simple steps to help you prepare. We'll be ready for you.`;
  },
  statusMessage(a: Appointment, status: AppointmentStatus): [string, string] | null {
    const label = serviceLabel(a.type);
    switch (status) {
      case "CONFIRMED":
        return ["You're all set", `Your ${label} on ${Dates.dateTime(a.dateTime)} is confirmed. If anything changes, just let us know in the app.`];
      case "CHECKED_IN":
        return ["Welcome, you're checked in", `Your token number is ${a.queueNumber}. Please relax, we'll call you shortly.`];
      case "COMPLETED":
        return ["Thank you for coming in", `Your ${label} is done. Our doctors are looking at it carefully, and we'll tell you as soon as your report is ready.`];
      case "REPORT_READY":
        return ["Your report is ready", `Your ${label} report is ready. Please go over it with your doctor, and reach out if anything is unclear.`];
      case "CANCELLED":
        return ["We're sorry, your appointment was cancelled", `Your ${label} on ${Dates.date(a.dateTime)} couldn't go ahead. Your care still matters to us. Whenever you're ready, tap Find a new time and we'll make room for you.`];
      case "NO_SHOW":
        return ["We missed you today", "We hope you're okay. Whenever you're ready, you can pick a new time in the app."];
      default:
        return null;
    }
  },
  requestResolved(r: ChangeRequest, approve: boolean, note: string): [string, string] {
    const extra = note.trim() ? ` A note from us: ${note.trim()}` : "";
    const kind = REQUEST_KIND_LABEL[r.kind].toLowerCase();
    return approve
      ? ["Done, we've updated it for you", `Your ${kind} request for ${r.appointmentLabel} has been taken care of.${extra}`]
      : ["About your request", `We couldn't arrange your ${kind} request for ${r.appointmentLabel} this time, and we're sorry.${extra} Please call us and we'll work it out together.`];
  },
  documentReviewed(d: PatientDocument): [string, string] {
    return ["Thank you, we have it", `We've looked at your ${DOC_KIND_LABEL[d.kind].toLowerCase()} (${d.fileName}).`];
  },
  holiday(date: number, name: string): [string, string] {
    return ["A small heads-up", `We're closed on ${Dates.date(date)} (${name}).`];
  },
};
