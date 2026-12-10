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
import com.nmconnect.ui.common.InfoCard
import com.nmconnect.ui.common.Muted
import com.nmconnect.ui.common.OptionList
import com.nmconnect.ui.common.PersonFields
import com.nmconnect.ui.common.SearchPicker
import com.nmconnect.ui.common.SectionTitle
import com.nmconnect.ui.common.WrapChips
import com.nmconnect.ui.common.rememberPersonForm
import java.time.LocalDate
import java.time.LocalTime

/** Dropdown lists copied from the reporting apps, so the exported values match theirs exactly. */
object ReporterLists {
    val referrerRanks = listOf(
        "Maj", "Surg Lt Cdr", "Sqn Ldr", "Lt Col", "Surg Cdr", "Wg Cdr", "Col", "Surg Capt", "Gp Capt",
        "Brig", "Surg Cdre", "Air Cdre", "Maj Gen", "Surg Rear Adm", "AVM", "Lt Gen", "Surg Vice Adm", "Air Mshl", "Civ",
    )
    val specialities = listOf(
        "General Medicine", "Medical Oncology", "Radiation Oncology", "Surgical Oncology", "Haematology",
        "Pulmonary Medicine", "Cardiology", "Cardiothoracic & Vascular Surgery", "Medical Gastroenterology",
        "Surgical Gastroenterology / GI Surgery", "General Surgery", "Urology", "Nephrology", "Neurology",
        "Neurosurgery", "Endocrinology", "ENT / Head & Neck Surgery", "Oral & Maxillofacial Surgery",
        "Orthopaedics", "Plastic Surgery", "Gynaecology / Obstetrics", "Paediatrics", "Paediatric Surgery",
        "Dermatology", "Ophthalmology", "Rheumatology", "Infectious Diseases", "Critical Care / ICU",
        "Emergency Medicine", "Geriatric Medicine", "Psychiatry", "Radiology", "Pathology",
        "Family Medicine / General Practice", "Other",
    )
    private val petIndications = listOf(
        "Staging", "Restaging", "Response assessment", "Response assessment (interim)",
        "Response assessment (end of treatment)", "Suspected recurrence",
        "Unknown primary", "Under evaluation (suspected malignancy, diagnosis not proven)", "Surveillance",
        "Dementia work-up (Alzheimer's disease vs other)", "Mild cognitive impairment",
        "Frontotemporal dementia (suspected)", "Dementia with Lewy bodies (DLB) / parkinsonian syndrome",
        "Drug-resistant epilepsy (seizure focus localisation)", "Presurgical evaluation (epilepsy)",
        "Brain tumour: grading / biopsy target", "Brain tumour: recurrence vs radionecrosis",
        "Autoimmune / paraneoplastic encephalitis", "Encephalopathy (cause unknown)", "Movement disorder", "Other",
    )
    private val gammaIndications = listOf(
        "Metastatic work-up", "Staging", "Follow-up", "Response assessment", "Evaluation",
        "Pre-operative localisation", "Post-therapy", "Suspected recurrence",
        "Under evaluation (suspected disease, diagnosis not proven)", "Other",
    )
    fun indications(t: ServiceType) = if (t.category == ServiceCategory.PET) petIndications else gammaIndications
    val ranks = listOf(
        "Sep", "Sea II", "AC", "L/Nk", "Sea I", "LAC", "Nk", "LS", "Cpl", "L/Hav", "Hav", "PO", "Sgt",
        "Nb Sub", "CPO", "JWO", "Sub", "MCPO II", "WO", "Sub Maj", "MCPO I", "MWO",
        "Hony Lt", "Hony Sub Lt", "Hony Flg Offr", "Hony Capt", "Hony Lt (IN)", "Hony Flt Lt",
        "Lt", "Sub Lt", "Flg Offr", "Capt", "Lt (IN)", "Flt Lt",
        "Maj", "Lt Cdr", "Sqn Ldr", "Lt Col", "Cdr", "Wg Cdr", "Col", "Capt (IN)", "Gp Capt",
        "Brig", "Cdre", "Air Cdre", "Maj Gen", "Rear Adm", "AVM", "Lt Gen", "Vice Adm", "Air Mshl", "Civ",
    )
}

/** Which worklist columns would be blank for this patient. */
fun missingDetails(a: Appointment, p: Person?): List<String> {
    val out = mutableListOf<String>()
    if (p == null || p.id.isEmpty()) out += "patient details"
    else {
        if (p.age <= 0) out += "age"
        if (p.mobile.count { it.isDigit() } < 10) out += "mobile"
        if (p.category != PersonCategory.CIVIL) {
            if (p.serviceNumber.isBlank()) out += "service no"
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

/** A text box with a ▾ list to pick from (typing anything else is allowed too). */
@Composable
fun ComboField(label: String, value: String, options: List<String>, modifier: Modifier = Modifier.fillMaxWidth(), onChange: (String) -> Unit) {
    var open by remember { mutableStateOf(false) }
    OutlinedTextField(
        value, onChange, label = { Text(label) }, singleLine = true, modifier = modifier,
        trailingIcon = { TextButton(onClick = { open = true }) { Text("▾") } },
    )
    if (open) {
        var q by remember { mutableStateOf("") }
        AlertDialog(
            onDismissRequest = { open = false },
            title = { Text(label) },
            text = {
                Column {
                    OutlinedTextField(q, { q = it }, placeholder = { Text("Search") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    LazyColumn(Modifier.padding(top = 8.dp).height(360.dp)) {
                        val shown = options.filter { q.isBlank() || it.contains(q, true) }
                        items(shown.size) { i ->
                            Text(shown[i], modifier = Modifier.fillMaxWidth().clickable { onChange(shown[i]); open = false }.padding(vertical = 12.dp),
                                fontWeight = if (shown[i] == value) FontWeight.SemiBold else FontWeight.Normal)
                        }
                    }
                }
            },
            confirmButton = { TextButton(onClick = { open = false }) { Text("Close") } },
        )
    }
}

/** Editable copy of the scan details on an appointment. */
private class ScanForm(a: Appointment) {
    var diagnosis by mutableStateOf(a.diagnosis)
    var indication by mutableStateOf(a.indication.ifBlank { "" })
    var referrerName by mutableStateOf(a.referrerName)
    var referrerRank by mutableStateOf(a.referrerRank)
    var referrerSpeciality by mutableStateOf(a.referrerSpeciality)
    var previousScanId by mutableStateOf(a.previousScanId)
    var source by mutableStateOf(a.source)
    var priorityReason by mutableStateOf(a.priorityReason)
    fun apply(a: Appointment) = a.copy(
        diagnosis = diagnosis.trim(), indication = indication.trim(), referrerName = referrerName.trim(),
        referrerRank = referrerRank.trim(), referrerSpeciality = referrerSpeciality.trim(), previousScanId = previousScanId.trim(),
        source = source, priorityReason = priorityReason.trim(),
    )
}

@Composable
private fun ScanFields(f: ScanForm, type: ServiceType) {
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        OutlinedTextField(f.diagnosis, { f.diagnosis = it }, label = { Text("Diagnosis") }, modifier = Modifier.fillMaxWidth())
        ComboField("Indication", f.indication, ReporterLists.indications(type)) { f.indication = it }
        OutlinedTextField(f.referrerName, { f.referrerName = it }, label = { Text("Referring doctor") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            ComboField("Referrer rank", f.referrerRank, ReporterLists.referrerRanks, Modifier.weight(1f)) { f.referrerRank = it }
            OutlinedTextField(f.previousScanId, { f.previousScanId = it }, label = { Text("Previous scan ID") }, singleLine = true, modifier = Modifier.weight(1f))
        }
        ComboField("Referrer speciality", f.referrerSpeciality, ReporterLists.specialities) { f.referrerSpeciality = it }
        Text("Where is the patient?", style = MaterialTheme.typography.labelLarge)
        WrapChips(listOf(PatientSource.OPD, PatientSource.WARD, PatientSource.ICU), f.source, { it.label }) { f.source = it }
        OutlinedTextField(f.priorityReason, { f.priorityReason = it }, label = { Text("Priority reason (makes it Urgent)") }, modifier = Modifier.fillMaxWidth())
    }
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
    val pf = rememberPersonForm(existing ?: Person(name = a.patientName, accountId = a.patientId), key = id + (existing?.id ?: ""))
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
        item {
            Button(
                enabled = !busy && pf.name.isNotBlank(),
                onClick = { vm.saveScanDetails(sf.apply(a), pf.build()) { nav.popBackStack() } },
                modifier = Modifier.fillMaxWidth(),
            ) { Text("Save details") }
        }
    }
}

/** Add a patient for a scan by hand: an existing patient's profile, or someone without the app. */
@Composable
fun AddScanPatientScreen(vm: AppViewModel, nav: NavHostController, padding: PaddingValues, typeName: String, epochDay: Long) {
    val people by vm.people.collectAsStateWithLifecycle()
    val busy by vm.busy.collectAsStateWithLifecycle()
    var type by rememberSaveable { mutableStateOf(ServiceType.entries.firstOrNull { it.name == typeName } ?: ServiceType.PET_CT_FDG) }
    val day = if (epochDay > 0) LocalDate.ofEpochDay(epochDay) else null
    var existingId by rememberSaveable { mutableStateOf<String?>(null) }
    var isNew by rememberSaveable { mutableStateOf(true) }
    var time by remember { mutableStateOf<LocalTime?>(null) }
    val existing = people.firstOrNull { it.id == existingId }
    val pf = rememberPersonForm(Person(), key = "new")
    val sf = remember { ScanForm(Appointment()) }
    LazyColumn(Modifier.padding(padding), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        item {
            InfoCard {
                Text(if (day != null) "For ${Dates.date(Dates.millis(day))}" else "Added to the waiting list", fontWeight = FontWeight.SemiBold)
                Muted("Patients without the app get no messages; please tell them the date by phone.")
            }
        }
        item { SectionTitle("Scan") }
        item {
            val scans = ServiceType.entries.filter { it.category == ServiceCategory.PET || it.category == ServiceCategory.GAMMA }
            SearchPicker("Choose a scan", scans, type, { it.label }) { type = it }
        }
        if (day != null) {
            item { Text("Time", style = MaterialTheme.typography.labelLarge) }
            item { WrapChips(Dates.slots, time, { Dates.slotLabel(it) }) { time = it } }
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
        item { SectionTitle("Scan details") }
        item { ScanFields(sf, type) }
        item {
            val t = time
            val person = if (isNew) pf.build() else existing
            val ready = person != null && person.name.isNotBlank() && (day == null || t != null)
            Button(
                enabled = !busy && ready,
                onClick = {
                    if (person != null) vm.addScanPatient(
                        person,
                        sf.apply(Appointment(type = type, dateTime = if (day != null && t != null) Dates.millis(day, t) else 0L)),
                    ) { nav.popBackStack() }
                },
                modifier = Modifier.fillMaxWidth(),
            ) { Text(if (day != null) "Add to this day" else "Add to waiting list") }
            if (day != null && t == null) Muted("Choose a time.")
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
