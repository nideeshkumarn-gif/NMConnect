package com.nmconnect.data

/**
 * Admin only: removing a test patient and everything that belongs to them (round 19). Same rules as
 * web/src/personDelete.ts: gather a plan first (nothing changes), show it, then delete on a typed-name confirm.
 */
object PersonDelete {
    /** Records that carry personId (the patient profile). */
    val BY_PERSON = listOf("appointments", "reports", "followUpRequests", "followUps", "therapyPlans", "staffNotes")
    /** Records that carry patientId (the app account), cleared only when the whole account goes. */
    val BY_ACCOUNT = listOf("appointments", "reports", "followUpRequests", "followUps", "therapyPlans", "changeRequests", "documents")
    /** Records that hang off one appointment. */
    val BY_APPOINTMENT = listOf("reports", "followUpRequests", "followUps", "staffNotes", "changeRequests")

    fun fileRefs(values: List<String?>) = values.filterNotNull().filter { it.startsWith("fs://") }

    private fun plural(n: Int, one: String, many: String = one + "s") = "$n ${if (n == 1) one else many}"

    /** Plain lines for the confirm box: what will be removed. */
    fun describe(p: DeletePlan): List<String> {
        fun n(c: String) = p.records.count { it.first == c }
        return listOfNotNull(
            plural(p.profileIds.size, "patient record"),
            n("appointments").takeIf { it > 0 }?.let { plural(it, "scan or visit") },
            n("reports").takeIf { it > 0 }?.let { plural(it, "report") },
            n("followUpRequests").takeIf { it > 0 }?.let {
                plural(it, "follow-up question") + if (p.replies.isNotEmpty()) " with ${plural(p.replies.size, "reply", "replies")}" else ""
            },
            n("followUps").takeIf { it > 0 }?.let { plural(it, "staff follow-up note") },
            n("therapyPlans").takeIf { it > 0 }?.let { plural(it, "therapy plan") },
            n("staffNotes").takeIf { it > 0 }?.let { plural(it, "staff note") },
            n("changeRequests").takeIf { it > 0 }?.let { plural(it, "change request") },
            n("documents").takeIf { it > 0 }?.let { plural(it, "uploaded document") },
            p.files.size.takeIf { it > 0 }?.let { plural(it, "stored file") + " (PDFs and photos)" },
            p.notifications.size.takeIf { it > 0 }?.let { plural(it, "app message") },
            p.claims.size.takeIf { it > 0 }?.let { plural(it, "freed-time request") },
            p.accountUid.takeIf { it.isNotBlank() }?.let { "their app account record" + if (p.accountEmail.isNotBlank()) " (${p.accountEmail})" else "" },
        )
    }

    /** The typed name must match the patient's name (case and extra spaces ignored). */
    fun nameMatches(typed: String, name: String): Boolean {
        fun norm(s: String) = s.trim().replace(Regex("\\s+"), " ").lowercase()
        return norm(typed).isNotEmpty() && norm(typed) == norm(name)
    }

    fun auditDetail(p: DeletePlan) = "${p.name}: deleted as a test patient. ${describe(p).joinToString(", ")}"
}

/** What Delete test patient would remove. records are (collection, id); replies are (followUpRequest id, reply id). */
data class DeletePlan(
    val name: String,
    val profileIds: List<String>,
    val accountUid: String = "",
    val accountEmail: String = "",
    val otherProfiles: List<String> = emptyList(),
    val records: List<Pair<String, String>> = emptyList(),
    val replies: List<Pair<String, String>> = emptyList(),
    val files: List<String> = emptyList(),
    val notifications: List<String> = emptyList(),
    val claims: List<String> = emptyList(),
)
