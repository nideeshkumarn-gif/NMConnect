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
    BONE_SCAN: { label: "Whole-body bone scan", category: "GAMMA" },
    THYROID_SCAN: { label: "Thyroid scan", category: "GAMMA" },
    RENAL_DTPA: { label: "Renal scan (DTPA)", category: "GAMMA" },
    RENAL_DMSA: { label: "Renal scan (DMSA)", category: "GAMMA" },
    MYOCARDIAL_PERFUSION: { label: "Myocardial perfusion scan", category: "GAMMA" },
    HIDA: { label: "Hepatobiliary (HIDA) scan", category: "GAMMA" },
    PARATHYROID: { label: "Parathyroid scan", category: "GAMMA" },
    // Round 4: the gamma reporting app's study list.
    THREE_PHASE_BONE: { label: "Three-phase bone scan", category: "GAMMA" },
    RAIU: { label: "Radioiodine uptake (RAIU)", category: "GAMMA" },
    I131_WBS: { label: "I-131 whole body scan", category: "GAMMA" },
    PARATHYROID_DUAL: { label: "Parathyroid scan (dual isotope)", category: "GAMMA" },
    RENAL_DTPA_ACEI: { label: "Renal DTPA with ACE inhibitor", category: "GAMMA" },
    RENAL_DTPA_DONOR: { label: "Renal DTPA (renal donor)", category: "GAMMA" },
    RENAL_EC: { label: "Renal EC (dynamic)", category: "GAMMA" },
    DRCG: { label: "Direct radionuclide cystography (DRCG)", category: "GAMMA" },
    MPI_PHARMA: { label: "Myocardial perfusion (pharmacological stress)", category: "GAMMA" },
    MPI_REST: { label: "Myocardial perfusion (rest / viability)", category: "GAMMA" },
    MUGA: { label: "MUGA (gated blood pool)", category: "GAMMA" },
    LUNG_VQ: { label: "Lung V/Q scan", category: "GAMMA" },
    LUNG_PERFUSION: { label: "Lung perfusion scan", category: "GAMMA" },
    MAA_SHUNT: { label: "MAA scan (right-to-left shunt)", category: "GAMMA" },
    LIVER_SCAN: { label: "Liver scan (HIDA, sulphur colloid, RBC)", category: "GAMMA" },
    GASTRIC_EMPTYING: { label: "Gastric emptying (solid)", category: "GAMMA" },
    GASTRIC_EMPTYING_LIQUID: { label: "Gastric emptying (liquid)", category: "GAMMA" },
    GE_REFLUX: { label: "GE reflux study", category: "GAMMA" },
    GI_BLEED: { label: "GI bleed scan", category: "GAMMA" },
    MECKELS: { label: "Meckel's scan", category: "GAMMA" },
    HSA_PROTEIN_LOSS: { label: "Tc-99m HSA scan (protein loss)", category: "GAMMA" },
    SALIVARY: { label: "Salivary scintigraphy", category: "GAMMA" },
    LYMPHO_LIMBS: { label: "Lymphoscintigraphy (limbs)", category: "GAMMA" },
    SENTINEL_NODE: { label: "Lymphoscintigraphy / sentinel node", category: "GAMMA" },
    MIBG: { label: "MIBG scan", category: "GAMMA" },
    BRAIN_SPECT: { label: "Brain perfusion SPECT", category: "GAMMA" },
    DACRYO: { label: "Dacryoscintigraphy", category: "GAMMA" },
    HSSG: { label: "Hysterosalpingoscintigraphy (HSSG)", category: "GAMMA" },
    TESTICULAR: { label: "Testicular scintigraphy", category: "GAMMA" },
    PLEURO_PERITONEAL: { label: "Pleuro-peritoneal scan", category: "GAMMA" },
    OTHER_GAMMA: { label: "Other gamma scan", category: "GAMMA" },
    OPD_CONSULT: { label: "OPD consultation", category: "OPD" },
    I131_THERAPY: { label: "I-131 therapy (thyroid)", category: "THERAPY" },
    LU177_PSMA: { label: "Lu-177 PSMA therapy", category: "THERAPY" },
    LU177_DOTATATE: { label: "Lu-177 DOTATATE therapy", category: "THERAPY" },
};
export const serviceLabel = (t) => SERVICE_TYPES[t]?.label ?? t;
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
