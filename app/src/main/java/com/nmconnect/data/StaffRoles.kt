package com.nmconnect.data

/*
 * Staff job titles (users/{uid}.staffRole). Same list as the web dashboard (web/src/staffRoles.ts).
 * To add or rename a title, change both lists; the key is what is stored, the label is what people see.
 * Schema: /mnt/project-files/schema/firestore-schema-round12.md
 */
object StaffRoles {
    val all: List<Pair<String, String>> = listOf(
        "DOCTOR" to "Doctor",
        "TECHNOLOGIST" to "Technologist",
        "NURSING_OFFICER" to "Nursing officer",
        "RECEPTION" to "Reception",
        "OFFICE" to "Office / admin staff",
        "OTHER" to "Other",
    )

    /** "Technologist" for "TECHNOLOGIST"; "" when not set. Anything else is a custom title, shown exactly as typed. */
    fun label(key: String): String =
        if (key.isBlank()) "" else all.firstOrNull { it.first == key }?.second ?: key

    /** Longest custom job title (the database rules allow the same). */
    const val CUSTOM_MAX = 40

    /** True when [value] is one of the list's keys (not a custom title). */
    fun isListed(value: String): Boolean = all.any { it.first == value }

    /** A typed custom title tidied for saving: single spaces, trimmed, at most [CUSTOM_MAX] characters. */
    fun cleanCustom(t: String): String = t.replace(Regex("\\s+"), " ").trim().take(CUSTOM_MAX)

    /** "Arun Kumar · Technologist", or just the name. */
    fun withTitle(name: String, key: String): String = listOf(name, label(key)).filter { it.isNotBlank() }.joinToString(" · ")

    /** A colleague's job title from the live staff list, so older notes show it too. */
    fun titleOf(staff: List<StaffMember>, uid: String): String = label(staff.firstOrNull { it.uid == uid }?.staffRole.orEmpty())
}
