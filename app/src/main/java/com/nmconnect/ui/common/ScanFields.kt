package com.nmconnect.ui.common

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.nmconnect.data.Appointment
import com.nmconnect.data.PatientSource
import com.nmconnect.data.PetCategory
import com.nmconnect.data.ServiceCategory
import com.nmconnect.data.ServiceType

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
                com.nmconnect.ui.common.DialogFitsKeyboard()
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
class ScanForm(a: Appointment) {
    var diagnosis by mutableStateOf(a.diagnosis)
    var indication by mutableStateOf(a.indication.ifBlank { "" })
    var referrerName by mutableStateOf(a.referrerName)
    var referrerRank by mutableStateOf(a.referrerRank)
    var referrerSpeciality by mutableStateOf(a.referrerSpeciality)
    var previousScanId by mutableStateOf(a.previousScanId)
    var source by mutableStateOf(a.source)
    var priorityReason by mutableStateOf(a.priorityReason)
    var petCategory by mutableStateOf(a.petCategory)
    fun apply(a: Appointment) = a.copy(
        diagnosis = diagnosis.trim(), indication = indication.trim(), referrerName = referrerName.trim(),
        referrerRank = referrerRank.trim(), referrerSpeciality = referrerSpeciality.trim(), previousScanId = previousScanId.trim(),
        source = source, priorityReason = priorityReason.trim(), petCategory = petCategory,
    )
}

@Composable
fun ScanFields(f: ScanForm, type: ServiceType, askWhere: Boolean = true) {
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        if (type.category == ServiceCategory.PET) {
            Text("Category", style = MaterialTheme.typography.labelLarge)
            WrapChips(PetCategory.entries, PetCategory.entries.firstOrNull { it.name == f.petCategory }, { it.label }) {
                f.petCategory = if (f.petCategory == it.name) "" else it.name
            }
        }
        OutlinedTextField(f.diagnosis, { f.diagnosis = it }, label = { Text("Diagnosis") }, modifier = Modifier.fillMaxWidth())
        ComboField("Indication", f.indication, ReporterLists.indications(type)) { f.indication = it }
        OutlinedTextField(f.referrerName, { f.referrerName = com.nmconnect.data.Names.titleCase(it) }, label = { Text("Referring doctor") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            ComboField("Referrer rank", f.referrerRank, ReporterLists.referrerRanks, Modifier.weight(1f)) { f.referrerRank = it }
            OutlinedTextField(f.previousScanId, { f.previousScanId = it }, label = { Text("Previous scan ID") }, singleLine = true, modifier = Modifier.weight(1f))
        }
        ComboField("Referrer speciality", f.referrerSpeciality, ReporterLists.specialities) { f.referrerSpeciality = it }
        if (askWhere) {
            Text("Where is the patient?", style = MaterialTheme.typography.labelLarge)
            WrapChips(listOf(PatientSource.OPD, PatientSource.WARD, PatientSource.ICU), f.source, { it.label }) { f.source = it }
            OutlinedTextField(f.priorityReason, { f.priorityReason = it }, label = { Text("Priority reason (makes it Urgent)") }, modifier = Modifier.fillMaxWidth())
        }
    }
}

