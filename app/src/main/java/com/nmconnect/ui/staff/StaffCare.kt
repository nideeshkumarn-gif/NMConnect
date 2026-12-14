package com.nmconnect.ui.staff

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.ui.text.style.TextOverflow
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
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.NavHostController
import com.nmconnect.data.CycleStatus
import com.nmconnect.data.Dates
import com.nmconnect.data.ServiceCategory
import com.nmconnect.data.ServiceType
import com.nmconnect.data.TherapyCycle
import com.nmconnect.data.TherapyPlan
import com.nmconnect.ui.AppViewModel
import com.nmconnect.ui.common.ChoiceChips
import com.nmconnect.ui.common.DateField
import com.nmconnect.ui.common.InfoCard
import com.nmconnect.ui.common.Muted
import com.nmconnect.ui.common.SectionTitle
import com.nmconnect.ui.common.emptyState
import java.time.LocalTime

@Composable
private fun Screen(padding: PaddingValues, content: LazyListScope.() -> Unit) {
    LazyColumn(
        modifier = Modifier.padding(padding),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
        content = content,
    )
}

// ---------------- Teleconsultation (doctor) ----------------

@Composable
fun StaffConsultsScreen(vm: AppViewModel, nav: NavHostController, padding: PaddingValues) {
    val user by vm.user.collectAsStateWithLifecycle()
    val doctors by vm.doctors.collectAsStateWithLifecycle()
    val consults by vm.consults.collectAsStateWithLifecycle()
    var showClosed by rememberSaveable { mutableStateOf(false) }
    val me = doctors.firstOrNull { it.uid.isNotBlank() && it.uid == user?.uid }
    Screen(padding) {
        if (me == null) {
            item {
                InfoCard(highlight = true) {
                    Text("Are you one of our doctors?", style = MaterialTheme.typography.titleMedium)
                    Muted("Teleconsultations are private: only the chosen doctor's login can see them. Tap your name to link this login. Other staff don't need to do this.")
                }
            }
            items(doctors, key = { it.id }) { d ->
                InfoCard {
                    Row {
                        Column(Modifier.weight(1f)) {
                            Text(d.name, fontWeight = FontWeight.SemiBold)
                            Muted(if (d.uid.isBlank()) "Not linked yet" else "Linked to another login")
                        }
                        TextButton(onClick = { vm.linkDoctor(d) }) { Text("This is me") }
                    }
                }
            }
            return@Screen
        }
        item { Muted("Signed in as ${me.name}. Only you can see these conversations.") }
        val (open, closed) = consults.partition { it.isOpen }
        val waiting = open.filter { it.lastMessageBy == it.patientId }
        item { ChoiceChips(listOf(false, true), showClosed, { if (it) "Closed (${closed.size})" else "Open (${open.size})" }) { showClosed = it } }
        val shown = if (showClosed) closed.sortedByDescending { it.closedAt } else open.sortedWith(compareBy({ it.lastMessageBy != it.patientId }, { it.preferredDate }))
        if (!showClosed && waiting.isNotEmpty()) item {
            Row(verticalAlignment = Alignment.CenterVertically) {
                ToneDot(MaterialTheme.colorScheme.error, "Waiting for your reply")
                Text("${waiting.size} waiting for your reply", color = MaterialTheme.colorScheme.error, fontWeight = FontWeight.SemiBold)
            }
        }
        emptyState(shown.isEmpty(), if (showClosed) "None yet." else "No open teleconsultations.")
        itemsIndexed(shown, key = { _, c -> c.id }) { i, c ->
            val needsReply = c.isOpen && c.lastMessageBy == c.patientId
            ListLine(index = i, open = false, selected = false, onToggle = { nav.navigate("consult/${c.id}") }, trailing = {
                if (c.preferredDate > 0) Text(shortDate(c.preferredDate), style = MaterialTheme.typography.labelMedium)
                Text(" ▸", color = MaterialTheme.colorScheme.onSurfaceVariant)
            }) {
                if (needsReply) ToneDot(MaterialTheme.colorScheme.error, "Waiting for your reply")
                Column(Modifier.weight(1f)) {
                    Hint(c.patientSummary.ifBlank { c.patientName }) {
                        Text(c.patientName, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    }
                    Text(c.lastMessagePreview.ifBlank { c.question }, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
                        maxLines = 1, overflow = TextOverflow.Ellipsis)
                }
            }
        }
    }
}

// ---------------- Therapy planning (all staff) ----------------

private val therapyTypes = ServiceType.entries.filter { it.category == ServiceCategory.THERAPY }

@Composable
fun TherapyPlansScreen(vm: AppViewModel, nav: NavHostController, padding: PaddingValues) {
    val plans by vm.therapyPlans.collectAsStateWithLifecycle()
    var query by rememberSaveable { mutableStateOf("") }
    var showDone by rememberSaveable { mutableStateOf(false) }
    val shown = plans.filter { it.active != showDone && (query.isBlank() || it.patientName.contains(query, true)) }
        .sortedBy { it.nextCycle?.date ?: Long.MAX_VALUE }
    Screen(padding) {
        item { Button(onClick = { nav.navigate("therapyplan/new") }, modifier = Modifier.fillMaxWidth()) { Text("New therapy plan") } }
        item { OutlinedTextField(query, { query = it }, label = { Text("Search patient") }, singleLine = true, modifier = Modifier.fillMaxWidth()) }
        item { ChoiceChips(listOf(false, true), showDone, { if (it) "Finished" else "On therapy" }) { showDone = it } }
        emptyState(shown.isEmpty(), "No therapy plans here.")
        itemsIndexed(shown, key = { _, p -> p.id }) { i, p ->
            val next = p.nextCycle
            val done = p.cycles.count { it.status == CycleStatus.DONE }
            ListLine(index = i, open = false, selected = false, onToggle = { nav.navigate("therapyplan/${p.id}") }, trailing = {
                if (next != null && next.date > 0) Hint("Next: cycle ${next.number} on ${Dates.dateTime(next.date)}") {
                    Text("C${next.number} ${shortDate(next.date)}", style = MaterialTheme.typography.labelMedium)
                } else if (p.active) ToneDot(PlanColors.unplanned, "Next cycle has no date yet")
                Text(" ▸", color = MaterialTheme.colorScheme.onSurfaceVariant)
            }) {
                Column(Modifier.weight(1f)) {
                    Text(p.patientName, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    Text("${p.type.label} · $done of ${p.totalCycles} done" + if (p.investigationsNeeded.isNotBlank()) " · needs ${p.investigationsNeeded}" else "",
                        style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1, overflow = TextOverflow.Ellipsis)
                }
            }
        }
    }
}

@Composable
fun TherapyPlanEditor(vm: AppViewModel, nav: NavHostController, padding: PaddingValues, id: String) {
    val plans by vm.therapyPlans.collectAsStateWithLifecycle()
    val people by vm.people.collectAsStateWithLifecycle()
    val busy by vm.busy.collectAsStateWithLifecycle()
    val existing = plans.firstOrNull { it.id == id }
    if (id != "new" && existing == null) { Screen(padding) { item { Muted("Loading…") } }; return }
    val key = existing?.id ?: "new"
    var personId by rememberSaveable(key) { mutableStateOf(existing?.personId) }
    var query by rememberSaveable(key) { mutableStateOf("") }
    var type by rememberSaveable(key) { mutableStateOf(existing?.type ?: ServiceType.LU177_PSMA) }
    var total by rememberSaveable(key) { mutableStateOf((existing?.totalCycles ?: 4).toString()) }
    var needed by rememberSaveable(key) { mutableStateOf(existing?.investigationsNeeded ?: "CBC, KFT, LFT, PSA") }
    var notes by rememberSaveable(key) { mutableStateOf(existing?.notes.orEmpty()) }
    var active by rememberSaveable(key) { mutableStateOf(existing?.active ?: true) }
    val cycles = remember(key) { mutableStateListOf<TherapyCycle>().apply { addAll(existing?.cycles ?: emptyList()) } }
    val n = total.toIntOrNull()?.coerceIn(1, 12) ?: 1
    val view = (0 until n).map { cycles.getOrNull(it) ?: TherapyCycle(it + 1) }
    fun setCycle(i: Int, c: TherapyCycle) {
        while (cycles.size <= i) cycles.add(TherapyCycle(cycles.size + 1))
        cycles[i] = c
    }
    val person = people.firstOrNull { it.id == personId }

    Screen(padding) {
        item { SectionTitle("Patient") }
        if (existing != null) {
            item { Text(existing.patientName, style = MaterialTheme.typography.titleMedium) }
        } else {
            item { OutlinedTextField(query, { query = it }, label = { Text("Search patient name or mobile") }, singleLine = true, modifier = Modifier.fillMaxWidth()) }
            val matches = if (query.length < 2) emptyList() else people.filter { it.name.contains(query, true) || it.mobile.contains(query) }.take(8)
            items(matches, key = { "p" + it.id }) { p ->
                InfoCard(highlight = p.id == personId, onClick = { personId = p.id }) { Text(p.name, fontWeight = FontWeight.SemiBold); Muted(p.summary) }
            }
            if (person != null) item { Text("Selected: ${person.name}", color = MaterialTheme.colorScheme.primary) }
        }
        item { SectionTitle("Therapy") }
        item { ChoiceChips(therapyTypes, type, { it.label }) { type = it } }
        item {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(total, { total = it.filter { c -> c.isDigit() }.take(2) }, label = { Text("Cycles") }, singleLine = true, modifier = Modifier.weight(1f))
                OutlinedTextField(needed, { needed = it }, label = { Text("Tests before each cycle") }, singleLine = true, modifier = Modifier.weight(3f))
            }
        }
        item { SectionTitle("Cycles") }
        item { Muted("Set or change a date and save: the patient gets the date, with a request for recent investigations. Changed dates are explained to them gently.") }
        items(n) { i ->
            val c = view[i]
            var time by remember(key, i) { mutableStateOf(if (c.date > 0) Dates.toLocalDateTime(c.date).toLocalTime() else LocalTime.of(8, 30)) }
            InfoCard(highlight = c == TherapyPlan(cycles = view).nextCycle) {
                Text("Cycle ${c.number}", fontWeight = FontWeight.SemiBold)
                DateField("Date", if (c.date > 0) Dates.toLocalDate(c.date) else null, { d -> setCycle(i, c.copy(date = Dates.millis(d, time))) })
                ChoiceChips(Dates.slots, time, { Dates.slotLabel(it) }) { t -> time = t; if (c.date > 0) setCycle(i, c.copy(date = Dates.millis(Dates.toLocalDate(c.date), t))) }
                ChoiceChips(CycleStatus.entries, c.status, { it.label }) { setCycle(i, c.copy(status = it)) }
                OutlinedTextField(c.note, { setCycle(i, c.copy(note = it)) }, label = { Text("Note (e.g. dose, admission)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
            }
        }
        item { OutlinedTextField(notes, { notes = it }, label = { Text("Staff notes (not shown to patient)") }, modifier = Modifier.fillMaxWidth(), minLines = 2) }
        item { ChoiceChips(listOf(true, false), active, { if (it) "On therapy" else "Finished / stopped" }) { active = it } }
        item {
            val p = person
            Button(
                enabled = !busy && (existing != null || p != null),
                onClick = {
                    val base = existing ?: TherapyPlan(patientId = p!!.accountId, personId = p.id, patientName = p.name)
                    vm.saveTherapyPlan(
                        base.copy(type = type, totalCycles = n, cycles = view, investigationsNeeded = needed.trim(), notes = notes.trim(), active = active)
                    ) { nav.popBackStack() }
                },
                modifier = Modifier.fillMaxWidth(),
            ) { Text("Save and inform patient") }
        }
        if (existing != null) item {
            OutlinedButton(onClick = { vm.askTherapyUpdate(existing) }, enabled = !busy, modifier = Modifier.fillMaxWidth()) {
                Text("Ask for recent investigations and condition")
            }
        }
    }
}
