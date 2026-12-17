package com.nmconnect.ui.staff

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.NavHostController
import com.nmconnect.data.Appointment
import com.nmconnect.data.Dates
import com.nmconnect.data.PatientSource
import com.nmconnect.data.Person
import com.nmconnect.data.PersonCategory
import com.nmconnect.data.ServiceCategory
import com.nmconnect.data.ServiceType
import com.nmconnect.ui.AppViewModel
import com.nmconnect.ui.common.ComboField
import com.nmconnect.ui.common.InfoCard
import com.nmconnect.ui.common.ReporterLists
import com.nmconnect.ui.common.ScanFields
import com.nmconnect.ui.common.ScanForm
import com.nmconnect.ui.common.Muted
import com.nmconnect.ui.common.OptionList
import com.nmconnect.ui.common.PersonFields
import com.nmconnect.ui.common.SearchPicker
import com.nmconnect.ui.common.SectionTitle
import com.nmconnect.ui.common.WrapChips
import com.nmconnect.ui.common.rememberPersonForm
import java.time.LocalDate
import java.time.LocalTime

/** Which worklist columns would be blank for this patient. */
fun missingDetails(a: Appointment, p: Person?): List<String> {
    val out = mutableListOf<String>()
    if (p == null || p.id.isEmpty()) out += "patient details"
    else {
        if (p.age <= 0) out += "age"
        if (p.mobile.count { it.isDigit() } < 10) out += "mobile"
        if (p.category != PersonCategory.CIVIL) {
            if (p.servingName.isBlank()) out += "ser/vet name"
            if (p.servingRank.isBlank()) out += "rank"
            if (p.unit.isBlank()) out += "unit"
        }
    }
    if (a.diagnosis.isBlank()) out += "diagnosis"
    if (a.indication.isBlank() && a.priorityReason.isBlank()) out += "indication"
    if (a.referrerName.isBlank()) out += "referring doctor"
    if (a.referrerSpeciality.isBlank()) out += "speciality"
    return out
}

/** Staff fill in missing patient and scan details so the exported worklist is complete. */
@Composable
fun ScanDetailsScreen(vm: AppViewModel, nav: NavHostController, padding: PaddingValues, id: String) {
    val appts by vm.appointments.collectAsStateWithLifecycle()
    val people by vm.people.collectAsStateWithLifecycle()
    val busy by vm.busy.collectAsStateWithLifecycle()
    val a = appts.firstOrNull { it.id == id }
    if (a == null) { Muted("Loading…"); return }
    val existing = people.firstOrNull { it.id == a.personId && a.personId.isNotEmpty() }
    val pf = rememberPersonForm(existing ?: Person(name = a.patientName, accountId = a.patientId), key = id + (existing?.id ?: ""), strict = false)
    val sf = remember(id) { ScanForm(a) }
    LazyColumn(Modifier.padding(padding), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        item {
            InfoCard {
                Text("${a.type.label} · ${if (a.isPlanned) Dates.dateTime(a.dateTime) else "not planned yet"}", fontWeight = FontWeight.SemiBold)
                val missing = missingDetails(sf.apply(a), pf.build().copy(id = existing?.id ?: "x"))
                if (missing.isEmpty()) Muted("Everything the reporting apps need is filled in.")
                else Text("Still missing: ${missing.joinToString()}", color = MaterialTheme.colorScheme.error)
            }
        }
        item { SectionTitle("Patient") }
        item { PersonFields(pf) }
        item { SectionTitle("Scan details") }
        item { ScanFields(sf, a.type) }
        item { SectionTitle("Requisition form") }
        item { RequisitionCard(vm, a, busy) }
        item {
            Button(
                enabled = !busy,
                onClick = { if (pf.check()) vm.saveScanDetails(sf.apply(a), pf.build()) { nav.popBackStack() } },
                modifier = Modifier.fillMaxWidth(),
            ) { Text("Save details") }
            if (pf.showMissing && !pf.isValid) Text(com.nmconnect.ui.common.FILL_RED_BOXES, color = MaterialTheme.colorScheme.error)
        }
    }
}

/**
 * Staff correct a patient's details after they were added (typos in name, mobile, age, sex...). Shows what will change;
 * a patient who uses the app gets an extra check first. Every change goes to the audit log.
 */
@Composable
fun EditPersonScreen(vm: AppViewModel, nav: NavHostController, padding: PaddingValues, id: String) {
    val people by vm.people.collectAsStateWithLifecycle()
    val busy by vm.busy.collectAsStateWithLifecycle()
    val before = people.firstOrNull { it.id == id && id.isNotEmpty() }
    if (before == null) { Muted("Loading…"); return }
    val pf = rememberPersonForm(before, key = "edit$id", strict = false)
    val after = pf.build()
    val changes = com.nmconnect.data.personChanges(before, after)
    var confirm by remember { mutableStateOf("") }
    val me by vm.user.collectAsStateWithLifecycle()
    var deletePlan by remember { mutableStateOf<com.nmconnect.data.DeletePlan?>(null) }
    val save = { vm.editPersonByStaff(before, after) { nav.popBackStack() } }
    LazyColumn(Modifier.padding(padding), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        item {
            InfoCard {
                Text(before.name, fontWeight = FontWeight.SemiBold)
                Muted(
                    when {
                        before.accountId.isNotBlank() -> "This patient uses the app and sees these details there. "
                        before.addedByStaff -> "Added at reception, not on the app yet. "
                        else -> ""
                    } + "A corrected name also shows on their scans and reports. Every change is written to the access log.",
                )
            }
        }
        item { PersonFields(pf, askRelation = true) }
        item {
            InfoCard {
                if (changes.isEmpty()) Muted("No changes yet.")
                else {
                    Text("${changes.size} change" + (if (changes.size == 1) "" else "s") + ":", fontWeight = FontWeight.SemiBold)
                    changes.forEach { Text("${it.label}: ${it.from.ifBlank { "blank" }} → ${it.to.ifBlank { "blank" }}") }
                }
            }
        }
        item {
            Button(
                enabled = !busy && changes.isNotEmpty(),
                onClick = {
                    if (!pf.check()) return@Button
                    val w = com.nmconnect.data.editWarning(before, after)
                    if (w.isNotEmpty()) confirm = w else save()
                },
                modifier = Modifier.fillMaxWidth(),
            ) { Text("Save changes") }
            if (pf.showMissing && !pf.isValid) Text(com.nmconnect.ui.common.FILL_RED_BOXES, color = MaterialTheme.colorScheme.error)
        }
        if (me?.admin == true) item {
            // Admin only: remove a patient made while testing, with everything that belongs to them.
            androidx.compose.material3.OutlinedButton(
                enabled = !busy, onClick = { vm.planDeletePerson(before) { deletePlan = it } }, modifier = Modifier.fillMaxWidth(),
                colors = androidx.compose.material3.ButtonDefaults.outlinedButtonColors(contentColor = MaterialTheme.colorScheme.error),
            ) { Text("Delete test patient (Admin)") }
        }
    }
    deletePlan?.let { plan -> DeletePersonDialog(plan, busy, onClose = { deletePlan = null }) { vm.deletePerson(plan) { deletePlan = null; nav.popBackStack() } } }
    if (confirm.isNotEmpty()) AlertDialog(
        onDismissRequest = { confirm = "" },
        title = { Text("Save changes to ${before.name}?") },
        text = { Text(confirm) },
        confirmButton = { Button(enabled = !busy, onClick = { confirm = ""; save() }) { Text("Checked, save") } },
        dismissButton = { TextButton(onClick = { confirm = "" }) { Text("Cancel") } },
    )
}

/** Shows what Delete test patient will remove; the Admin types the patient's name to confirm. */
@Composable
private fun DeletePersonDialog(plan: com.nmconnect.data.DeletePlan, busy: Boolean, onClose: () -> Unit, onDelete: () -> Unit) {
    var typed by remember { mutableStateOf("") }
    AlertDialog(
        onDismissRequest = onClose,
        title = { Text("Delete test patient: ${plan.name}") },
        text = {
            com.nmconnect.ui.common.DialogFitsKeyboard()
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text("Only for patients made while testing. It can't be undone; correct real patients with Save changes instead.")
                Text("This will remove:", fontWeight = FontWeight.SemiBold)
                com.nmconnect.data.PersonDelete.describe(plan).forEach { Text("• $it") }
                if (plan.otherProfiles.isNotEmpty()) Muted("Their app account stays, because it also holds ${plan.otherProfiles.joinToString(", ")}.")
                if (plan.accountUid.isNotBlank()) Muted(
                    "Their app login stays in Firebase until you remove it: Firebase console, Authentication, find " +
                        "${plan.accountEmail.ifBlank { "the account" }}, then Delete account.",
                )
                OutlinedTextField(typed, { typed = it }, label = { Text("Type ${plan.name} to confirm") }, singleLine = true, modifier = Modifier.fillMaxWidth())
            }
        },
        confirmButton = {
            Button(
                enabled = !busy && com.nmconnect.data.PersonDelete.nameMatches(typed, plan.name), onClick = onDelete,
                colors = androidx.compose.material3.ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.error),
            ) { Text("Delete for good") }
        },
        dismissButton = { TextButton(onClick = onClose) { Text("Cancel") } },
    )
}

/**
 * The requisition form of a scan request that is already on the list, for example one added on the web dashboard
 * without a form: open it, or add one (or a clearer copy) from the phone. Saved straight away with its own button,
 * so staff need not fill in the other details first.
 */
@Composable
private fun RequisitionCard(vm: AppViewModel, a: Appointment, busy: Boolean) {
    val context = androidx.compose.ui.platform.LocalContext.current
    var form by rememberSaveable(a.id) { mutableStateOf<String?>(null) }
    val hasForm = a.requisitionUrl.isNotBlank()
    InfoCard {
        if (hasForm) Row(verticalAlignment = Alignment.CenterVertically) {
            Text("✓ Form on file" + if (a.requisitionName.isNotBlank()) ": ${a.requisitionName}" else "",
                fontWeight = FontWeight.SemiBold, modifier = Modifier.weight(1f))
            TextButton(onClick = { vm.openFile(context, a.requisitionUrl) }) { Text("Open") }
        } else Muted("No requisition form yet.")
        val f = form
        if (f == null) {
            Muted(
                (if (hasForm) "To replace it with a clearer copy, take" else "Take") +
                    " a photo or choose one, then crop it to the page. PDF also works.",
            )
            com.nmconnect.ui.common.AttachButtons(enabled = !busy) { form = it.toString() }
        } else {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(if (hasForm) "New form ready" else "Form ready", fontWeight = FontWeight.SemiBold, modifier = Modifier.weight(1f))
                TextButton(onClick = { previewRequisition(context, android.net.Uri.parse(f)) }) { Text("View") }
                TextButton(enabled = !busy, onClick = { form = null }) { Text("Remove") }
            }
            Button(
                enabled = !busy,
                onClick = { vm.attachRequisition(context, a, android.net.Uri.parse(f)) { form = null } },
                modifier = Modifier.fillMaxWidth(),
            ) { Text(if (hasForm) "Save as the new form" else "Save the form") }
        }
    }
}

/** Opens the attached form in the phone's viewer, to check it is readable before saving. */
private fun previewRequisition(context: android.content.Context, uri: android.net.Uri) {
    com.nmconnect.ui.common.Files.read(context, uri).onSuccess { f -> runCatching { com.nmconnect.ui.common.Files.open(context, f) } }
}

/** Add a patient for a scan by hand: an existing patient's profile, or someone without the app. */
@Composable
fun AddScanPatientScreen(vm: AppViewModel, nav: NavHostController, padding: PaddingValues, typeName: String, epochDay: Long) {
    val people by vm.people.collectAsStateWithLifecycle()
    val busy by vm.busy.collectAsStateWithLifecycle()
    var type by rememberSaveable { mutableStateOf(ServiceType.entries.firstOrNull { it.name == typeName } ?: ServiceType.PET_CT_FDG) }
    val fixedDay = if (epochDay > 0) LocalDate.ofEpochDay(epochDay) else null
    // From the Patients tab (reception): the scan is optional, and so is the date.
    val reception = typeName == "RECEPTION"
    var withScan by rememberSaveable { mutableStateOf(true) }
    var pickedDay by remember { mutableStateOf<LocalDate?>(null) }
    val day = fixedDay ?: pickedDay
    var existingId by rememberSaveable { mutableStateOf<String?>(null) }
    var isNew by rememberSaveable { mutableStateOf(true) }
    var time by remember { mutableStateOf<LocalTime?>(null) }
    var form by rememberSaveable { mutableStateOf<String?>(null) }
    val context = androidx.compose.ui.platform.LocalContext.current
    val existing = people.firstOrNull { it.id == existingId }
    val pf = rememberPersonForm(Person(), key = "new", strict = false)
    var tried by remember { mutableStateOf(false) }
    val sf = remember { ScanForm(Appointment()) }
    LazyColumn(Modifier.padding(padding), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        item {
            InfoCard {
                Text(
                    when {
                        fixedDay != null -> "For ${Dates.date(Dates.millis(fixedDay))}"
                        reception -> "Add a patient at reception"
                        else -> "Added to the waiting list"
                    },
                    fontWeight = FontWeight.SemiBold,
                )
                if (reception) Muted("Choose a scan to put them on the unplanned list. The date can be given now or later on the planning calendar.")
                Muted("Patients without the app get no messages; please tell them the date by phone.")
            }
        }
        if (reception) item { OptionList(listOf(true, false), withScan, { if (it) "Register for a scan" else "Just register, no scan yet" }) { withScan = it } }
        if (withScan) {
            item { SectionTitle("Scan") }
            item {
                val scans = ServiceType.entries.filter { it.category == ServiceCategory.PET || it.category == ServiceCategory.GAMMA }
                SearchPicker("Choose a scan", scans, type, { it.label }, { it.group.ifEmpty { it.category.label } }, { it.keywords }) { type = it }
            }
            if (fixedDay == null) {
                item { com.nmconnect.ui.common.DateField("Date (optional)", pickedDay, { pickedDay = it }, selectable = { !it.isBefore(Dates.today()) }) }
                if (pickedDay != null) item { TextButton(onClick = { pickedDay = null; time = null }) { Text("Clear date (keep as unplanned)") } }
                else item {
                    Row(verticalAlignment = Alignment.CenterVertically) { PlanDot(PlanColors.unplanned); Muted("Will show as unplanned until a date is given.") }
                }
            }
            if (day != null) {
                item { Text("Time", style = MaterialTheme.typography.labelLarge) }
                item { com.nmconnect.ui.common.TimeChoice(time) { time = it } }
            }
        }
        item { SectionTitle("Patient") }
        item { OptionList(listOf(true, false), isNew, { if (it) "New patient (no app account)" else "Patient already in NMConnect" }) { isNew = it } }
        if (isNew) {
            item { PersonFields(pf, askRelation = true) }
        } else {
            item {
                SearchPicker("Find the patient", people.filter { it.id.isNotEmpty() }, existing,
                    { it.name + (it.mobile.takeIf { m -> m.isNotBlank() }?.let { m -> " · $m" } ?: "") + (servingLine(it)?.let { s -> " · $s" } ?: "") }) { existingId = it.id }
            }
            existing?.let { p -> item { Muted("${p.sex.label}, ${p.age} y" + (servingLine(p)?.let { " · $it" } ?: "")) } }
        }
        if (withScan) {
            item { SectionTitle("Scan details") }
            item { ScanFields(sf, type) }
            item { SectionTitle("Requisition form (optional)") }
            item {
                InfoCard {
                    Muted("Take a photo or choose one, then crop it to the page. PDF also works.")
                    com.nmconnect.ui.common.AttachButtons(enabled = !busy) { form = it.toString() }
                    form?.let { f ->
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text("✓ Form attached", fontWeight = FontWeight.SemiBold, modifier = Modifier.weight(1f))
                            TextButton(onClick = { previewRequisition(context, android.net.Uri.parse(f)) }) { Text("View") }
                            TextButton(onClick = { form = null }) { Text("Remove") }
                        }
                    }
                }
            }
        }
        item {
            val t = time
            val person = if (isNew) pf.build() else existing
            val needTime = withScan && day != null && t == null
            Button(
                enabled = !busy,
                onClick = {
                    tried = true
                    val formOk = if (isNew) pf.check() else existing != null
                    if (person == null || !formOk || needTime) return@Button
                    if (!withScan) {
                        if (person.id.isBlank()) vm.addPersonByStaff(person) { nav.popBackStack() } else nav.popBackStack()
                    } else vm.addScanPatient(
                        context, person,
                        sf.apply(Appointment(type = type, dateTime = if (day != null && t != null) Dates.millis(day, t) else 0L)),
                        form?.let { android.net.Uri.parse(it) },
                    ) { nav.popBackStack() }
                },
                modifier = Modifier.fillMaxWidth(),
            ) { Text(when { !withScan -> "Save patient"; day != null -> "Add to ${Dates.date(Dates.millis(day))}"; else -> "Add as unplanned" }) }
            if (tried) {
                val problems = listOfNotNull(
                    com.nmconnect.ui.common.FILL_RED_BOXES.takeIf { isNew && pf.showMissing && !pf.isValid },
                    "Please choose the patient.".takeIf { !isNew && existing == null },
                    "Please choose a time.".takeIf { needTime },
                )
                problems.forEach { Text(it, color = MaterialTheme.colorScheme.error) }
            } else if (needTime) Muted("Choose a time.")
        }
    }
}

/** "3 / 6" with a bar; red when over capacity. Shows just the count when no capacity is set. */
@Composable
fun CapacityBar(booked: Int, capacity: Int, modifier: Modifier = Modifier.fillMaxWidth()) {
    val over = capacity in 1 until booked
    val color = when {
        over -> MaterialTheme.colorScheme.error
        capacity in 1..booked -> MaterialTheme.colorScheme.tertiary
        else -> MaterialTheme.colorScheme.primary
    }
    Column(modifier, verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(if (capacity > 0) "$booked / $capacity booked" else "$booked booked (no limit set)", color = color, fontWeight = FontWeight.SemiBold,
                modifier = Modifier.weight(1f))
            if (over) Text("Over by ${booked - capacity}", color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.labelMedium)
            else if (capacity > 0 && booked == capacity) Text("Full", color = color, style = MaterialTheme.typography.labelMedium)
            else if (capacity > 0) Text("${capacity - booked} free", style = MaterialTheme.typography.labelMedium)
        }
        if (capacity > 0) LinearProgressIndicator(
            progress = { (booked.toFloat() / capacity).coerceAtMost(1f) },
            modifier = Modifier.fillMaxWidth().height(8.dp), color = color,
            trackColor = MaterialTheme.colorScheme.surfaceContainerHighest,
        )
    }
}
