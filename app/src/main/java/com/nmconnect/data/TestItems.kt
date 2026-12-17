package com.nmconnect.data

/**
 * Admin only: removing items made while testing the apps (round 23): notices to patients, patients' questions,
 * team board posts, teleconsultations, follow-up questions and messages sent to every patient.
 *
 * Each delete asks first, takes the item's replies, comments, messages, files and notifications with it, and writes
 * a DELETE_ITEM line in the access log. Kept free of Firebase so it can be unit tested. Same rules as
 * web/src/testItems.ts on the staff dashboard.
 */
enum class TestKind(
    val title: String,
    val one: String,
    /** What else goes with the item, for the confirm box. */
    val takes: String,
    /** Where it is kept, and its sub-collection of messages ("" = none). */
    val col: String,
    val sub: String,
) {
    NOTICE("Notices to patients", "Notice to patients", "It disappears for every patient, with its notifications.", "patientNotices", ""),
    BROADCAST("Messages to all patients", "Message to all patients", "It disappears from every patient's messages.", "notifications", ""),
    ENQUIRY("Patient questions", "Patient question", "Its messages and the patient's reply notifications go too.", "enquiries", "messages"),
    CONSULT("Teleconsultations", "Teleconsultation", "Its messages, voice notes and files go too, for the patient and the doctor.", "consults", "messages"),
    FOLLOW_UP("Follow-up questions", "Follow-up question", "The patient's replies go too.", "followUpRequests", "replies"),
    POST("Team board posts and announcements", "Team board post", "Its comments and the tag notifications go too.", "teamPosts", "comments"),
}

/** One line in the Admin's list. */
data class TestItem(val kind: TestKind, val id: String, val title: String, val who: String = "", val at: Long = 0L)

object TestItems {
    fun short(t: String): String {
        val x = t.trim().replace(Regex("\\s+"), " ")
        return if (x.length > 80) x.take(77) + "…" else x
    }

    /**
     * Turns stored fields into a list line, or null when it doesn't belong in this list (a notification for one
     * patient, or the one kept with a notice to patients, which goes with that notice).
     */
    fun item(kind: TestKind, id: String, f: Map<String, Any?>): TestItem? {
        fun s(k: String) = f[k] as? String ?: ""
        val at = (f["createdAt"] as? Number)?.toLong() ?: 0L
        return when (kind) {
            TestKind.NOTICE -> TestItem(kind, id, short(s("title")), s("authorName"), at)
            TestKind.BROADCAST ->
                if (s("userId").isEmpty() && !s("link").startsWith("notice/")) TestItem(kind, id, short(s("title").ifBlank { s("body") }), "", at) else null
            TestKind.ENQUIRY -> TestItem(kind, id, short(s("text").ifBlank { s("lastPreview") }), s("patientName"), at)
            TestKind.CONSULT -> TestItem(kind, id, "${s("patientName")} with ${s("doctorName").ifBlank { "a doctor" }}", if (s("status") == "CLOSED") "Closed" else "Open", at)
            TestKind.FOLLOW_UP -> TestItem(kind, id, short(s("message")), s("patientName"), at)
            TestKind.POST -> TestItem(kind, id, short(s("text")),
                listOf(if (s("kind") == "QUESTION") "Question" else "Announcement", s("authorName")).filter { it.isNotBlank() }.joinToString(" by "), at)
        }
    }

    fun newestFirst(items: List<TestItem>) = items.sortedByDescending { it.at }

    /** Where an item's notifications point, so they can be found and removed with it ("" = none). */
    fun notificationLink(kind: TestKind, id: String) = when (kind) {
        TestKind.NOTICE -> "notice/$id"
        TestKind.ENQUIRY -> "enquiry/$id"
        TestKind.POST -> "post/$id"
        else -> ""
    }

    private fun plural(k: Int, one: String, many: String = one + "s") = "$k ${if (k == 1) one else many}"

    /** One line for the access log: what went, with what came with it. */
    fun auditDetail(item: TestItem, messages: Int = 0, files: Int = 0, notifications: Int = 0): String {
        val msg = when (item.kind) { TestKind.POST -> "comment" to "comments"; TestKind.FOLLOW_UP -> "reply" to "replies"; else -> "message" to "messages" }
        val extra = listOfNotNull(
            if (messages > 0) plural(messages, msg.first, msg.second) else null,
            if (files > 0) plural(files, "file") else null,
            if (notifications > 0) plural(notifications, "notification") else null,
        )
        val about = listOf(item.who, if (item.at > 0) AuditLog.stamp(item.at) else "").filter { it.isNotBlank() }.joinToString(", ")
        return "${item.kind.one} \"${item.title}\"" + (if (about.isNotEmpty()) " ($about)" else "") +
            " deleted as a test item" + (if (extra.isNotEmpty()) ", with ${extra.joinToString(", ")}" else "")
    }
}
