package com.nmconnect.data

/** One field staff changed in a patient's details. Same idea as web/src/personEdit.ts. */
data class PersonChange(val field: String, val label: String, val from: String, val to: String)

/** What staff changed in a patient's details, field by field (blank and surrounding spaces don't count). */
fun personChanges(before: Person, after: Person): List<PersonChange> {
    val fields: List<Triple<String, String, (Person) -> String>> = listOf(
        Triple("name", "name") { it.name },
        Triple("age", "age") { if (it.age > 0) it.age.toString() else "" },
        Triple("sex", "sex") { if (it.sex == Sex.OTHER) "" else it.sex.label },
        Triple("mobile", "mobile") { it.mobile },
        Triple("hospitalId", "hospital ID") { it.hospitalId },
        Triple("relation", "relation") { it.relation.label },
        Triple("category", "Serving/Veteran/Civilian") { it.category.label },
        Triple("servingRank", "rank") { it.servingRank },
        Triple("servingName", "Ser/Vet name") { it.servingName },
        Triple("serviceNumber", "service number") { it.serviceNumber },
        Triple("unit", "unit") { it.unit },
        Triple("mobility", "mobility") { it.mobility.label },
        Triple("residence", "residence") { it.residence },
        Triple("travelTime", "time to reach hospital") { it.travelTime },
    )
    return fields.mapNotNull { (field, label, show) ->
        val from = show(before).trim()
        val to = show(after).trim()
        if (from != to) PersonChange(field, label, from, to) else null
    }
}

/** "name: Rajesh Kumr → Rajesh Kumar; age: 54 → 45" for the audit log. */
fun describeChanges(changes: List<PersonChange>): String =
    changes.joinToString("; ") { "${it.label}: ${it.from.ifBlank { "(blank)" }} → ${it.to.ifBlank { "(blank)" }}" }

private fun lastTen(m: String) = m.filter { it.isDigit() }.takeLast(10)

/** Why staff should check with the patient before saving, or "" when nothing needs a second look. */
fun editWarning(before: Person, after: Person): String = when {
    before.accountId.isNotBlank() && lastTen(before.mobile) != lastTen(after.mobile) ->
        "This patient uses the app and entered this mobile number themselves. Please check the new number with the patient before saving. Their app login (email) does not change."
    before.accountId.isNotBlank() && before.name.trim() != after.name.trim() ->
        "This patient uses the app and will see the corrected name there. Please check the spelling with the patient."
    else -> ""
}
