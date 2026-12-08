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
)

enum class ServiceCategory(val label: String) {
    PET("PET scans"),
    GAMMA("Gamma camera scans"),
    THERAPY("Radionuclide therapy"),
    OPD("OPD consultation"),
}

/** Services offered by the department. [prepKey] links to preparation instructions in [PrepGuide]. */
enum class ServiceType(val label: String, val category: ServiceCategory, val prepKey: String) {
    PET_CT_FDG("FDG PET-CT", ServiceCategory.PET, "fdg"),
    PET_CT_PSMA("PSMA PET-CT", ServiceCategory.PET, "psma"),
    PET_CT_DOTA("DOTA PET-CT", ServiceCategory.PET, "dota"),
    BONE_SCAN("Whole-body bone scan", ServiceCategory.GAMMA, "bone"),
    THYROID_SCAN("Thyroid scan", ServiceCategory.GAMMA, "thyroid"),
    RENAL_DTPA("Renal scan (DTPA)", ServiceCategory.GAMMA, "renal"),
    RENAL_DMSA("Renal scan (DMSA)", ServiceCategory.GAMMA, "renal"),
    MYOCARDIAL_PERFUSION("Myocardial perfusion scan", ServiceCategory.GAMMA, "mpi"),
    HIDA("Hepatobiliary (HIDA) scan", ServiceCategory.GAMMA, "hida"),
    PARATHYROID("Parathyroid scan", ServiceCategory.GAMMA, "general"),
    OPD_CONSULT("OPD consultation", ServiceCategory.OPD, "opd"),
    I131_THERAPY("I-131 therapy (thyroid)", ServiceCategory.THERAPY, "i131"),
    LU177_PSMA("Lu-177 PSMA therapy", ServiceCategory.THERAPY, "lu177"),
    LU177_DOTATATE("Lu-177 DOTATATE therapy", ServiceCategory.THERAPY, "lu177"),
}

/** [label] is for staff; [patientLabel] is the gentler wording patients see. */
enum class AppointmentStatus(val label: String, val patientLabel: String) {
    REQUESTED("Requested", "We've received your request"),
    CONFIRMED("Confirmed", "All set, see you soon"),
    CHECKED_IN("Checked in", "You're checked in"),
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
) {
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
)

enum class DocKind(val label: String) {
    THERAPY_DOCUMENT("Therapy document"),
    FOLLOW_UP_REPORT("Follow-up report"),
    PREVIOUS_SCAN("Previous scan / report"),
    PRESCRIPTION("Referral / prescription"),
    OTHER("Other"),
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
)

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
)

enum class SlotStatus { OPEN, CLAIMED, FILLED, WITHDRAWN }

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
)

/** A file's contents in memory, e.g. a report PDF or a photo of a document. */
class LocalFile(val name: String, val mime: String, val bytes: ByteArray)
