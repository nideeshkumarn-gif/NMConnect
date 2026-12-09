package com.nmconnect.ui.patient

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.NavHostController
import com.nmconnect.data.CycleStatus
import com.nmconnect.data.Dates
import com.nmconnect.data.DocKind
import com.nmconnect.data.RadiationSafety
import com.nmconnect.data.PrepGuide
import com.nmconnect.ui.AppViewModel
import com.nmconnect.ui.common.Bullets
import com.nmconnect.ui.common.ChoiceChips
import com.nmconnect.ui.common.DateField
import com.nmconnect.ui.common.InfoCard
import com.nmconnect.ui.common.Muted
import com.nmconnect.ui.common.SectionTitle
import com.nmconnect.ui.common.displayName
import com.nmconnect.ui.common.emptyState
import java.time.LocalDate

@Composable
private fun Screen(padding: PaddingValues, content: LazyListScope.() -> Unit) {
    LazyColumn(
        modifier = Modifier.padding(padding),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
        content = content,
    )
}

// ---------------- Teleconsultation ----------------

@Composable
internal fun ConsultsScreen(vm: AppViewModel, nav: NavHostController, padding: PaddingValues) {
    val consults by vm.consults.collectAsStateWithLifecycle()
    val user by vm.user.collectAsStateWithLifecycle()
    val (open, closed) = consults.partition { it.isOpen }
    Screen(padding) {
        item {
            InfoCard(highlight = true) {
                Text("Ask a doctor from home", style = MaterialTheme.typography.titleMedium)
                Muted("Live far away? Send your latest reports and your question. Your doctor replies here with messages, voice notes and, if needed, investigations or medicines. Only you and that doctor can see the conversation.")
                Button(onClick = { nav.navigate("newconsult") }) { Text("Start a teleconsultation") }
            }
        }
        item { SectionTitle("Open") }
        emptyState(open.isEmpty(), "No open teleconsultations.")
        items(open, key = { it.id }) { c ->
            val waitingForYou = c.lastMessageBy.isNotBlank() && c.lastMessageBy != user?.uid
            InfoCard(highlight = waitingForYou, onClick = { nav.navigate("consult/${c.id}") }) {
                Text(c.doctorName, style = MaterialTheme.typography.titleMedium)
                Muted("For ${c.patientName} · started ${Dates.date(c.createdAt)}")
                Text((if (waitingForYou) "New: " else "You: ") + c.lastMessagePreview, fontWeight = if (waitingForYou) FontWeight.SemiBold else FontWeight.Normal)
            }
        }
        if (closed.isNotEmpty()) {
            item { SectionTitle("Earlier") }
            items(closed, key = { it.id }) { c ->
                InfoCard(onClick = { nav.navigate("consult/${c.id}") }) {
                    Text(c.doctorName)
                    Muted(if (c.movedToDoctorName.isNotBlank()) "Moved to ${c.movedToDoctorName}" else "Closed ${Dates.date(c.closedAt)} · tap to read the advice again")
                }
            }
        }
    }
}

@Composable
internal fun NewConsultScreen(vm: AppViewModel, nav: NavHostController, padding: PaddingValues) {
    val context = LocalContext.current
    val people by vm.people.collectAsStateWithLifecycle()
    val doctors by vm.doctors.collectAsStateWithLifecycle()
    val holidays by vm.holidays.collectAsStateWithLifecycle()
    val busy by vm.busy.collectAsStateWithLifecycle()
    var personId by rememberSaveable { mutableStateOf<String?>(null) }
    var doctorId by rememberSaveable { mutableStateOf<String?>(null) }
    var date by remember { mutableStateOf<LocalDate?>(null) }
    var question by rememberSaveable { mutableStateOf("") }
    val files = remember { mutableStateListOf<android.net.Uri>() }
    val picker = rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { if (it != null && files.size < 5) files.add(it) }
    val person = people.firstOrNull { it.id == personId } ?: people.firstOrNull()
    val available = doctors.filter { it.canTeleconsult }
    val doctor = available.firstOrNull { it.id == doctorId }
    val holidayDates = holidays.map { Dates.toLocalDate(it.date) }.toSet()
    val dayNames = listOf("Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun")

    Screen(padding) {
        item { SectionTitle("Who is this for?") }
        item { ChoiceChips(people, person, { it.name }) { personId = it.id } }
        item { SectionTitle("Which doctor?") }
        if (available.isEmpty()) item { Muted("Teleconsultation isn't available just yet. Please call us, or book an OPD visit.") }
        items(available, key = { it.id }) { d ->
            InfoCard(highlight = d.id == doctorId, onClick = { doctorId = d.id; date = null }) {
                Text(d.name, style = MaterialTheme.typography.titleMedium)
                Muted(listOf(d.designation, "Replies on " + d.opdDays.sorted().joinToString { dayNames[it - 1] }).filter { it.isNotBlank() }.joinToString(" · "))
                if (!d.availableToday) Muted("Not in today" + if (d.note.isNotBlank()) ": ${d.note}" else "")
            }
        }
        if (doctor != null) {
            item {
                DateField("Day for the consultation", date, { date = it }, selectable = { day ->
                    !day.isBefore(Dates.today()) && day.dayOfWeek.value in doctor.opdDays && day !in holidayDates
                })
            }
        }
        item { SectionTitle("Your question") }
        item {
            OutlinedTextField(question, { question = it }, label = { Text("What would you like advice about?") },
                supportingText = { Text("For example: new symptoms, latest test results, whether to continue a medicine.") },
                modifier = Modifier.fillMaxWidth(), minLines = 3)
        }
        item { SectionTitle("Latest investigation reports") }
        item {
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedButton(onClick = { picker.launch("image/*") }, enabled = files.size < 5) { Text("Add photo") }
                    OutlinedButton(onClick = { picker.launch("application/pdf") }, enabled = files.size < 5) { Text("Add PDF") }
                }
                files.forEachIndexed { i, u ->
                    Row {
                        Text("📎 ${displayName(context, u)}", modifier = Modifier.weight(1f).padding(top = 12.dp))
                        TextButton(onClick = { files.removeAt(i) }) { Text("Remove") }
                    }
                }
                Muted("Up to 5 files, 5 MB each. Blood tests, scans, discharge summaries all help.")
            }
        }
        item {
            val p = person; val d = doctor; val day = date
            Button(
                enabled = !busy && p != null && d != null && day != null && question.isNotBlank(),
                onClick = {
                    if (p != null && d != null && day != null)
                        vm.startConsult(context, p, d, Dates.millis(day), question.trim(), files.toList()) { id ->
                            nav.navigate("consult/$id") { popUpTo("consults") }
                        }
                },
                modifier = Modifier.fillMaxWidth(),
            ) { Text("Send to the doctor") }
        }
        item { Muted("Each teleconsultation is for one question. Once it's closed, you can book a new one anytime.") }
    }
}

// ---------------- Therapy ----------------

@Composable
internal fun TherapyPlanScreen(vm: AppViewModel, nav: NavHostController, padding: PaddingValues) {
    val plans by vm.therapyPlans.collectAsStateWithLifecycle()
    val busy by vm.busy.collectAsStateWithLifecycle()
    var feeling by rememberSaveable { mutableStateOf("") }
    val active = plans.filter { it.active }
    Screen(padding) {
        if (active.isEmpty()) {
            item { Muted("No therapy planned yet. Your doctor will plan it with you after your consultation, and we'll walk you through every step.") }
        }
        items(active, key = { it.id }) { p ->
            InfoCard(highlight = true) {
                Text(p.type.label, style = MaterialTheme.typography.titleMedium)
                Muted("For ${p.patientName} · ${p.cycles.count { it.status == CycleStatus.DONE }} of ${p.totalCycles} cycles done")
                p.cycles.sortedBy { it.number }.forEach { c ->
                    Row {
                        Text("Cycle ${c.number}", modifier = Modifier.weight(1f))
                        Text(
                            when (c.status) {
                                CycleStatus.DONE -> "Done" + if (c.date > 0) " · ${Dates.date(c.date)}" else ""
                                CycleStatus.PLANNED -> if (c.date > 0) Dates.dateTime(c.date) else "Date to be fixed"
                                CycleStatus.POSTPONED -> "Postponed"
                                CycleStatus.CANCELLED -> "Not going ahead"
                            },
                            color = if (c == p.nextCycle) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurface,
                            fontWeight = if (c == p.nextCycle) FontWeight.SemiBold else FontWeight.Normal,
                        )
                    }
                }
                if (p.investigationsNeeded.isNotBlank()) {
                    Text("Before each cycle, please send: ${p.investigationsNeeded}", fontWeight = FontWeight.SemiBold)
                }
                Row {
                    TextButton(onClick = { nav.navigate("documents") }) { Text("Send investigations") }
                    TextButton(onClick = { nav.navigate("prep/${p.type.name}") }) { Text("How to prepare") }
                }
            }
        }
        if (active.isNotEmpty()) {
            item { SectionTitle("How are you feeling?") }
            item {
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Muted("Tell us about appetite, tiredness, pain, dry mouth, or anything new since the last cycle. It helps us plan the next one safely.")
                    OutlinedTextField(feeling, { feeling = it }, label = { Text("In your own words") }, modifier = Modifier.fillMaxWidth(), minLines = 3)
                    Button(onClick = { vm.sendUpdate(DocKind.CONDITION_UPDATE, feeling.trim()) { feeling = "" } }, enabled = !busy && feeling.isNotBlank()) {
                        Text("Send to the care team")
                    }
                }
            }
        }
        active.firstOrNull()?.let { p ->
            item { SectionTitle("Before your ${p.type.label}") }
            item { Bullets(PrepGuide.forType(p.type)) }
        }
        item { SectionTitle("After therapy") }
        item { Bullets(RadiationSafety.afterTherapy) }
        item { OutlinedButton(onClick = { nav.navigate("newconsult") }, modifier = Modifier.fillMaxWidth()) { Text("Ask a doctor (teleconsultation)") } }
    }
}
