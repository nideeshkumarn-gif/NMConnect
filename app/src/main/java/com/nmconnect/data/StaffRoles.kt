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

    /** "Technologist" for "TECHNOLOGIST"; "" when not set. An unknown key is shown as it is. */
    fun label(key: String): String =
        if (key.isBlank()) "" else all.firstOrNull { it.first == key }?.second
            ?: key.lowercase().replace('_', ' ').replaceFirstChar { it.uppercase() }

    /** "Arun Kumar · Technologist", or just the name. */
    fun withTitle(name: String, key: String): String = listOf(name, label(key)).filter { it.isNotBlank() }.joinToString(" · ")

    /** A colleague's job title from the live staff list, so older notes show it too. */
    fun titleOf(staff: List<StaffMember>, uid: String): String = label(staff.firstOrNull { it.uid == uid }?.staffRole.orEmpty())
}
