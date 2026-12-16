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
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.nmconnect.data.Mobile
import com.nmconnect.data.Mobility
import com.nmconnect.data.Names
import com.nmconnect.data.Person
import com.nmconnect.data.PersonCategory
import com.nmconnect.data.Relation
import com.nmconnect.data.Sex

/**
 * Editable copy of a [Person]; call [build] to get the result. With [strict] (patients filling their own details) the
 * name, age, mobile and serving person's name are needed; staff only need the name. [check] marks what is missing in red.
 */
class PersonFormState(initial: Person, val strict: Boolean = true) {
    private val base = initial
    var name by mutableStateOf(initial.name)
        private set
    var sex by mutableStateOf(initial.sex)
    var age by mutableStateOf(if (initial.age > 0) initial.age.toString() else "")
    var mobility by mutableStateOf(initial.mobility)
    var category by mutableStateOf(initial.category)
        private set
    var servingName by mutableStateOf(initial.servingName)
    var servingRank by mutableStateOf(initial.servingRank)
    var relation by mutableStateOf(initial.relation)
        private set
    var mobile by mutableStateOf(initial.mobile)
    var hospitalId by mutableStateOf(initial.hospitalId)
    var serviceNumber by mutableStateOf(initial.serviceNumber)
    var unit by mutableStateOf(initial.unit)
    var residence by mutableStateOf(initial.residence)
    var travelTime by mutableStateOf(initial.travelTime)

    /** Set after a save was tried with something missing: the missing boxes then show in red. */
    var showMissing by mutableStateOf(false)

    val isMilitary get() = category != PersonCategory.CIVIL

    /** The patient is the serving person / veteran, so their name is also the serving person's name. */
    val nameIsServingName get() = isMilitary && relation == Relation.SELF

    val nameMissing get() = name.isBlank()
    val ageMissing get() = strict && (age.isBlank() || (age.toIntOrNull() ?: -1) !in 0..120)
    val mobileMissing get() = strict && Mobile.problem(mobile).isNotEmpty()
    val servingNameMissing get() = strict && isMilitary && !nameIsServingName && servingName.isBlank()

    val isValid: Boolean get() = !nameMissing && !ageMissing && !mobileMissing && !servingNameMissing

    /** True when the details can be saved; otherwise turns on the red marks for the missing boxes. */
    fun check(): Boolean {
        showMissing = !isValid
        return isValid
    }

    /** Typed names get a capital first letter on each word, the rest small. */
    fun typeName(typed: String) {
        name = Names.titleCase(typed)
        if (nameIsServingName) servingName = name
    }

    fun typeServingName(typed: String) {
        servingName = Names.titleCase(typed)
    }

    /** Choosing the relation also fills in the sex where it follows (son, father, daughter, mother...). */
    fun pickRelation(r: Relation) {
        relation = r
        Names.sexFor(r, category)?.let { sex = it }
        if (nameIsServingName) servingName = name
    }

    fun pickCategory(c: PersonCategory) {
        category = c
        if (nameIsServingName) servingName = name
    }

    fun build(): Person = base.copy(
        name = name.trim(), sex = sex, age = age.toIntOrNull() ?: 0, mobility = mobility, category = category,
        servingName = when {
            nameIsServingName -> name.trim()
            isMilitary -> servingName.trim()
            else -> ""
        },
        servingRank = if (isMilitary) servingRank.trim() else "",
        relation = relation, mobile = Mobile.ten(mobile), hospitalId = hospitalId.trim(),
        serviceNumber = if (isMilitary) serviceNumber.trim() else "",
        unit = if (isMilitary) unit.trim() else "",
        residence = residence.trim(), travelTime = travelTime.trim(),
    )
}

@Composable
fun rememberPersonForm(initial: Person, key: Any? = initial.id, strict: Boolean = true): PersonFormState =
    androidx.compose.runtime.remember(key) { PersonFormState(initial, strict) }

/** The line asking to fill in the red boxes, shown under a Save button after a save was tried with something missing. */
const val FILL_RED_BOXES = "Please fill in the boxes marked in red."

/** Shown when Create my account or Get started is pressed before the privacy box is ticked. */
const val TICK_TO_AGREE = "Please read the privacy note and tick the box to agree."

/**
 * Patient details asked by the department. The order follows how people answer: whether the patient is serving /
 * a veteran / civil, their relation (which fills in the sex, and for Self copies the name to the serving person's
 * name), the patient's name, the serving person's name and rank, then age, mobile, sex and present condition.
 */
@Composable
fun PersonFields(f: PersonFormState, askRelation: Boolean = true) {
    val red = f.showMissing
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Label("Patient is")
        ChoiceChips(PersonCategory.entries, f.category, { it.label }) { f.pickCategory(it) }
        if (askRelation) {
            Label(if (f.isMilitary) "Patient's relation to the serving person / veteran" else "Who is this patient to you?")
            ChoiceChips(Relation.entries, f.relation, { it.label }) { f.pickRelation(it) }
        }
        OutlinedTextField(f.name, { f.typeName(it) }, label = { Text("Patient's name") }, modifier = Modifier.fillMaxWidth(), singleLine = true,
            isError = red && f.nameMissing, supportingText = if (red && f.nameMissing) { { Text("Please enter the patient's name.") } } else null,
            keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Words))
        if (f.isMilitary) {
            if (f.nameIsServingName) Text(
                "The patient is the serving person / veteran, so the same name is used.",
                style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
            ) else OutlinedTextField(f.servingName, { f.typeServingName(it) }, label = { Text("Name of serving person / veteran") },
                modifier = Modifier.fillMaxWidth(), singleLine = true,
                isError = red && f.servingNameMissing,
                supportingText = if (red && f.servingNameMissing) { { Text("Please enter the serving person's name.") } } else null,
                keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Words))
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                ComboField("Rank", f.servingRank, ReporterLists.ranks, Modifier.weight(1f)) { f.servingRank = it }
                OutlinedTextField(f.unit, { f.unit = it }, label = { Text("Unit") }, modifier = Modifier.weight(1f), singleLine = true)
            }
        }
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            OutlinedTextField(f.age, { f.age = it.filter { c -> c.isDigit() }.take(3) }, label = { Text("Age") }, singleLine = true,
                modifier = Modifier.weight(1f), keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                isError = red && f.ageMissing)
            val mobileRed = Mobile.isBad(f.mobile) || (red && f.mobileMissing)
            OutlinedTextField(f.mobile, { f.mobile = Mobile.typed(it) },
                label = { Text("Mobile (10 digits)") }, singleLine = true, modifier = Modifier.weight(2f),
                isError = mobileRed,
                supportingText = if (mobileRed) { { Text(Mobile.problem(f.mobile)) } } else null,
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number))
        }
        if (red && f.ageMissing) Text("Please enter the age in years.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.error)
        Label("Sex")
        ChoiceChips(Sex.entries, f.sex, { it.label }) { f.sex = it }
        Label("Present condition")
        ChoiceChips(Mobility.entries, f.mobility, { it.label }) { f.mobility = it }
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
