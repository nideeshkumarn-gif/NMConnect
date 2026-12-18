package com.nmconnect.data

import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale

/** One line of the staff access log (auditLog collection), as the Admin reads it. */
data class AuditEntry(
    val id: String = "",
    val action: String = "",
    val byUid: String = "",
    val byName: String = "",
    /** Server time, epoch ms; 0 while the entry is still on its way. */
    val at: Long = 0L,
    val fileName: String = "",
    val patientId: String = "",
    val detail: String = "",
)

/**
 * The words of the access log, the same as the web dashboard's: what each entry means, and the "Details" text of
 * the entries about patients and visits. Each detail starts with the patient's name; dates are day first.
 */
object AuditLog {
    val labels: Map<String, String> = mapOf(
        "VIEW_FILE" to "Opened a file",
        "EXPORT_WORKLIST" to "Exported a worklist",
        "PRINT_SCHEDULE" to "Printed a schedule",
        "EXPORT_LIST" to "Exported a list",
        "STAFF_CHANGE" to "Changed staff access",
        "NOTIFY_SLOT" to "Told patients of a free slot",
        "LINK_PATIENT" to "Linked a patient to their app",
        "UNLINK_PATIENT" to "Undid a patient's app link",
        "EDIT_PATIENT" to "Corrected a patient's details",
        "DELETE_PATIENT" to "Deleted a test patient",
        "DELETE_ITEM" to "Deleted a test item",
        "DELETE_STAFF" to "Deleted a wrong staff entry",
        "REACTIVATE_ACCOUNT" to "Reactivated a closed app account",
        "FDG_SETTINGS" to "Changed FDG planning settings",
        "ADD_PATIENT" to "Added a patient",
        "BOOK" to "Gave an appointment",
        "WAITLIST" to "Put on the to-be-planned list",
        "CHANGE_DATE" to "Changed the date",
        "CHANGE_TIME" to "Changed the time",
        "UNPLAN" to "Took a scan off its date",
        "CANCEL" to "Cancelled an appointment",
        "STATUS" to "Changed a visit's status",
        "ANSWER_REQUEST" to "Answered a patient's request",
    )

    fun label(action: String): String = labels[action] ?: action

    private val stampFmt = DateTimeFormatter.ofPattern("dd/MM/yyyy, h:mm a", Locale.ENGLISH)

    /** "16/12/2026, 6:05 PM". 0 means no date yet. */
    fun stamp(millis: Long, zone: ZoneId = ZoneId.systemDefault()): String =
        if (millis <= 0L) "no date yet" else Instant.ofEpochMilli(millis).atZone(zone).format(stampFmt).replace("am", "AM").replace("pm", "PM")

    private fun why(reason: String) = if (reason.isBlank()) "" else ". Reason: ${reason.trim()}"

    fun added(name: String) = name.trim()
    fun booked(name: String, type: ServiceType, at: Long) = "$name: ${type.label} on ${stamp(at)}"
    fun waitlisted(name: String, type: ServiceType) = "$name: ${type.label}, no date yet"
    fun moved(a: Appointment, to: Long, reason: String = "") =
        "${a.patientName}: ${a.type.label} moved from ${stamp(a.dateTime)} to ${stamp(to)}${why(reason)}"
    fun unplanned(a: Appointment, reason: String = "") = "${a.patientName}: ${a.type.label} taken off ${stamp(a.dateTime)}${why(reason)}"
    fun status(a: Appointment, s: AppointmentStatus) =
        if (s == AppointmentStatus.CANCELLED) "${a.patientName}: ${a.type.label} on ${stamp(a.dateTime)}"
        else "${a.patientName}: ${a.type.label} on ${stamp(a.dateTime)}, now ${s.label}"
    fun answered(r: ChangeRequest, approve: Boolean) =
        "${r.patientName}: ${r.kind.label}${if (r.appointmentLabel.isBlank()) "" else " (${r.appointmentLabel})"}, ${if (approve) "approved" else "declined"}"

    /** The action for a status change: a cancellation has its own. */
    fun statusAction(s: AppointmentStatus) = if (s == AppointmentStatus.CANCELLED) "CANCEL" else "STATUS"
}
