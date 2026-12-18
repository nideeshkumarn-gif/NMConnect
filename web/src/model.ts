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
  /** Staff job title key (see staffRoles.ts), e.g. "DOCTOR". Staff only. */
  staffRole?: string;
  /** Admin rights: manage staff, read the access log, archive reports. Staff only. */
  admin?: boolean;
  /** Set when an Admin creates the account with a starting password: the person must choose their own at first sign-in. */
  mustChangePassword?: boolean;
  /**
   * Which patient app this account last opened: "IPHONE" or "WEB" (the patient web app at /patient/, on an
   * iPhone or another browser) or "ANDROID". Written by the patient's own app on each start; "" if not known yet.
   */
  appUsed?: AppUsed;
}

export type AppUsed = "" | "IPHONE" | "WEB" | "ANDROID";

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
  // Gamma scans: the gamma reporter's study order, grouped by body system. Stored values are the keys,
  // so order and labels can change freely. Mirrors Models.kt.
  BONE_SCAN: { label: "Bone scan (whole body)", short: "Bone scan", category: "GAMMA", group: "Bone", keywords: "whole body bone scan skeletal metastases WBBS MDP" },
  THREE_PHASE_BONE: { label: "Three-phase bone scan", short: "3-phase bone", category: "GAMMA", group: "Bone", keywords: "triple phase bone" },
  THYROID_SCAN: { label: "Thyroid scan", short: "Thyroid", category: "GAMMA", group: "Thyroid and parathyroid", keywords: "pertechnetate" },
  RAIU: { label: "Radioiodine uptake (RAIU)", short: "RAIU", category: "GAMMA", group: "Thyroid and parathyroid", keywords: "iodine uptake" },
  I131_WBS: { label: "I-131 whole body scan", short: "I-131 WBS", category: "GAMMA", group: "Thyroid and parathyroid", keywords: "radioiodine WBS" },
  PARATHYROID: { label: "Parathyroid scan", short: "Parathyroid", category: "GAMMA", group: "Thyroid and parathyroid", keywords: "MIBI sestamibi" },
  PARATHYROID_DUAL: { label: "Parathyroid scan (dual isotope)", short: "Parathyroid dual", category: "GAMMA", group: "Thyroid and parathyroid", keywords: "MIBI subtraction" },
  RENAL_DTPA: { label: "Renal DTPA (dynamic, GFR)", short: "DTPA", category: "GAMMA", group: "Kidneys and bladder", keywords: "kidney renogram" },
  RENAL_DTPA_ACEI: { label: "Renal DTPA with ACE inhibitor (enalapril)", short: "DTPA + ACEI", category: "GAMMA", group: "Kidneys and bladder", keywords: "kidney captopril renovascular" },
  RENAL_DTPA_DONOR: { label: "Renal DTPA (prospective renal donor)", short: "DTPA donor", category: "GAMMA", group: "Kidneys and bladder", keywords: "kidney donor GFR" },
  RENAL_EC: { label: "Renal EC (dynamic)", short: "Renal EC", category: "GAMMA", group: "Kidneys and bladder", keywords: "kidney EC renogram" },
  RENAL_DMSA: { label: "Renal DMSA (cortical)", short: "DMSA", category: "GAMMA", group: "Kidneys and bladder", keywords: "kidney scarring" },
  DRCG: { label: "Direct radionuclide cystography (DRCG)", short: "DRCG", category: "GAMMA", group: "Kidneys and bladder", keywords: "bladder reflux VUR" },
  MYOCARDIAL_PERFUSION: { label: "Myocardial perfusion (physiological / exercise stress)", short: "MPI exercise", category: "GAMMA", group: "Heart", keywords: "MPI stress rest treadmill TMT cardiac" },
  MPI_PHARMA: { label: "Myocardial perfusion (pharmacological stress)", short: "MPI pharma", category: "GAMMA", group: "Heart", keywords: "MPI dipyridamole adenosine dobutamine cardiac" },
  MPI_REST: { label: "Myocardial perfusion (rest only / viability)", short: "MPI rest", category: "GAMMA", group: "Heart", keywords: "MPI viability cardiac" },
  MUGA: { label: "MUGA (gated blood pool)", short: "MUGA", category: "GAMMA", group: "Heart", keywords: "ejection fraction LVEF cardiac" },
  LUNG_VQ: { label: "Lung V/Q scan", short: "Lung V/Q", category: "GAMMA", group: "Lungs", keywords: "ventilation perfusion embolism" },
  LUNG_PERFUSION: { label: "Lung perfusion scan", short: "Lung perfusion", category: "GAMMA", group: "Lungs", keywords: "MAA" },
  MAA_SHUNT: { label: "MAA scan (right-to-left shunt)", short: "MAA shunt", category: "GAMMA", group: "Lungs", keywords: "shunt" },
  HIDA: { label: "Hepatobiliary (HIDA) scan", short: "HIDA", category: "GAMMA", group: "Liver, gut and salivary glands", keywords: "mebrofenin gall bladder biliary" },
  LIVER_SCAN: { label: "Liver scan (HIDA, sulphur colloid, RBC)", short: "Liver scan", category: "GAMMA", group: "Liver, gut and salivary glands", keywords: "hepatic" },
  GASTRIC_EMPTYING: { label: "Gastric emptying (solid)", short: "GE solid", category: "GAMMA", group: "Liver, gut and salivary glands", keywords: "stomach" },
  GASTRIC_EMPTYING_LIQUID: { label: "Gastric emptying (liquid)", short: "GE liquid", category: "GAMMA", group: "Liver, gut and salivary glands", keywords: "stomach" },
  GE_REFLUX: { label: "GE reflux study", short: "GE reflux", category: "GAMMA", group: "Liver, gut and salivary glands", keywords: "gastro-oesophageal GERD milk scan" },
  GI_BLEED: { label: "GI bleed scan", short: "GI bleed", category: "GAMMA", group: "Liver, gut and salivary glands", keywords: "RBC bleeding" },
  MECKELS: { label: "Meckel's scan", short: "Meckel's", category: "GAMMA", group: "Liver, gut and salivary glands", keywords: "meckels diverticulum" },
  HSA_PROTEIN_LOSS: { label: "Tc-99m HSA scan (protein loss)", short: "HSA scan", category: "GAMMA", group: "Liver, gut and salivary glands", keywords: "protein losing enteropathy" },
  SALIVARY: { label: "Salivary scintigraphy", short: "Salivary", category: "GAMMA", group: "Liver, gut and salivary glands", keywords: "salivary gland" },
  LYMPHO_LIMBS: { label: "Lymphoscintigraphy (limbs)", short: "Lympho limbs", category: "GAMMA", group: "Lymphatic system", keywords: "lymphoedema" },
  SENTINEL_NODE: { label: "Lymphoscintigraphy / sentinel node", short: "Sentinel node", category: "GAMMA", group: "Lymphatic system", keywords: "SLN" },
  MIBG: { label: "MIBG scan", short: "MIBG", category: "GAMMA", group: "Brain and tumour (MIBG)", keywords: "neuroblastoma pheochromocytoma adrenal" },
  BRAIN_SPECT: { label: "Brain perfusion SPECT", short: "Brain SPECT", category: "GAMMA", group: "Brain and tumour (MIBG)", keywords: "ECD HMPAO" },
  DACRYO: { label: "Dacryoscintigraphy", short: "Dacryo", category: "GAMMA", group: "Other studies", keywords: "lacrimal tear duct" },
  HSSG: { label: "Hysterosalpingoscintigraphy (HSSG)", short: "HSSG", category: "GAMMA", group: "Other studies", keywords: "fallopian tubes" },
  TESTICULAR: { label: "Testicular scintigraphy", short: "Testicular", category: "GAMMA", group: "Other studies", keywords: "torsion" },
  PLEURO_PERITONEAL: { label: "Pleuro-peritoneal scan", short: "Pleuro-peritoneal", category: "GAMMA", group: "Other studies", keywords: "hydrothorax" },
  OTHER_GAMMA: { label: "Other gamma scan", short: "Other gamma", category: "GAMMA", group: "Other studies", keywords: "" },
  OPD_CONSULT: { label: "OPD consultation", category: "OPD" },
  I131_THERAPY: { label: "I-131 therapy (thyroid)", category: "THERAPY" },
  LU177_PSMA: { label: "Lu-177 PSMA therapy", category: "THERAPY" },
  LU177_DOTATATE: { label: "Lu-177 DOTATATE therapy", category: "THERAPY" },
} as const satisfies Record<string, { label: string; category: ServiceCategory; group?: string; keywords?: string; short?: string }>;
export type ServiceType = keyof typeof SERVICE_TYPES;
export const serviceLabel = (t: ServiceType) => SERVICE_TYPES[t]?.label ?? t;
/** Short name for tight tables ("DTPA", "MPI pharma"); the full label where there is none. Mirrors Models.kt. */
export const shortServiceLabel = (t: ServiceType): string => (SERVICE_TYPES[t] as { short?: string })?.short ?? serviceLabel(t);
/** Body-system group of a gamma scan ("Heart", "Bone"...), or "" for other services. */
export const serviceGroup = (t: ServiceType): string => (SERVICE_TYPES[t] as { group?: string })?.group ?? "";
/** Lower-case search words; hyphens and brackets count as spaces, so "whole body" finds "Whole-body". */
export const searchWords = (s: string) => s.toLowerCase().split(/[^\p{L}\p{N}']+/u).filter(Boolean);
/** True when every word of [query] appears in the scan's label, group or keywords. */
export const serviceMatches = (t: ServiceType, query: string) => {
  const hay = searchWords(`${serviceLabel(t)} ${serviceGroup(t)} ${(SERVICE_TYPES[t] as { keywords?: string })?.keywords ?? ""}`).join(" ");
  return searchWords(query).every((w) => hay.includes(w));
};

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
  /** The patient profile (people/{id}) this visit is for. patientId stays the account uid. */
  personId: string;
  /** Where the patient is coming from; ICU and WARD are planned first. */
  source: Source;
  priorityReason: string;
  /** When the patient confirmed from the 2-day reminder, 0 = not yet. */
  patientConfirmedAt: number;
  /** uid of the staff member who last changed the status (check-in, done…). "" if unknown. */
  statusBy?: string;
  /** Scan details staff fill in for the reporting worklist (round 5). */
  diagnosis: string;
  indication: string;
  referrerName: string;
  referrerRank: string;
  referrerSpeciality: string;
  previousScanId: string;
  /** PET only: why the scan is being done (round 6). "" = not set. */
  petCategory: PetCategory;
  /** FDG auto-suggest limits (round 9). Ward/ICU: expected discharge day, the scan must be on or before it. 0 = none. */
  dischargeBy?: number;
  /** Earliest day the scan may be done (e.g. after chemotherapy), local midnight. 0 = none. */
  notBefore?: number;
  /** Days the patient can't come, local midnight each. */
  unavailableDates?: number[];
}

export type PetCategory = "" | "FRESH" | "INTERIM" | "FOLLOW_UP" | "RECURRENCE";
export const PET_CATEGORY_LABEL: Record<Exclude<PetCategory, "">, string> = {
  FRESH: "Fresh case", INTERIM: "Interim response", FOLLOW_UP: "Follow-up", RECURRENCE: "Recurrence",
};

export const SCAN_DETAIL_FIELDS = ["diagnosis", "indication", "referrerRank", "referrerName", "referrerSpeciality", "previousScanId", "petCategory"] as const;
export type ScanDetails = Pick<Appointment, (typeof SCAN_DETAIL_FIELDS)[number]>;
export const NO_SCAN_DETAILS: ScanDetails = { diagnosis: "", indication: "", referrerName: "", referrerRank: "", referrerSpeciality: "", previousScanId: "", petCategory: "" };

export type Source = "OPD" | "WARD" | "ICU";
export const SOURCE_LABEL: Record<Source, string> = { OPD: "OPD", WARD: "Ward", ICU: "ICU" };
const SOURCE_RANK: Record<Source, number> = { ICU: 0, WARD: 1, OPD: 2 };

/** ICU, then ward, then OPD; then those with a priority reason; then oldest first. */
export function byPriority(a: Appointment, b: Appointment) {
  return SOURCE_RANK[a.source] - SOURCE_RANK[b.source]
    || Number(!a.priorityReason.trim()) - Number(!b.priorityReason.trim())
    || a.createdAt - b.createdAt;
}
export const isUrgent = (a: Appointment) => a.source !== "OPD" || !!a.priorityReason;

// ---------- Patient profiles (one account can hold several, e.g. self and spouse) ----------

export type Sex = "MALE" | "FEMALE" | "OTHER";
export const SEX_LABEL: Record<Sex, string> = { MALE: "Male", FEMALE: "Female", OTHER: "Other" };
export type Mobility = "WALKING" | "WHEELCHAIR" | "BEDRIDDEN";
export const MOBILITY_LABEL: Record<Mobility, string> = { WALKING: "Walking", WHEELCHAIR: "Wheelchair", BEDRIDDEN: "Bed-ridden" };
export type PersonCategory = "SERVICE" | "VETERAN" | "CIVIL";
export const PERSON_CATEGORY_LABEL: Record<PersonCategory, string> = { SERVICE: "Serving", VETERAN: "Veteran", CIVIL: "Civilian" };
export type Relation = "SELF" | "SPOUSE" | "SON" | "DAUGHTER" | "FATHER" | "MOTHER" | "OTHER";
export const RELATION_LABEL: Record<Relation, string> = {
  SELF: "Self", SPOUSE: "Spouse", SON: "Son", DAUGHTER: "Daughter", FATHER: "Father", MOTHER: "Mother", OTHER: "Other",
};

export interface Person {
  id: string;
  /** Account (users/{uid}) that manages this profile. */
  accountId: string;
  name: string;
  sex: Sex;
  age: number;
  mobility: Mobility;
  category: PersonCategory;
  /** Serving / retired person the patient is entitled through. */
  servingName: string;
  servingRank: string;
  relation: Relation;
  mobile: string;
  hospitalId: string;
  createdAt: number;
  serviceNumber: string;
  unit: string;
  /** Added by staff for a patient without the app (round 5); accountId is then "". */
  addedByStaff?: boolean;
  /** Where the patient is staying now, and roughly how long it takes to reach the hospital (round 6). */
  residence?: string;
  travelTime?: string;
  /**
   * Linking (round 16): a reception record that staff joined to a profile the patient made in the app. Its scans,
   * forms and reports were moved to that profile (each record keeps linkedFromPersonId, so it can be undone), and
   * this record is hidden from lists. "" = not merged.
   */
  mergedInto?: string;
  /** The app account (users/{uid}) this reception record was linked to, who did it and when. */
  linkedAccountId?: string;
  linkedAt?: number;
  linkedByName?: string;
  /**
   * The patient closed their app account (round 24): when, and the login's email (lower case). The profile and its
   * records stay. Staff may then reactivate it (they email the patient the app links themselves); a later login with
   * the same email may bring the records back (restoredAt).
   */
  accountClosedAt?: number;
  accountEmail?: string;
  accountReactivatedAt?: number;
  accountReactivatedByName?: string;
  restoredAt?: number;
}

/** "Barrackpore (2 hours)" for the Location columns; either part alone when only one is filled, "" when neither is. */
export function locationText(p: Pick<Person, "residence" | "travelTime"> | undefined): string {
  const place = (p?.residence ?? "").trim();
  const time = (p?.travelTime ?? "").trim();
  if (place && time) return `${place} (${time})`;
  if (time) return `(${time})`;
  return place;
}

// ---------- Teleconsultation ----------

export interface Consult {
  id: string;
  patientId: string;
  personId: string;
  patientName: string;
  patientSummary: string;
  doctorId: string;
  doctorUid: string;
  doctorName: string;
  preferredDate: number;
  question: string;
  status: "OPEN" | "CLOSED";
  createdAt: number;
  closedAt: number;
  closedBy: string;
  movedToDoctorName: string;
  lastMessageAt: number;
  lastMessageBy: string;
  lastMessagePreview: string;
}

export interface Medicine { name: string; dose: string; frequency: string; duration: string }
export interface Advice { investigations: string; medicines: Medicine[]; advice: string; followUp: string }
export type MessageKind = "TEXT" | "VOICE" | "FILE" | "ADVICE";

export interface ConsultMessage {
  id: string;
  fromUid: string;
  fromName: string;
  fromDoctor: boolean;
  kind: MessageKind;
  text: string;
  fileUrl: string;
  fileName: string;
  mime: string;
  durationSec: number;
  advice: Advice | null;
  createdAt: number;
}

export const INVESTIGATION_CHIPS = ["CBC", "KFT", "LFT", "PSA", "S. Calcium", "TSH", "Thyroglobulin", "CgA", "CT/MRI"];

// ---------- Therapy cycles (Lu-177 PSMA / DOTATATE, I-131) ----------

export type CycleStatus = "PLANNED" | "DONE" | "POSTPONED" | "CANCELLED";
export const CYCLE_STATUS_LABEL: Record<CycleStatus, string> = { PLANNED: "Planned", DONE: "Done", POSTPONED: "Postponed", CANCELLED: "Cancelled" };
export interface Cycle { number: number; date: number; status: CycleStatus; appointmentId: string; note: string }
export const THERAPY_TYPES: ServiceType[] = ["LU177_PSMA", "LU177_DOTATATE", "I131_THERAPY"];

export interface TherapyPlan {
  id: string;
  patientId: string;
  personId: string;
  patientName: string;
  type: ServiceType;
  totalCycles: number;
  cycles: Cycle[];
  investigationsNeeded: string;
  notes: string;
  active: boolean;
  updatedAt: number;
  updatedBy: string;
}

// ---------- Scan days (planning calendar) ----------

/** scanDays/{ServiceType}. No document means the default days. */
export interface ScanDay {
  type: ServiceType;
  /** 1 = Monday … 7 = Sunday. */
  weekdays: number[];
  /** Extra days opened for load, local midnight ms. */
  extraDates: number[];
  closedDates: number[];
  /** Patients per day, 0 = no limit. */
  capacity: number;
}

export function scanDayFor(type: ServiceType, docs: ScanDay[]): ScanDay {
  return docs.find((d) => d.type === type) ?? {
    type, weekdays: SERVICE_TYPES[type].category === "PET" ? [1, 3, 5] : [1, 2, 3, 4, 5, 6], extraDates: [], closedDates: [], capacity: 0,
  };
}
export const isoWeekday = (ms: number) => ((new Date(ms).getDay() + 6) % 7) + 1;
export type DayKind = "regular" | "extra" | "closed" | "off";
export function dayKind(sd: ScanDay, dayStart: number): DayKind {
  if (sd.closedDates.some((d) => Dates.sameDay(d, dayStart))) return "closed";
  if (sd.extraDates.some((d) => Dates.sameDay(d, dayStart))) return "extra";
  return sd.weekdays.includes(isoWeekday(dayStart)) ? "regular" : "off";
}

// ---------- Follow-up of scanned patients (staff only) ----------

/** followUpRequests/{id}: a question the patient sees and answers in the app (round 4). */
export interface FollowUpRequest {
  id: string;
  patientId: string;
  personId: string;
  patientName: string;
  appointmentId: string;
  reportId: string;
  type: ServiceType;
  message: string;
  createdBy: string;
  createdAt: number;
  status: "OPEN" | "ANSWERED" | "CLOSED";
  lastReplyAt: number;
  lastReplyBy: string;
}

/** followUpRequests/{id}/replies/{id} */
export interface FollowUpReply {
  id: string;
  fromUid: string;
  fromName: string;
  fromStaff: boolean;
  text: string;
  fileUrl: string;
  fileName: string;
  mime: string;
  createdAt: number;
}

export interface FollowUp {
  id: string;
  appointmentId: string;
  patientId: string;
  personId: string;
  patientName: string;
  type: ServiceType;
  histopathStatus: string;
  investigations: string;
  presentCondition: string;
  notes: string;
  /** Next follow-up date, 0 = none. */
  nextDate: number;
  status: "OPEN" | "CLOSED";
  updatedAt: number;
  updatedBy: string;
  /** "REPORTER" when a reporting app created it (round 4 §5); kept on save. */
  source?: string;
  reason?: string;
}

/** PET and gamma scans are requested without a date; staff plan the date later. */
export const isScan = (t: ServiceType) => {
  const c = SERVICE_TYPES[t]?.category;
  return c === "PET" || c === "GAMMA";
};
/** dateTime 0 always means "not planned yet". */
export const isUnplanned = (a: Appointment) => a.status === "REQUESTED" && a.dateTime === 0;

/**
 * NEW: freed, shown to staff only; no patient has been told yet. OPEN: a staff member pressed Notify, so
 * waiting patients were told and can ask for it. Patients never see NEW slots (rules and queries ask for OPEN).
 */
export type SlotStatus = "NEW" | "OPEN" | "CLAIMED" | "FILLED" | "WITHDRAWN";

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
  /** Who pressed Notify (uid and name) and when; 0 / "" while the slot is NEW. */
  notifiedBy: string;
  notifiedByName: string;
  notifiedAt: number;
  /** How many patients were told. */
  notifiedCount: number;
}

/**
 * The waiting requests whose patients would be told about a freed slot: same scan, not planned yet, with the
 * app (a login), one per patient, never the patient whose time it was.
 */
export function slotRecipients(slot: Pick<OpenSlot, "type" | "sourceAppointmentId">, appointments: Appointment[]): Appointment[] {
  const source = appointments.find((a) => a.id === slot.sourceAppointmentId);
  const seen = new Set<string>(source?.patientId ? [source.patientId] : []);
  const out: Appointment[] = [];
  for (const a of appointments) {
    if (a.type !== slot.type || !isUnplanned(a) || !a.patientId || a.id === slot.sourceAppointmentId || seen.has(a.patientId)) continue;
    seen.add(a.patientId);
    out.push(a);
  }
  return out;
}

export type RequestKind = "RESCHEDULE" | "UNABLE_TO_COME" | "CANCEL" | "CHANGE_DOCTOR";
export const REQUEST_KIND_LABEL: Record<RequestKind, string> = {
  RESCHEDULE: "Reschedule",
  UNABLE_TO_COME: "Unable to come",
  CANCEL: "Cancel",
  CHANGE_DOCTOR: "Change doctor",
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
  /** For CHANGE_DOCTOR. */
  newDoctorId: string;
  newDoctorName: string;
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
  patientName: string;
  personId: string;
  type: ServiceType | "";
  /** When the ink-signed hard copy was handed over, 0 = not yet. */
  collectedAt: number;
  /** "Self" or the name of whoever collected it. */
  collectedBy: string;
  collectedByMobile: string;
  /** First time the patient opened the PDF in the app, 0 = never (round 10). */
  openedAt: number;
  /** When staff archived the PDF out of the app (fileUrl is then ""), 0 = not archived. */
  archivedAt: number;
  /** The archive .zip file it went into, so staff can find it on the department computer. */
  archivedIn: string;
  /** When the patient asked to have an archived report back, 0 = not asked. */
  reRequestedAt: number;
}

export type DocKind = "THERAPY_DOCUMENT" | "FOLLOW_UP_REPORT" | "PREVIOUS_SCAN" | "PRESCRIPTION" | "CONDITION_UPDATE" | "OTHER";
export const DOC_KIND_LABEL: Record<DocKind, string> = {
  THERAPY_DOCUMENT: "Therapy document",
  FOLLOW_UP_REPORT: "Follow-up report",
  PREVIOUS_SCAN: "Previous scan / report",
  PRESCRIPTION: "Referral / prescription",
  CONDITION_UPDATE: "How I'm feeling",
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
  /** Staff login (users/{uid}) of this doctor, "" if not linked. Needed for teleconsults. */
  uid: string;
  /** Taking teleconsultations now. Separate from availableToday, so a doctor on leave can still reply. */
  teleAvailable: boolean;
  /** Days a patient can pick for a teleconsultation, 1 = Monday … 7 = Sunday. */
  teleDays: number[];
  /** Shown to patients when teleAvailable is off. */
  teleNote: string;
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
  /** "2027-01-31" (an <input type="date"> value) as people write it here: "31/01/2027". "" stays "". */
  isoToDmy(v: string) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
    return m ? `${m[3]}/${m[2]}/${m[1]}` : "";
  },
  /** "31/01/2027" (also 31-1-2027 or 31.01.2027) to "2027-01-31", or "" if it isn't a real day. Always day first. */
  dmyToIso(v: string) {
    const m = /^\s*(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})\s*$/.exec(v);
    if (!m) return "";
    const [d, mo, y] = [Number(m[1]), Number(m[2]), Number(m[3])];
    const dt = new Date(y, mo - 1, d);
    if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return "";
    const p = (n: number) => String(n).padStart(2, "0");
    return `${y}-${p(mo)}-${p(d)}`;
  },
  /** What a date box shows while typing: digits get their slashes as they come ("3101" → "31/01"). */
  typedDmy(raw: string) {
    if (/[^\d/.\- ]/.test(raw)) return raw.slice(0, 10);
    if (/[/.\- ]/.test(raw)) return raw.replace(/[.\- ]/g, "/").slice(0, 10);
    const d = raw.slice(0, 8);
    return d.length > 4 ? `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}` : d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d;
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
  /** Staff linked a patient added at reception to the app account (round 16). Gentle, and says what to do if it's wrong. */
  recordsLinked(name: string, scans: number, reports: number): [string, string] {
    const parts = [scans ? `${scans} visit${scans === 1 ? "" : "s"}` : "", reports ? `${reports} report${reports === 1 ? "" : "s"}` : ""].filter(Boolean);
    const what = parts.length ? ` (${parts.join(" and ")})` : "";
    return [
      "Your earlier records are now in the app",
      `Welcome to NMConnect. We've added ${name.trim() || "your"}${name.trim() ? "'s" : ""} records from the department${what} to your app, so you'll find them under Visits and Reports. If anything there isn't yours, please tell us at reception and we'll put it right.`,
    ];
  },
  /** A link made by mistake was undone. */
  recordsUnlinked(name: string): [string, string] {
    return [
      "We've corrected your records",
      `Some records for ${name.trim() || "a patient"} were added to your app by mistake, and we've taken them off. We're sorry for the mix-up. If you have any questions, please ask us at reception.`,
    ];
  },
  /** An archived report put back in the app because the patient asked. */
  reportRestored(r: { title: string; patientName: string }): [string, string] {
    const whose = r.patientName.trim() ? `${r.patientName}'s ` : "Your ";
    return ["Your report is back", `${whose}${r.title} report is back in the app, as you asked. You can open it any time from Reports.`];
  },
  /** Ward (and ICU) patients are also asked to tell the ward's nursing officer. Fixed text: the Android app translates it. */
  wardNote(source: Source): [string, string] | null {
    return source === "WARD" || source === "ICU"
      ? ["Please tell your ward's nursing officer", "Your date with us is now confirmed. Please also tell the nursing officer of your ward about this date, so they can get you ready and send you to us on time."]
      : null;
  },
  scheduledTitle(type: ServiceType) {
    return SERVICE_TYPES[type].category === "THERAPY" ? "Your therapy date is set" : "We've booked a time for you";
  },
  scheduledBody(type: ServiceType, dateTime: number) {
    return `${serviceLabel(type)} on ${Dates.dateTime(dateTime)}. We've added a few simple steps to help you prepare. We'll be ready for you.`;
  },
  statusMessage(a: Appointment, status: AppointmentStatus): [string, string] | null {
    const label = serviceLabel(a.type);
    const planned = a.dateTime > 0;
    const whose = a.patientName.trim() ? `${a.patientName}'s ` : "Your ";
    switch (status) {
      case "CONFIRMED":
        return planned ? ["You're all set", `Your ${label} on ${Dates.dateTime(a.dateTime)} is confirmed. If anything changes, just let us know in the app.`] : null;
      case "CHECKED_IN":
        return ["Welcome, you're checked in", `Your token number is ${a.queueNumber}. Please relax, we'll call you shortly.`];
      case "COMPLETED":
        return ["Your scan is done", `Thank you for coming in. ${whose}${label} was completed successfully. Your report will be uploaded here as soon as it's ready.`];
      case "REPORT_READY": {
        const images = SERVICE_TYPES[a.type]?.category === "GAMMA" ? ", with images," : "";
        return ["Your report is ready", `${whose}${label} report is ready to view in the app. Please collect the ink-signed hard copy of the report${images} from the department.`];
      }
      case "CANCELLED":
        return ["We're sorry, your appointment was cancelled", `Your ${label}${planned ? " on " + Dates.date(a.dateTime) : " request"} couldn't go ahead. Your care still matters to us. Whenever you're ready, tap Find a new time and we'll make room for you.`];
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
  followUpRequest(type: ServiceType): [string, string] {
    return ["A quick follow-up from us", `How are you doing after your ${serviceLabel(type)}? Please send us your histopathology report or any new test results in Send documents, and tell us how you're feeling.`];
  },
  /** Default question for a new follow-up request. */
  followUpQuestion(): string {
    return "Please send your histopathology report and tell us how you are.";
  },
  followUpRequestCreated(message: string): [string, string] {
    return ["A quick follow-up from us", `${message.trim()} You can reply or send documents in the app under Follow-up.`];
  },
  doctorReplied(doctorName: string): [string, string] {
    return [`${doctorName} replied`, "You have a new message in your teleconsultation. Tap Teleconsult to read it."];
  },
  doctorAdvice(doctorName: string): [string, string] {
    return [`${doctorName} sent you advice`, "Your doctor has written investigations, medicines or advice for you. Please open your teleconsultation to read it."];
  },
  consultClosed(doctorName: string): [string, string] {
    return ["Your teleconsultation is complete", `${doctorName} has closed this teleconsultation. If you need advice again, you can book a new one anytime. Take care.`];
  },
  therapyPlanned(p: TherapyPlan, c: Cycle): [string, string] {
    const inv = p.investigationsNeeded.trim() ? ` (${p.investigationsNeeded.trim()})` : "";
    return ["Your therapy date is set", `${serviceLabel(p.type)}, cycle ${c.number} of ${p.totalCycles}, on ${Dates.dateTime(c.date)}. Before it, please send your recent investigations${inv} in Send documents, and tell us how you're feeling in My therapy.`];
  },
  appointmentMoved(a: Appointment, dateTime: number, reason: string): [string, string] {
    const why = reason.trim() ? ` Reason: ${reason.trim().replace(/[.\s]+$/, "")}.` : "";
    return ["Your appointment date has changed", `Your ${serviceLabel(a.type)} is now on ${Dates.dateTime(dateTime)} (it was ${Dates.date(a.dateTime)}).${why} We're sorry for any inconvenience. If the new date is difficult, just let us know in the app.`];
  },
  /** Same text as Messages.slotOpenedBody in DemoRepository.kt. */
  slotOpened(freed: { type: ServiceType; dateTime: number }): [string, string] {
    return ["A time has opened up for you", `A ${serviceLabel(freed.type)} time on ${Dates.dateTime(freed.dateTime)} is now free. If you'd like it, open the app and tap “Yes, I'd like this time”. If not, there's nothing to do; we'll plan your date as usual.`];
  },
  /** Same text as Messages.timeChangedBody in DemoRepository.kt. */
  timeChanged(a: Appointment, dateTime: number): [string, string] {
    return ["Your reporting time has changed", `Please come at ${Dates.time(dateTime)} on ${Dates.date(dateTime)} for your ${serviceLabel(a.type)} (the date is the same). We're sorry for the change.`];
  },
  /** Same text as Messages.unplannedBody in DemoRepository.kt. */
  appointmentUnplanned(a: Appointment, reason: string): [string, string] {
    const why = reason.trim() ? ` Reason: ${reason.trim().replace(/[.\s]+$/, "")}.` : "";
    return ["Your scan date will be planned again", `We've had to take your ${serviceLabel(a.type)} off ${Dates.date(a.dateTime)}.${why} You are still on our list, and we'll send you the new date as soon as it is planned. We're sorry for the change.`];
  },
  therapyMoved(p: TherapyPlan, c: Cycle, oldDate: number): [string, string] {
    return ["Your therapy date has changed", `${serviceLabel(p.type)}, cycle ${c.number}, is now on ${Dates.dateTime(c.date)} (it was ${Dates.date(oldDate)}). We're sorry for any inconvenience. Please let us know if the new date is difficult for you.`];
  },
  therapyPostponed(p: TherapyPlan, c: Cycle): [string, string] {
    return [`About your therapy cycle ${c.number}`, `Cycle ${c.number} of your ${serviceLabel(p.type)} has been postponed. We'll let you know the new date soon. Your care continues, and you can reach us anytime.`];
  },
  therapyCancelled(p: TherapyPlan, c: Cycle): [string, string] {
    return [`About your therapy cycle ${c.number}`, `Cycle ${c.number} of your ${serviceLabel(p.type)} won't go ahead as planned. Your doctor will talk with you about the next steps.`];
  },
  therapyAskUpdate(p: TherapyPlan): [string, string] {
    const inv = p.investigationsNeeded.trim() ? ` (${p.investigationsNeeded.trim()})` : "";
    return ["Before your next therapy cycle", `Please send your recent investigations${inv} in Send documents, and tell us how you're feeling in My therapy.`];
  },
  holiday(date: number, name: string): [string, string] {
    return ["A small heads-up", `We're closed on ${Dates.date(date)} (${name}).`];
  },
  openAfterAll(date: number, name: string): [string, string] {
    return ["We're open after all", `We're open on ${Dates.date(date)} after all (${name} is no longer a holiday).`];
  },
};

// ---------- Holiday messages (same rule as the Android app) ----------
type Note = { userId: string; title: string; body: string };
const isHolidayMessage = (n: Note) => !n.userId && n.title === "A small heads-up" && n.body.startsWith("We're closed on ");

const isOpenAgainMessage = (n: Note) => !n.userId && n.title === "We're open after all" && n.body.startsWith("We're open on ");

/** True if the date written in the message is this day. Day, month and year; "Sep" and "Sept" both match. */
function namesDay(n: Note, date: number) {
  const m = / (\d{1,2}) (\S+) (\d{4})/.exec(n.body);
  if (!m) return false;
  const d = new Date(date);
  const month = d.toLocaleDateString("en-US", { month: "short" }).slice(0, 3);
  return Number(m[1]) === d.getDate() && Number(m[3]) === d.getFullYear() && (m[2].startsWith(month) || /[^\x00-\x7f]/.test(m[2]));
}

export const announces = (n: Note, h: { date: number; name: string }) =>
  isHolidayMessage(n) && n.body.endsWith(` (${h.name}).`) && namesDay(n, h.date);
export const reopens = (n: Note, h: { date: number }) => isOpenAgainMessage(n) && namesDay(n, h.date);

/** Tell patients only for today or later, not for a Sunday, and only if no other holiday keeps that day closed. */
export const shouldSayOpen = (gone: { date: number }, left: { date: number }[], today = Dates.today()) =>
  gone.date >= today && new Date(gone.date).getDay() !== 0 && !left.some((h) => Dates.sameDay(h.date, gone.date));

/** Hides messages that are no longer true: "closed" for a removed holiday, "open" for a day that is closed again. */
export const withoutRemovedHolidays = <T extends Note>(list: T[], holidays: { date: number; name: string }[]) =>
  list.filter((n) =>
    isHolidayMessage(n) ? holidays.some((h) => announces(n, h)) : isOpenAgainMessage(n) ? !holidays.some((h) => reopens(n, h)) : true);
