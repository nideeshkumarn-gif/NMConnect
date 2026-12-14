package com.nmconnect.ui.common

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.nmconnect.data.Mobile
import com.nmconnect.data.Mobility
import com.nmconnect.data.Person
import com.nmconnect.data.PersonCategory
import com.nmconnect.data.Relation
import com.nmconnect.data.Sex

/** Editable copy of a [Person]; call [build] to get the result. */
class PersonFormState(initial: Person) {
    private val base = initial
    var name by mutableStateOf(initial.name)
    var sex by mutableStateOf(initial.sex)
    var age by mutableStateOf(if (initial.age > 0) initial.age.toString() else "")
    var mobility by mutableStateOf(initial.mobility)
    var category by mutableStateOf(initial.category)
    var servingName by mutableStateOf(initial.servingName)
    var servingRank by mutableStateOf(initial.servingRank)
    var relation by mutableStateOf(initial.relation)
    var mobile by mutableStateOf(initial.mobile)
    var hospitalId by mutableStateOf(initial.hospitalId)
    var serviceNumber by mutableStateOf(initial.serviceNumber)
    var unit by mutableStateOf(initial.unit)
    var residence by mutableStateOf(initial.residence)
    var travelTime by mutableStateOf(initial.travelTime)

    val isMilitary get() = category != PersonCategory.CIVIL

    val isValid: Boolean
        get() = name.isNotBlank() && (age.toIntOrNull() ?: -1) in 0..120 && age.isNotBlank() &&
            Mobile.problem(mobile).isEmpty() && (!isMilitary || servingName.isNotBlank())

    fun build(): Person = base.copy(
        name = name.trim(), sex = sex, age = age.toIntOrNull() ?: 0, mobility = mobility, category = category,
        servingName = if (isMilitary) servingName.trim() else "",
        servingRank = if (isMilitary) servingRank.trim() else "",
        relation = relation, mobile = Mobile.ten(mobile), hospitalId = hospitalId.trim(),
        serviceNumber = if (isMilitary) serviceNumber.trim() else "",
        unit = if (isMilitary) unit.trim() else "",
        residence = residence.trim(), travelTime = travelTime.trim(),
    )
}

@Composable
fun rememberPersonForm(initial: Person, key: Any? = initial.id): PersonFormState =
    androidx.compose.runtime.remember(key) { PersonFormState(initial) }

/**
 * Patient details asked by the department: name, sex, age, present condition, whether the patient is
 * serving / a veteran / civil, the name and rank of the serving person, relation to them, and mobile.
 */
@Composable
fun PersonFields(f: PersonFormState, askRelation: Boolean = true) {
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        OutlinedTextField(f.name, { f.name = it }, label = { Text("Patient's name") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            OutlinedTextField(f.age, { f.age = it.filter { c -> c.isDigit() }.take(3) }, label = { Text("Age") }, singleLine = true,
                modifier = Modifier.weight(1f), keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number))
            OutlinedTextField(f.mobile, { f.mobile = Mobile.typed(it) },
                label = { Text("Mobile (10 digits)") }, singleLine = true, modifier = Modifier.weight(2f),
                isError = Mobile.isBad(f.mobile),
                supportingText = { if (Mobile.isBad(f.mobile)) Text(Mobile.problem(f.mobile)) },
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number))
        }
        Label("Sex")
        ChoiceChips(Sex.entries, f.sex, { it.label }) { f.sex = it }
        Label("Present condition")
        ChoiceChips(Mobility.entries, f.mobility, { it.label }) { f.mobility = it }
        Label("Patient is")
        ChoiceChips(PersonCategory.entries, f.category, { it.label }) { f.category = it }
        if (f.isMilitary) {
            OutlinedTextField(f.servingName, { f.servingName = it }, label = { Text("Name of serving person / veteran") },
                modifier = Modifier.fillMaxWidth(), singleLine = true)
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                ComboField("Rank", f.servingRank, ReporterLists.ranks, Modifier.weight(1f)) { f.servingRank = it }
                OutlinedTextField(f.unit, { f.unit = it }, label = { Text("Unit") }, modifier = Modifier.weight(1f), singleLine = true)
            }
            if (askRelation) {
                Label("Patient's relation to them")
                ChoiceChips(Relation.entries, f.relation, { it.label }) { f.relation = it }
            }
        } else if (askRelation) {
            Label("Who is this patient to you?")
            ChoiceChips(Relation.entries, f.relation, { it.label }) { f.relation = it }
        }
        OutlinedTextField(f.hospitalId, { f.hospitalId = it }, label = { Text("Hospital ID / UHID (if you have one)") },
            modifier = Modifier.fillMaxWidth(), singleLine = true)
        Label("For visits from home (OPD)")
        OutlinedTextField(f.residence, { f.residence = it }, label = { Text("Where are you staying now? (town / area)") },
            modifier = Modifier.fillMaxWidth(), singleLine = true)
        OutlinedTextField(f.travelTime, { f.travelTime = it }, label = { Text("About how long to reach the hospital? (e.g. 2 h)") },
            modifier = Modifier.fillMaxWidth(), singleLine = true)
    }
}

@Composable
private fun Label(text: String) = Text(text, style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.onSurfaceVariant)
