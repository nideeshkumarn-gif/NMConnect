package com.nmconnect.data

enum class Role { PATIENT, STAFF }

data class UserProfile(
    val uid: String = "",
    val name: String = "",
    val email: String = "",
    val phone: String = "",
    val role: Role = Role.PATIENT,
    /** Hospital registration number (MRN / UHID). */
    val hospitalId: String = "",
    /** Staff job title key (StaffRoles), e.g. "DOCTOR". Staff only. */
    val staffRole: String = "",
    /** Admin rights: manage staff. Staff only; set by another Admin or in the Firebase console. */
    val admin: Boolean = false,
    /** Set when an Admin made the account with a starting password: choose your own at first sign-in. */
    val mustChangePassword: Boolean = false,
    /**
     * Which patient app this account last opened: "IPHONE" / "WEB" (the patient web app) or "ANDROID".
     * Written by the patient's own app on each start; "" if not known yet. See ReportCall.
     */
    val appUsed: String = "",
)

enum class ServiceCategory(val label: String) {
    PET("PET scans"),
    GAMMA("Gamma camera scans"),
    THERAPY("Radionuclide therapy"),
    OPD("OPD consultation"),
}

/**
 * Services offered by the department. [prepKey] links to preparation instructions in [PrepGuide].
 * Gamma scans follow the gamma reporter's study order, grouped by body system ([group]); [keywords]
 * are extra search words (e.g. "MPI", "whole body"). The stored value is the enum name, so the
 * order and labels can change without touching saved data or the reporting apps.
 */
enum class ServiceType(
    val label: String,
    val category: ServiceCategory,
    val prepKey: String,
    val group: String = "",
    val keywords: String = "",
    /** Short name for tight lists ("DTPA", "MPI pharma"); see [shortName]. Mirrors web model.ts. */
    val shortLabel: String = "",
) {
    PET_CT_FDG("FDG PET-CT", ServiceCategory.PET, "fdg"),
    PET_CT_PSMA("PSMA PET-CT", ServiceCategory.PET, "psma"),
    PET_CT_DOTA("DOTA PET-CT", ServiceCategory.PET, "dota"),
    BONE_SCAN("Bone scan (whole body)", ServiceCategory.GAMMA, "bone", "Bone", "whole body bone scan skeletal metastases WBBS MDP", shortLabel = "Bone scan"),
    THREE_PHASE_BONE("Three-phase bone scan", ServiceCategory.GAMMA, "bone3", "Bone", "triple phase bone", shortLabel = "3-phase bone"),
    THYROID_SCAN("Thyroid scan", ServiceCategory.GAMMA, "thyroid", "Thyroid and parathyroid", "pertechnetate", shortLabel = "Thyroid"),
    RAIU("Radioiodine uptake (RAIU)", ServiceCategory.GAMMA, "raiu", "Thyroid and parathyroid", "iodine uptake", shortLabel = "RAIU"),
    I131_WBS("I-131 whole body scan", ServiceCategory.GAMMA, "i131wbs", "Thyroid and parathyroid", "radioiodine WBS", shortLabel = "I-131 WBS"),
    PARATHYROID("Parathyroid scan", ServiceCategory.GAMMA, "parathyroid", "Thyroid and parathyroid", "MIBI sestamibi", shortLabel = "Parathyroid"),
    PARATHYROID_DUAL("Parathyroid scan (dual isotope)", ServiceCategory.GAMMA, "parathyroid", "Thyroid and parathyroid", "MIBI subtraction", shortLabel = "Parathyroid dual"),
    RENAL_DTPA("Renal DTPA (dynamic, GFR)", ServiceCategory.GAMMA, "renal", "Kidneys and bladder", "kidney renogram", shortLabel = "DTPA"),
    RENAL_DTPA_ACEI("Renal DTPA with ACE inhibitor (enalapril)", ServiceCategory.GAMMA, "renal", "Kidneys and bladder", "kidney captopril renovascular", shortLabel = "DTPA + ACEI"),
    RENAL_DTPA_DONOR("Renal DTPA (prospective renal donor)", ServiceCategory.GAMMA, "renal", "Kidneys and bladder", "kidney donor GFR", shortLabel = "DTPA donor"),
    RENAL_EC("Renal EC (dynamic)", ServiceCategory.GAMMA, "renal", "Kidneys and bladder", "kidney EC renogram", shortLabel = "Renal EC"),
    RENAL_DMSA("Renal DMSA (cortical)", ServiceCategory.GAMMA, "dmsa", "Kidneys and bladder", "kidney scarring", shortLabel = "DMSA"),
    DRCG("Direct radionuclide cystography (DRCG)", ServiceCategory.GAMMA, "general", "Kidneys and bladder", "bladder reflux VUR", shortLabel = "DRCG"),
    MYOCARDIAL_PERFUSION("Myocardial perfusion (physiological / exercise stress)", ServiceCategory.GAMMA, "mpi", "Heart", "MPI stress rest treadmill TMT cardiac", shortLabel = "MPI exercise"),
    MPI_PHARMA("Myocardial perfusion (pharmacological stress)", ServiceCategory.GAMMA, "mpi", "Heart", "MPI dipyridamole adenosine dobutamine cardiac", shortLabel = "MPI pharma"),
    MPI_REST("Myocardial perfusion (rest only / viability)", ServiceCategory.GAMMA, "mpi", "Heart", "MPI viability cardiac", shortLabel = "MPI rest"),
    MUGA("MUGA (gated blood pool)", ServiceCategory.GAMMA, "muga", "Heart", "ejection fraction LVEF cardiac", shortLabel = "MUGA"),
    LUNG_VQ("Lung V/Q scan", ServiceCategory.GAMMA, "lung", "Lungs", "ventilation perfusion embolism", shortLabel = "Lung V/Q"),
    LUNG_PERFUSION("Lung perfusion scan", ServiceCategory.GAMMA, "lung", "Lungs", "MAA", shortLabel = "Lung perfusion"),
    MAA_SHUNT("MAA scan (right-to-left shunt)", ServiceCategory.GAMMA, "lung", "Lungs", "shunt", shortLabel = "MAA shunt"),
    HIDA("Hepatobiliary (HIDA) scan", ServiceCategory.GAMMA, "hida", "Liver, gut and salivary glands", "mebrofenin gall bladder biliary", shortLabel = "HIDA"),
    LIVER_SCAN("Liver scan (HIDA, sulphur colloid, RBC)", ServiceCategory.GAMMA, "hida", "Liver, gut and salivary glands", "hepatic", shortLabel = "Liver scan"),
    GASTRIC_EMPTYING("Gastric emptying (solid)", ServiceCategory.GAMMA, "gastric", "Liver, gut and salivary glands", "stomach", shortLabel = "GE solid"),
    GASTRIC_EMPTYING_LIQUID("Gastric emptying (liquid)", ServiceCategory.GAMMA, "gastric", "Liver, gut and salivary glands", "stomach", shortLabel = "GE liquid"),
    GE_REFLUX("GE reflux study", ServiceCategory.GAMMA, "general", "Liver, gut and salivary glands", "gastro-oesophageal GERD milk scan", shortLabel = "GE reflux"),
    GI_BLEED("GI bleed scan", ServiceCategory.GAMMA, "general", "Liver, gut and salivary glands", "RBC bleeding", shortLabel = "GI bleed"),
    MECKELS("Meckel's scan", ServiceCategory.GAMMA, "general", "Liver, gut and salivary glands", "meckels diverticulum", shortLabel = "Meckel's"),
    HSA_PROTEIN_LOSS("Tc-99m HSA scan (protein loss)", ServiceCategory.GAMMA, "general", "Liver, gut and salivary glands", "protein losing enteropathy", shortLabel = "HSA scan"),
    SALIVARY("Salivary scintigraphy", ServiceCategory.GAMMA, "salivary", "Liver, gut and salivary glands", "salivary gland", shortLabel = "Salivary"),
    LYMPHO_LIMBS("Lymphoscintigraphy (limbs)", ServiceCategory.GAMMA, "lympho", "Lymphatic system", "lymphoedema", shortLabel = "Lympho limbs"),
    SENTINEL_NODE("Lymphoscintigraphy / sentinel node", ServiceCategory.GAMMA, "sentinel", "Lymphatic system", "SLN", shortLabel = "Sentinel node"),
    MIBG("MIBG scan", ServiceCategory.GAMMA, "mibg", "Brain and tumour (MIBG)", "neuroblastoma pheochromocytoma adrenal", shortLabel = "MIBG"),
    BRAIN_SPECT("Brain perfusion SPECT", ServiceCategory.GAMMA, "brain", "Brain and tumour (MIBG)", "ECD HMPAO", shortLabel = "Brain SPECT"),
    DACRYO("Dacryoscintigraphy", ServiceCategory.GAMMA, "general", "Other studies", "lacrimal tear duct", shortLabel = "Dacryo"),
    HSSG("Hysterosalpingoscintigraphy (HSSG)", ServiceCategory.GAMMA, "general", "Other studies", "fallopian tubes", shortLabel = "HSSG"),
    TESTICULAR("Testicular scintigraphy", ServiceCategory.GAMMA, "general", "Other studies", "torsion", shortLabel = "Testicular"),
    PLEURO_PERITONEAL("Pleuro-peritoneal scan", ServiceCategory.GAMMA, "general", "Other studies", "hydrothorax", shortLabel = "Pleuro-peritoneal"),
    OTHER_GAMMA("Other gamma scan", ServiceCategory.GAMMA, "general", "Other studies", "", shortLabel = "Other gamma"),
    OPD_CONSULT("OPD consultation", ServiceCategory.OPD, "opd"),
    I131_THERAPY("I-131 therapy (thyroid)", ServiceCategory.THERAPY, "i131"),
    LU177_PSMA("Lu-177 PSMA therapy", ServiceCategory.THERAPY, "lu177"),
    LU177_DOTATATE("Lu-177 DOTATATE therapy", ServiceCategory.THERAPY, "lu177"),
    ;

    /** The short name where there is one, else the full label. */
    val shortName: String get() = shortLabel.ifBlank { label }
}

/** [label] is for staff; [patientLabel] is the gentler wording patients see. */
enum class AppointmentStatus(val label: String, val patientLabel: String) {
    REQUESTED("Requested", "Request received"),
    CONFIRMED("Confirmed", "Confirmed, see you soon"),
    CHECKED_IN("Checked in", "You're with us"),
    COMPLETED("Completed", "Done, thank you"),
    REPORT_READY("Report ready", "Your report is ready"),
    CANCELLED("Cancelled", "Cancelled"),
    NO_SHOW("Did not attend", "We missed you"),
}

data class Appointment(
    val id: String = "",
    val patientId: String = "",
    val patientName: String = "",
    val type: ServiceType = ServiceType.OPD_CONSULT,
    /** Date and time of the appointment, epoch milliseconds. */
    val dateTime: Long = 0L,
    val doctorName: String = "",
    val status: AppointmentStatus = AppointmentStatus.REQUESTED,
    val notes: String = "",
    /** Token number in the day's queue, set at check-in. */
    val queueNumber: Int = 0,
    val createdAt: Long = 0L,
    /** Requisition form sent with a scan request ("fs://id"), and its file name. */
    val requisitionUrl: String = "",
    val requisitionName: String = "",
    /** Doctor chosen by the patient for an OPD visit. */
    val doctorId: String = "",
    /** Which family member (people/{id}) this visit is for. */
    val personId: String = "",
    /** Where the patient is now, for planning priority. */
    val source: PatientSource = PatientSource.OPD,
    val priorityReason: String = "",
    /** When the patient confirmed they will come (0 = not yet). */
    val patientConfirmedAt: Long = 0L,
    // Scan details staff fill in for the reporting apps' worklist (round 5).
    val diagnosis: String = "",
    val indication: String = "",
    val referrerName: String = "",
    val referrerRank: String = "",
    val referrerSpeciality: String = "",
    val previousScanId: String = "",
    /** PET only: "" or a [PetCategory] name. */
    val petCategory: String = "",
    /** FDG auto-suggest limits (round 9). Ward/ICU: expected discharge day; the scan must be on or before it. 0 = none. */
    val dischargeBy: Long = 0L,
    /** Earliest day the scan may be done (e.g. after chemotherapy), local midnight. 0 = none. */
    val notBefore: Long = 0L,
    /** Days the patient can't come, local midnight each. */
    val unavailableDates: List<Long> = emptyList(),
    /** uid of the staff member who last changed the status (check-in, done…). "" if unknown. */
    val statusBy: String = "",
) {
    /** True for a patient added by staff who has no app account (no notifications). */
    val hasAccount: Boolean get() = patientId.isNotBlank()

    /** Lower sorts first: ICU, then ward, then OPD; a stated priority reason comes before none. */
    val priorityRank: Int get() = source.rank * 2 + if (priorityReason.isNotBlank()) 0 else 1

    /** Scan requests wait (dateTime = 0) until the department plans a date. */
    val isPlanned: Boolean get() = dateTime > 0L
    val isScan: Boolean get() = type.category == ServiceCategory.PET || type.category == ServiceCategory.GAMMA

    val isActive: Boolean
        get() = status == AppointmentStatus.REQUESTED ||
            status == AppointmentStatus.CONFIRMED ||
            status == AppointmentStatus.CHECKED_IN
}

enum class RequestKind(val label: String) {
    RESCHEDULE("Reschedule"),
    UNABLE_TO_COME("Unable to come"),
    CANCEL("Cancel"),
    CHANGE_DOCTOR("See another doctor"),
}

enum class RequestStatus(val label: String) { PENDING("Pending"), APPROVED("Approved"), DECLINED("Declined") }

data class ChangeRequest(
    val id: String = "",
    val appointmentId: String = "",
    val patientId: String = "",
    val patientName: String = "",
    val appointmentLabel: String = "",
    val kind: RequestKind = RequestKind.RESCHEDULE,
    /** Preferred new date for a reschedule, epoch ms, or 0. */
    val preferredDate: Long = 0L,
    val reason: String = "",
    val status: RequestStatus = RequestStatus.PENDING,
    val staffNote: String = "",
    val createdAt: Long = 0L,
    /** For CHANGE_DOCTOR: the doctor the patient would like to see instead. */
    val newDoctorId: String = "",
    val newDoctorName: String = "",
)

data class Report(
    val id: String = "",
    val patientId: String = "",
    val appointmentId: String = "",
    val title: String = "",
    val summary: String = "",
    /** Download URL of the PDF, empty if only a summary is available. */
    val fileUrl: String = "",
    val readyAt: Long = 0L,
    val patientName: String = "",
    val personId: String = "",
    /** ServiceType name, or "" for older reports. */
    val type: String = "",
    /** When the ink-signed hard copy was collected (0 = not yet), and by whom. */
    val collectedAt: Long = 0L,
    val collectedBy: String = "",
    val collectedByMobile: String = "",
    /** Round 10: first time the patient opened the PDF (0 = never). */
    val openedAt: Long = 0L,
    /** When staff archived the PDF out of the app (fileUrl is then ""), and into which archive file. */
    val archivedAt: Long = 0L,
    val archivedIn: String = "",
    /** When the patient asked to have the archived report back (0 = not asked). */
    val reRequestedAt: Long = 0L,
) {
    val isArchived: Boolean get() = archivedAt > 0 && fileUrl.isBlank()
    val isGamma: Boolean get() = ServiceType.entries.firstOrNull { it.name == type }?.category == ServiceCategory.GAMMA
}

enum class PatientSource(val label: String, val rank: Int) { ICU("ICU", 0), WARD("Ward", 1), OPD("OPD", 2) }
enum class Sex(val label: String) { MALE("Male"), FEMALE("Female"), OTHER("Other") }
enum class Mobility(val label: String) { WALKING("Walking"), WHEELCHAIR("Wheelchair bound"), BEDRIDDEN("Bed ridden") }
enum class PersonCategory(val label: String) { SERVICE("Serving"), VETERAN("Veteran"), CIVIL("Civilian") }
enum class Relation(val label: String) {
    SELF("Self"), SPOUSE("Spouse"), SON("Son"), DAUGHTER("Daughter"), FATHER("Father"), MOTHER("Mother"), OTHER("Other")
}

/** A patient profile. One login (account) can hold several, e.g. self, spouse and parents. */
data class Person(
    val id: String = "",
    val accountId: String = "",
    val name: String = "",
    val sex: Sex = Sex.MALE,
    val age: Int = 0,
    val mobility: Mobility = Mobility.WALKING,
    val category: PersonCategory = PersonCategory.SERVICE,
    /** Name and rank of the serving person / veteran this patient is linked to. */
    val servingName: String = "",
    val servingRank: String = "",
    val relation: Relation = Relation.SELF,
    val mobile: String = "",
    val hospitalId: String = "",
    val createdAt: Long = 0L,
    /** Service number and unit of the serving person / veteran. */
    val serviceNumber: String = "",
    val unit: String = "",
    /** Added by staff for a patient without the app (accountId ""). */
    val addedByStaff: Boolean = false,
    /** Where the patient is staying now, and roughly how long it takes to reach the hospital (free text). */
    val residence: String = "",
    val travelTime: String = "",
    /**
     * A reception record that staff linked to a profile the patient made in the app (web dashboard, round 16).
     * Its scans and reports now sit under that profile, so this record is hidden from lists. "" = not merged.
     */
    val mergedInto: String = "",
    /**
     * Round 24: the patient closed their app account (when, and the login's email in lower case). The profile and its
     * records stay. Staff may reactivate it (they email the patient the app links themselves); a later login with the
     * same email may bring the records back (restoredAt). Read only here: never written by Person.toMap().
     */
    val accountClosedAt: Long = 0L,
    val accountEmail: String = "",
    val accountReactivatedAt: Long = 0L,
    val accountReactivatedByName: String = "",
    val restoredAt: Long = 0L,
) {
    /** The app account behind this profile was closed by the patient. */
    val accountClosed: Boolean get() = accountId.isNotBlank() && accountClosedAt > 0

    /** Always-present ID for the worklist: service no, else hospital ID, else "NMC-" + 6 characters of the profile id. */
    val patientCode: String
        get() = serviceNumber.ifBlank { hospitalId }.ifBlank { if (id.isNotBlank()) "NMC-" + id.take(6).uppercase() else "" }

    /** "Barrackpore (2 hours)": where they are staying, with the time to reach the hospital in brackets. Same as the web. */
    val locationText: String
        get() {
            val place = residence.trim()
            val time = travelTime.trim()
            return when {
                place.isNotEmpty() && time.isNotEmpty() -> "$place ($time)"
                time.isNotEmpty() -> "($time)"
                else -> place
            }
        }

    val summary: String
        get() = listOfNotNull(
            "${sex.label}, $age y",
            mobility.label.takeIf { mobility != Mobility.WALKING },
            category.label,
            if (category == PersonCategory.CIVIL) null
            else (relation.label + " of " + listOf(servingRank, servingName).filter { it.isNotBlank() }.joinToString(" ")).takeIf { servingName.isNotBlank() },
            serviceNumber.takeIf { it.isNotBlank() && category != PersonCategory.CIVIL }?.let { "No. $it" },
            unit.takeIf { it.isNotBlank() && category != PersonCategory.CIVIL },
        ).joinToString(" · ")
}

/** Which days a scan is done. extraDates / closedDates override the weekly pattern. */
data class ScanDays(
    val type: ServiceType = ServiceType.PET_CT_FDG,
    val weekdays: List<Int> = emptyList(),
    val extraDates: List<Long> = emptyList(),
    val closedDates: List<Long> = emptyList(),
    val capacity: Int = 0,
) {
    fun isScanDay(date: java.time.LocalDate): Boolean {
        if (closedDates.any { Dates.toLocalDate(it) == date }) return false
        return date.dayOfWeek.value in weekdays || extraDates.any { Dates.toLocalDate(it) == date }
    }

    companion object {
        fun default(type: ServiceType) = ScanDays(
            type,
            if (type.category == ServiceCategory.PET) listOf(1, 3, 5) else listOf(1, 2, 3, 4, 5, 6),
        )
    }
}

enum class FollowUpStatus { OPEN, CLOSED }

/** How the PET scan fits in the patient's course (shared with the web and the PET reporter's "Category" column). */
enum class PetCategory(val label: String) {
    FRESH("Fresh case"), INTERIM("Interim response"), FOLLOW_UP("Follow-up"), RECURRENCE("Recurrence");
    companion object {
        fun labelOf(key: String) = entries.firstOrNull { it.name == key }?.label.orEmpty()
    }
}

enum class FollowUpRequestStatus { OPEN, ANSWERED, CLOSED }

/** A follow-up question the patient can see and answer (from the reporting apps or staff). */
data class FollowUpRequest(
    val id: String = "",
    val patientId: String = "",
    val personId: String = "",
    val patientName: String = "",
    val appointmentId: String = "",
    val reportId: String = "",
    val type: ServiceType = ServiceType.PET_CT_FDG,
    val message: String = "",
    val createdBy: String = "",
    val createdAt: Long = 0L,
    val status: FollowUpRequestStatus = FollowUpRequestStatus.OPEN,
    val lastReplyAt: Long = 0L,
    val lastReplyBy: String = "",
)

data class FollowUpReply(
    val id: String = "",
    val fromUid: String = "",
    val fromName: String = "",
    val fromStaff: Boolean = false,
    val text: String = "",
    /** "fs://id" or "". */
    val fileUrl: String = "",
    val fileName: String = "",
    val mime: String = "",
    val createdAt: Long = 0L,
)

/** Staff notes when following up a scanned patient. */
data class FollowUp(
    val id: String = "",
    val appointmentId: String = "",
    val patientId: String = "",
    val personId: String = "",
    val patientName: String = "",
    val type: ServiceType = ServiceType.PET_CT_FDG,
    val histopathStatus: String = "",
    val investigations: String = "",
    val presentCondition: String = "",
    val notes: String = "",
    val nextDate: Long = 0L,
    val status: FollowUpStatus = FollowUpStatus.OPEN,
    val updatedAt: Long = 0L,
    val updatedBy: String = "",
    /** "REPORTER" when added from a reporting app after the report was saved, else "". */
    val source: String = "",
    /** Why the reporter wants a follow-up (e.g. "Repeat scan after 3 months"). */
    val reason: String = "",
)

enum class DocKind(val label: String) {
    THERAPY_DOCUMENT("Therapy document"),
    FOLLOW_UP_REPORT("Follow-up report"),
    PREVIOUS_SCAN("Previous scan / report"),
    PRESCRIPTION("Referral / prescription"),
    OTHER("Other"),
    CONDITION_UPDATE("How I'm feeling"),
}

/** A file the patient sends to the department. */
data class PatientDocument(
    val id: String = "",
    val patientId: String = "",
    val patientName: String = "",
    val kind: DocKind = DocKind.OTHER,
    val fileName: String = "",
    val fileUrl: String = "",
    val note: String = "",
    val uploadedAt: Long = 0L,
    val reviewed: Boolean = false,
)

data class Doctor(
    val id: String = "",
    val name: String = "",
    val designation: String = "",
    /** Days of OPD, 1 = Monday … 7 = Sunday. */
    val opdDays: List<Int> = emptyList(),
    val hours: String = "",
    val availableToday: Boolean = true,
    val note: String = "",
    /** Staff login (users/{uid}) of this doctor. Needed for teleconsultation: only this login sees their chats. */
    val uid: String = "",
    /** Taking teleconsultations now. Separate from [availableToday], so a doctor on leave can still reply. */
    val teleAvailable: Boolean = true,
    /** Days a patient can pick for a teleconsultation, 1 = Monday … 7 = Sunday. Empty = the OPD days. */
    val teleDays: List<Int> = emptyList(),
    /** Shown to patients when [teleAvailable] is off. */
    val teleNote: String = "",
) {
    val canTeleconsult: Boolean get() = uid.isNotBlank()
    /** The days a patient can pick for a teleconsultation. */
    val replyDays: List<Int> get() = teleDays.ifEmpty { opdDays }
}

data class Holiday(
    val id: String = "",
    /** Midnight of the holiday, epoch ms (device time zone). */
    val date: Long = 0L,
    val name: String = "",
)

data class AppNotification(
    val id: String = "",
    val userId: String = "",
    val title: String = "",
    val body: String = "",
    val createdAt: Long = 0L,
    val read: Boolean = false,
    /** Staff app only: where tapping it goes, e.g. "notes/<appointmentId>" or "post/<postId>". */
    val link: String = "",
)

/** The messages everyone gets when a holiday is added or removed (see addHoliday and removeHoliday). */
private const val HOLIDAY_TITLE = "A small heads-up"
private const val HOLIDAY_START = "We're closed on "
private const val OPEN_TITLE = "We're open after all"
private const val OPEN_START = "We're open on "

val AppNotification.isHolidayMessage: Boolean
    get() = userId.isEmpty() && title == HOLIDAY_TITLE && body.startsWith(HOLIDAY_START)

/** The "we're open after all" message sent when a coming holiday is removed. */
val AppNotification.isOpenAgainMessage: Boolean
    get() = userId.isEmpty() && title == OPEN_TITLE && body.startsWith(OPEN_START)

/**
 * True if the date written in the message is [date]. Matched on day, month and year rather than the whole
 * sentence, because the month is written slightly differently by the app and the web dashboard ("Sep" / "Sept").
 */
private fun AppNotification.namesDay(date: java.time.LocalDate): Boolean {
    val (day, month, year) = Regex(""" (\d{1,2}) (\S+) (\d{4})""").find(body)?.destructured ?: return false
    val english = date.month.getDisplayName(java.time.format.TextStyle.SHORT, java.util.Locale.ENGLISH).take(3)
    // A month written in another language can't be compared; day and year still must match.
    return day.toInt() == date.dayOfMonth && year.toInt() == date.year && (month.startsWith(english) || month.any { it.code > 127 })
}

/** True if this "closed" message is about [h]. */
fun AppNotification.announces(h: Holiday): Boolean =
    isHolidayMessage && body.endsWith(" (${h.name}).") && namesDay(Dates.toLocalDate(h.date))

/** True if this "open after all" message is about the day of [h]. */
fun AppNotification.reopens(h: Holiday): Boolean = isOpenAgainMessage && namesDay(Dates.toLocalDate(h.date))

/** Hides messages that are no longer true: "closed" for a removed holiday, "open" for a day that is closed again. */
fun List<AppNotification>.withoutRemovedHolidays(holidays: List<Holiday>): List<AppNotification> = filter { n ->
    when {
        n.isHolidayMessage -> holidays.any { n.announces(it) }
        n.isOpenAgainMessage -> holidays.none { n.reopens(it) }
        else -> true
    }
}

object HolidayNews {
    fun closed(date: Long, name: String) = HOLIDAY_TITLE to "$HOLIDAY_START${Dates.date(date)} ($name)."
    fun open(h: Holiday) = OPEN_TITLE to "$OPEN_START${Dates.date(h.date)} after all (${h.name} is no longer a holiday)."

    /** Tell patients only for today or later, not for a Sunday, and only if no other holiday keeps that day closed. */
    fun shouldSayOpen(gone: Holiday, left: List<Holiday>, today: java.time.LocalDate = Dates.today()): Boolean {
        val day = Dates.toLocalDate(gone.date)
        return !day.isBefore(today) && day.dayOfWeek != java.time.DayOfWeek.SUNDAY && left.none { Dates.toLocalDate(it.date) == day }
    }
}

/**
 * NEW: freed, shown to staff only; no patient told yet. OPEN: a staff member pressed Notify, so waiting patients
 * were told and can ask for it. Patients never see NEW slots (rules and queries ask for OPEN).
 */
enum class SlotStatus { NEW, OPEN, CLAIMED, FILLED, WITHDRAWN }

/** A planned scan time freed by a cancellation, offered to patients waiting for the same scan. */
data class OpenSlot(
    val id: String = "",
    val type: ServiceType = ServiceType.BONE_SCAN,
    val dateTime: Long = 0L,
    val doctorName: String = "",
    val sourceAppointmentId: String = "",
    val status: SlotStatus = SlotStatus.OPEN,
    val claimedBy: String = "",
    val claimedByName: String = "",
    val claimedAppointmentId: String = "",
    val createdAt: Long = 0L,
    /** Who pressed Notify (uid and name), when, and how many patients were told; empty while NEW. */
    val notifiedBy: String = "",
    val notifiedByName: String = "",
    val notifiedAt: Long = 0L,
    val notifiedCount: Int = 0,
)

/** A file's contents in memory, e.g. a report PDF or a photo of a document. */
class LocalFile(val name: String, val mime: String, val bytes: ByteArray)

// ---------------- Teleconsultation ----------------

enum class ConsultStatus { OPEN, CLOSED }

/**
 * A teleconsultation between one patient account and one doctor. Only those two can read it
 * (enforced by firestore.rules through [patientId] and [doctorUid]). Once closed, the patient
 * books a new one for fresh advice.
 */
data class Consult(
    val id: String = "",
    val patientId: String = "",
    val personId: String = "",
    val patientName: String = "",
    /** Snapshot of the patient's details (age, sex, condition, service) for the doctor. */
    val patientSummary: String = "",
    val doctorId: String = "",
    val doctorUid: String = "",
    val doctorName: String = "",
    /** Day the patient asked for (local midnight, ms). */
    val preferredDate: Long = 0L,
    val question: String = "",
    val status: ConsultStatus = ConsultStatus.OPEN,
    val createdAt: Long = 0L,
    val closedAt: Long = 0L,
    val closedBy: String = "",
    /** Set when the patient moved this consultation to another doctor. */
    val movedToDoctorName: String = "",
    val lastMessageAt: Long = 0L,
    val lastMessageBy: String = "",
    val lastMessagePreview: String = "",
) {
    val isOpen: Boolean get() = status == ConsultStatus.OPEN
}

enum class MessageKind { TEXT, VOICE, FILE, ADVICE }

data class Medicine(val name: String = "", val dose: String = "", val frequency: String = "", val duration: String = "")

/** The doctor's structured advice: investigations, prescription and advice. */
data class Advice(
    val investigations: String = "",
    val medicines: List<Medicine> = emptyList(),
    val advice: String = "",
    val followUp: String = "",
)

data class ConsultMessage(
    val id: String = "",
    val fromUid: String = "",
    val fromName: String = "",
    val fromDoctor: Boolean = false,
    val kind: MessageKind = MessageKind.TEXT,
    val text: String = "",
    /** "fs://id" for a voice note or attached file. */
    val fileUrl: String = "",
    val fileName: String = "",
    val mime: String = "",
    val durationSec: Int = 0,
    val advice: Advice? = null,
    val createdAt: Long = 0L,
)

// ---------------- Therapy cycles ----------------

enum class CycleStatus(val label: String) { PLANNED("Planned"), DONE("Done"), POSTPONED("Postponed"), CANCELLED("Cancelled") }

data class TherapyCycle(
    val number: Int = 1,
    /** Date and time, epoch ms; 0 = not yet fixed. */
    val date: Long = 0L,
    val status: CycleStatus = CycleStatus.PLANNED,
    /** Appointment created for this cycle, so it shows in the day list and patient reminders. */
    val appointmentId: String = "",
    val note: String = "",
)

/** A course of radionuclide therapy (e.g. Lu-177 PSMA, 4-6 cycles), managed by any staff member. */
data class TherapyPlan(
    val id: String = "",
    val patientId: String = "",
    val personId: String = "",
    val patientName: String = "",
    val type: ServiceType = ServiceType.LU177_PSMA,
    val totalCycles: Int = 4,
    val cycles: List<TherapyCycle> = emptyList(),
    /** Tests the patient should send before each cycle, shown to them. */
    val investigationsNeeded: String = "",
    val notes: String = "",
    val active: Boolean = true,
    val updatedAt: Long = 0L,
    val updatedBy: String = "",
    /** "REPORTER" when added from a reporting app after the report was saved, else "". */
    val source: String = "",
    /** Why the reporter wants a follow-up (e.g. "Repeat scan after 3 months"). */
    val reason: String = "",
) {
    val nextCycle: TherapyCycle?
        get() = cycles.filter { it.status == CycleStatus.PLANNED && it.date > 0 }.minByOrNull { it.date }
}


/**
 * closedAccounts/{email} (round 24): an app account the patient closed, kept so the same email or Google account
 * can bring its records back later (once), and so staff can see who reactivated it.
 */
data class ClosedAccount(
    val email: String = "",
    val uid: String = "",
    val name: String = "",
    val closedAt: Long = 0L,
    val restoredTo: String = "",
    val restoredAt: Long = 0L,
    val reactivatedAt: Long = 0L,
    val reactivatedByName: String = "",
) {
    /** Offer "Bring back my earlier details" to login [uid]? Same rule as canRestore in web/src/accountClose.ts. */
    fun canRestore(uid: String, restoreDoneAt: Long = 0L): Boolean =
        this.uid.isNotBlank() && this.uid != uid && (restoredTo.isBlank() || (restoredTo == uid && restoreDoneAt == 0L))
}
