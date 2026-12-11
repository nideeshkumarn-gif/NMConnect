// Mirrors app/src/main/java/com/nmconnect/data/Models.kt and the Rules / Messages objects in
// DemoRepository.kt. Field names and enum values must stay identical to the Android app,
// because both read and write the same Firestore collections.
export const CATEGORY_LABEL = {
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
    BONE_SCAN: { label: "Bone scan (whole body)", category: "GAMMA", group: "Bone", keywords: "whole body bone scan skeletal metastases WBBS MDP" },
    THREE_PHASE_BONE: { label: "Three-phase bone scan", category: "GAMMA", group: "Bone", keywords: "triple phase bone" },
    THYROID_SCAN: { label: "Thyroid scan", category: "GAMMA", group: "Thyroid and parathyroid", keywords: "pertechnetate" },
    RAIU: { label: "Radioiodine uptake (RAIU)", category: "GAMMA", group: "Thyroid and parathyroid", keywords: "iodine uptake" },
    I131_WBS: { label: "I-131 whole body scan", category: "GAMMA", group: "Thyroid and parathyroid", keywords: "radioiodine WBS" },
    PARATHYROID: { label: "Parathyroid scan", category: "GAMMA", group: "Thyroid and parathyroid", keywords: "MIBI sestamibi" },
    PARATHYROID_DUAL: { label: "Parathyroid scan (dual isotope)", category: "GAMMA", group: "Thyroid and parathyroid", keywords: "MIBI subtraction" },
    RENAL_DTPA: { label: "Renal DTPA (dynamic, GFR)", category: "GAMMA", group: "Kidneys and bladder", keywords: "kidney renogram" },
    RENAL_DTPA_ACEI: { label: "Renal DTPA with ACE inhibitor (enalapril)", category: "GAMMA", group: "Kidneys and bladder", keywords: "kidney captopril renovascular" },
    RENAL_DTPA_DONOR: { label: "Renal DTPA (prospective renal donor)", category: "GAMMA", group: "Kidneys and bladder", keywords: "kidney donor GFR" },
    RENAL_EC: { label: "Renal EC (dynamic)", category: "GAMMA", group: "Kidneys and bladder", keywords: "kidney EC renogram" },
    RENAL_DMSA: { label: "Renal DMSA (cortical)", category: "GAMMA", group: "Kidneys and bladder", keywords: "kidney scarring" },
    DRCG: { label: "Direct radionuclide cystography (DRCG)", category: "GAMMA", group: "Kidneys and bladder", keywords: "bladder reflux VUR" },
    MYOCARDIAL_PERFUSION: { label: "Myocardial perfusion (physiological / exercise stress)", category: "GAMMA", group: "Heart", keywords: "MPI stress rest treadmill TMT cardiac" },
    MPI_PHARMA: { label: "Myocardial perfusion (pharmacological stress)", category: "GAMMA", group: "Heart", keywords: "MPI dipyridamole adenosine dobutamine cardiac" },
    MPI_REST: { label: "Myocardial perfusion (rest only / viability)", category: "GAMMA", group: "Heart", keywords: "MPI viability cardiac" },
    MUGA: { label: "MUGA (gated blood pool)", category: "GAMMA", group: "Heart", keywords: "ejection fraction LVEF cardiac" },
    LUNG_VQ: { label: "Lung V/Q scan", category: "GAMMA", group: "Lungs", keywords: "ventilation perfusion embolism" },
    LUNG_PERFUSION: { label: "Lung perfusion scan", category: "GAMMA", group: "Lungs", keywords: "MAA" },
    MAA_SHUNT: { label: "MAA scan (right-to-left shunt)", category: "GAMMA", group: "Lungs", keywords: "shunt" },
    HIDA: { label: "Hepatobiliary (HIDA) scan", category: "GAMMA", group: "Liver, gut and salivary glands", keywords: "mebrofenin gall bladder biliary" },
    LIVER_SCAN: { label: "Liver scan (HIDA, sulphur colloid, RBC)", category: "GAMMA", group: "Liver, gut and salivary glands", keywords: "hepatic" },
    GASTRIC_EMPTYING: { label: "Gastric emptying (solid)", category: "GAMMA", group: "Liver, gut and salivary glands", keywords: "stomach" },
    GASTRIC_EMPTYING_LIQUID: { label: "Gastric emptying (liquid)", category: "GAMMA", group: "Liver, gut and salivary glands", keywords: "stomach" },
    GE_REFLUX: { label: "GE reflux study", category: "GAMMA", group: "Liver, gut and salivary glands", keywords: "gastro-oesophageal GERD milk scan" },
    GI_BLEED: { label: "GI bleed scan", category: "GAMMA", group: "Liver, gut and salivary glands", keywords: "RBC bleeding" },
    MECKELS: { label: "Meckel's scan", category: "GAMMA", group: "Liver, gut and salivary glands", keywords: "meckels diverticulum" },
    HSA_PROTEIN_LOSS: { label: "Tc-99m HSA scan (protein loss)", category: "GAMMA", group: "Liver, gut and salivary glands", keywords: "protein losing enteropathy" },
    SALIVARY: { label: "Salivary scintigraphy", category: "GAMMA", group: "Liver, gut and salivary glands", keywords: "salivary gland" },
    LYMPHO_LIMBS: { label: "Lymphoscintigraphy (limbs)", category: "GAMMA", group: "Lymphatic system", keywords: "lymphoedema" },
    SENTINEL_NODE: { label: "Lymphoscintigraphy / sentinel node", category: "GAMMA", group: "Lymphatic system", keywords: "SLN" },
    MIBG: { label: "MIBG scan", category: "GAMMA", group: "Brain and tumour (MIBG)", keywords: "neuroblastoma pheochromocytoma adrenal" },
    BRAIN_SPECT: { label: "Brain perfusion SPECT", category: "GAMMA", group: "Brain and tumour (MIBG)", keywords: "ECD HMPAO" },
    DACRYO: { label: "Dacryoscintigraphy", category: "GAMMA", group: "Other studies", keywords: "lacrimal tear duct" },
    HSSG: { label: "Hysterosalpingoscintigraphy (HSSG)", category: "GAMMA", group: "Other studies", keywords: "fallopian tubes" },
    TESTICULAR: { label: "Testicular scintigraphy", category: "GAMMA", group: "Other studies", keywords: "torsion" },
    PLEURO_PERITONEAL: { label: "Pleuro-peritoneal scan", category: "GAMMA", group: "Other studies", keywords: "hydrothorax" },
    OTHER_GAMMA: { label: "Other gamma scan", category: "GAMMA", group: "Other studies", keywords: "" },
    OPD_CONSULT: { label: "OPD consultation", category: "OPD" },
    I131_THERAPY: { label: "I-131 therapy (thyroid)", category: "THERAPY" },
    LU177_PSMA: { label: "Lu-177 PSMA therapy", category: "THERAPY" },
    LU177_DOTATATE: { label: "Lu-177 DOTATATE therapy", category: "THERAPY" },
};
export const serviceLabel = (t) => SERVICE_TYPES[t]?.label ?? t;
/** Body-system group of a gamma scan ("Heart", "Bone"...), or "" for other services. */
export const serviceGroup = (t) => SERVICE_TYPES[t]?.group ?? "";
/** Lower-case search words; hyphens and brackets count as spaces, so "whole body" finds "Whole-body". */
export const searchWords = (s) => s.toLowerCase().split(/[^\p{L}\p{N}']+/u).filter(Boolean);
/** True when every word of [query] appears in the scan's label, group or keywords. */
export const serviceMatches = (t, query) => {
    const hay = searchWords(`${serviceLabel(t)} ${serviceGroup(t)} ${SERVICE_TYPES[t]?.keywords ?? ""}`).join(" ");
    return searchWords(query).every((w) => hay.includes(w));
};
export const STATUS_LABEL = {
    REQUESTED: "Requested",
    CONFIRMED: "Confirmed",
    CHECKED_IN: "Checked in",
    COMPLETED: "Completed",
    REPORT_READY: "Report ready",
    CANCELLED: "Cancelled",
    NO_SHOW: "Did not attend",
};
export const PET_CATEGORY_LABEL = {
    FRESH: "Fresh case", INTERIM: "Interim response", FOLLOW_UP: "Follow-up", RECURRENCE: "Recurrence",
};
export const SCAN_DETAIL_FIELDS = ["diagnosis", "indication", "referrerRank", "referrerName", "referrerSpeciality", "previousScanId", "petCategory"];
export const NO_SCAN_DETAILS = { diagnosis: "", indication: "", referrerName: "", referrerRank: "", referrerSpeciality: "", previousScanId: "", petCategory: "" };
export const SOURCE_LABEL = { OPD: "OPD", WARD: "Ward", ICU: "ICU" };
const SOURCE_RANK = { ICU: 0, WARD: 1, OPD: 2 };
/** ICU, then ward, then OPD; then those with a priority reason; then oldest first. */
export function byPriority(a, b) {
    return SOURCE_RANK[a.source] - SOURCE_RANK[b.source]
        || Number(!a.priorityReason.trim()) - Number(!b.priorityReason.trim())
        || a.createdAt - b.createdAt;
}
export const isUrgent = (a) => a.source !== "OPD" || !!a.priorityReason;
export const SEX_LABEL = { MALE: "Male", FEMALE: "Female", OTHER: "Other" };
export const MOBILITY_LABEL = { WALKING: "Walking", WHEELCHAIR: "Wheelchair", BEDRIDDEN: "Bed-ridden" };
export const PERSON_CATEGORY_LABEL = { SERVICE: "Service", VETERAN: "Veteran", CIVIL: "Civil" };
export const RELATION_LABEL = {
    SELF: "Self", SPOUSE: "Spouse", SON: "Son", DAUGHTER: "Daughter", FATHER: "Father", MOTHER: "Mother", OTHER: "Other",
};
export const INVESTIGATION_CHIPS = ["CBC", "KFT", "LFT", "PSA", "S. Calcium", "TSH", "Thyroglobulin", "CgA", "CT/MRI"];
export const CYCLE_STATUS_LABEL = { PLANNED: "Planned", DONE: "Done", POSTPONED: "Postponed", CANCELLED: "Cancelled" };
export const THERAPY_TYPES = ["LU177_PSMA", "LU177_DOTATATE", "I131_THERAPY"];
export function scanDayFor(type, docs) {
    return docs.find((d) => d.type === type) ?? {
        type, weekdays: SERVICE_TYPES[type].category === "PET" ? [1, 3, 5] : [1, 2, 3, 4, 5, 6], extraDates: [], closedDates: [], capacity: 0,
    };
}
export const isoWeekday = (ms) => ((new Date(ms).getDay() + 6) % 7) + 1;
export function dayKind(sd, dayStart) {
    if (sd.closedDates.some((d) => Dates.sameDay(d, dayStart)))
        return "closed";
    if (sd.extraDates.some((d) => Dates.sameDay(d, dayStart)))
        return "extra";
    return sd.weekdays.includes(isoWeekday(dayStart)) ? "regular" : "off";
}
/** PET and gamma scans are requested without a date; staff plan the date later. */
export const isScan = (t) => {
    const c = SERVICE_TYPES[t]?.category;
    return c === "PET" || c === "GAMMA";
};
/** dateTime 0 always means "not planned yet". */
export const isUnplanned = (a) => a.status === "REQUESTED" && a.dateTime === 0;
export const REQUEST_KIND_LABEL = {
    RESCHEDULE: "Reschedule",
    UNABLE_TO_COME: "Unable to come",
    CANCEL: "Cancel",
    CHANGE_DOCTOR: "Change doctor",
};
export const REQUEST_STATUS_LABEL = {
    PENDING: "Pending",
    APPROVED: "Approved",
    DECLINED: "Declined",
};
export const DOC_KIND_LABEL = {
    THERAPY_DOCUMENT: "Therapy document",
    FOLLOW_UP_REPORT: "Follow-up report",
    PREVIOUS_SCAN: "Previous scan / report",
    PRESCRIPTION: "Referral / prescription",
    CONDITION_UPDATE: "How I'm feeling",
    OTHER: "Other",
};
export const MAX_FILE_BYTES = 5 * 1024 * 1024;
export const DAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
// ---------- Dates (browser local time, like the app's device time zone) ----------
export const Dates = {
    startOfDay(ms) {
        const d = new Date(ms);
        d.setHours(0, 0, 0, 0);
        return d.getTime();
    },
    today() {
        return Dates.startOfDay(Date.now());
    },
    addDays(dayStart, n) {
        const d = new Date(dayStart);
        d.setDate(d.getDate() + n);
        return d.getTime();
    },
    sameDay(a, b) {
        return Dates.startOfDay(a) === Dates.startOfDay(b);
    },
    /** "Tue, 8 Dec 2026", same as the app. */
    date(ms) {
        const d = new Date(ms);
        const wd = d.toLocaleDateString("en-GB", { weekday: "short" });
        const rest = d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
        return `${wd}, ${rest}`;
    },
    time(ms) {
        return new Date(ms).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
    },
    dateTime(ms) {
        return `${Dates.date(ms)} · ${Dates.time(ms)}`;
    },
    /** Value for <input type="date">. */
    toInput(ms) {
        const d = new Date(ms);
        const p = (n) => String(n).padStart(2, "0");
        return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
    },
    /** Local midnight from an <input type="date"> value. */
    fromInput(v) {
        const [y, m, d] = v.split("-").map(Number);
        return new Date(y, m - 1, d).getTime();
    },
    at(dayStart, hour, minute) {
        const d = new Date(dayStart);
        d.setHours(hour, minute, 0, 0);
        return d.getTime();
    },
    slots: [
        [8, 30], [9, 30], [10, 30], [11, 30], [12, 30], [14, 0], [15, 0],
    ],
    slotLabel([h, m]) {
        return Dates.time(new Date(2000, 0, 1, h, m).getTime());
    },
};
// ---------- Booking rules shared with the app ----------
export const Rules = {
    /** Returns an error message, or null when the date can be booked. */
    validateDate(dateTime, holidays) {
        if (Dates.startOfDay(dateTime) < Dates.today())
            return "Please choose a future date.";
        if (new Date(dateTime).getDay() === 0)
            return "The department is closed on Sundays.";
        const h = holidays.find((x) => Dates.sameDay(x.date, dateTime));
        if (h)
            return `The department is closed on ${Dates.date(h.date)} (${h.name}).`;
        return null;
    },
    applyApprovedRequest(a, r) {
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
    scheduledTitle(type) {
        return SERVICE_TYPES[type].category === "THERAPY" ? "Your therapy date is set" : "We've booked a time for you";
    },
    scheduledBody(type, dateTime) {
        return `${serviceLabel(type)} on ${Dates.dateTime(dateTime)}. We've added a few simple steps to help you prepare. We'll be ready for you.`;
    },
    statusMessage(a, status) {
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
    requestResolved(r, approve, note) {
        const extra = note.trim() ? ` A note from us: ${note.trim()}` : "";
        const kind = REQUEST_KIND_LABEL[r.kind].toLowerCase();
        return approve
            ? ["Done, we've updated it for you", `Your ${kind} request for ${r.appointmentLabel} has been taken care of.${extra}`]
            : ["About your request", `We couldn't arrange your ${kind} request for ${r.appointmentLabel} this time, and we're sorry.${extra} Please call us and we'll work it out together.`];
    },
    documentReviewed(d) {
        return ["Thank you, we have it", `We've looked at your ${DOC_KIND_LABEL[d.kind].toLowerCase()} (${d.fileName}).`];
    },
    followUpRequest(type) {
        return ["A quick follow-up from us", `How are you doing after your ${serviceLabel(type)}? Please send us your histopathology report or any new test results in Send documents, and tell us how you're feeling.`];
    },
    /** Default question for a new follow-up request. */
    followUpQuestion() {
        return "Please send your histopathology report and tell us how you are.";
    },
    followUpRequestCreated(message) {
        return ["A quick follow-up from us", `${message.trim()} You can reply or send documents in the app under Follow-up.`];
    },
    doctorReplied(doctorName) {
        return [`${doctorName} replied`, "You have a new message in your teleconsultation. Tap Teleconsult to read it."];
    },
    doctorAdvice(doctorName) {
        return [`${doctorName} sent you advice`, "Your doctor has written investigations, medicines or advice for you. Please open your teleconsultation to read it."];
    },
    consultClosed(doctorName) {
        return ["Your teleconsultation is complete", `${doctorName} has closed this teleconsultation. If you need advice again, you can book a new one anytime. Take care.`];
    },
    therapyPlanned(p, c) {
        const inv = p.investigationsNeeded.trim() ? ` (${p.investigationsNeeded.trim()})` : "";
        return ["Your therapy date is set", `${serviceLabel(p.type)}, cycle ${c.number} of ${p.totalCycles}, on ${Dates.dateTime(c.date)}. Before it, please send your recent investigations${inv} in Send documents, and tell us how you're feeling in My therapy.`];
    },
    appointmentMoved(a, dateTime, reason) {
        const why = reason.trim() ? ` Reason: ${reason.trim().replace(/[.\s]+$/, "")}.` : "";
        return ["Your appointment date has changed", `Your ${serviceLabel(a.type)} is now on ${Dates.dateTime(dateTime)} (it was ${Dates.date(a.dateTime)}).${why} We're sorry for any inconvenience. If the new date is difficult, just let us know in the app.`];
    },
    therapyMoved(p, c, oldDate) {
        return ["Your therapy date has changed", `${serviceLabel(p.type)}, cycle ${c.number}, is now on ${Dates.dateTime(c.date)} (it was ${Dates.date(oldDate)}). We're sorry for any inconvenience. Please let us know if the new date is difficult for you.`];
    },
    therapyPostponed(p, c) {
        return [`About your therapy cycle ${c.number}`, `Cycle ${c.number} of your ${serviceLabel(p.type)} has been postponed. We'll let you know the new date soon. Your care continues, and you can reach us anytime.`];
    },
    therapyCancelled(p, c) {
        return [`About your therapy cycle ${c.number}`, `Cycle ${c.number} of your ${serviceLabel(p.type)} won't go ahead as planned. Your doctor will talk with you about the next steps.`];
    },
    therapyAskUpdate(p) {
        const inv = p.investigationsNeeded.trim() ? ` (${p.investigationsNeeded.trim()})` : "";
        return ["Before your next therapy cycle", `Please send your recent investigations${inv} in Send documents, and tell us how you're feeling in My therapy.`];
    },
    holiday(date, name) {
        return ["A small heads-up", `We're closed on ${Dates.date(date)} (${name}).`];
    },
};
