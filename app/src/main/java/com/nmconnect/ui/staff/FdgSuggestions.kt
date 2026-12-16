package com.nmconnect.ui.staff

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.SwapHoriz
import androidx.compose.material.icons.filled.Tune
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.HorizontalDivider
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
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.nmconnect.data.Appointment
import com.nmconnect.data.Dates
import com.nmconnect.data.FdgSuggest
import com.nmconnect.data.Holiday
import com.nmconnect.data.PatientSource
import com.nmconnect.data.PetCategory
import com.nmconnect.data.ScanDays
import com.nmconnect.data.ServiceType
import com.nmconnect.ui.AppViewModel
import com.nmconnect.ui.common.DateField
import com.nmconnect.ui.common.InfoCard
import com.nmconnect.ui.common.Muted
import com.nmconnect.ui.common.SectionTitle
import com.nmconnect.ui.common.WrapChips
import java.time.LocalDate
import java.time.LocalTime

/** Violet for suggested dates, distinct from amber (unplanned) and green (planned). Same as the web. */
object SuggestColors {
    val suggested = Color(0xFF7B61C9)
    val suggestedSoft = Color(0x337B61C9)
}

/** Live suggestions for every waiting FDG patient; worked out again whenever the data changes. */
fun fdgSuggestions(appts: List<Appointment>, scanDays: List<ScanDays>, holidays: List<Holiday>, rules: FdgSuggest.Rules? = null): List<FdgSuggest.Suggestion> =
    FdgSuggest.suggest(
        appts, appts, scanDays.firstOrNull { it.type == ServiceType.PET_CT_FDG } ?: ScanDays.default(ServiceType.PET_CT_FDG),
        holidays, Dates.today(), rules = rules,
    )

/**
 * "Suggested FDG dates": each waiting FDG patient gets a suggested day and time. Nothing is booked until
 * staff tap Confirm (one patient) or Confirm all; then each patient is told, as with any planned date.
 */
@Composable
fun FdgSuggestionsCard(vm: AppViewModel, appts: List<Appointment>, scanDays: List<ScanDays>, holidays: List<Holiday>, busy: Boolean) {
    val rules = rememberFdgRules(vm)
    val defaultTime = rules.time
    val list = remember(appts, scanDays, holidays, rules) { fdgSuggestions(appts, scanDays, holidays, rules) }
    val byId = appts.associateBy { it.id }
    val rows = list.mapNotNull { s -> byId[s.appointmentId]?.let { s to it } }
    val ok = rows.filter { it.first.day != null }.sortedBy { it.first.dateTime }
    val stuck = rows.filter { it.first.day == null }
    var showAll by rememberSaveable { mutableStateOf(false) }
    var editing by remember { mutableStateOf<Appointment?>(null) }
    var confirmAll by remember { mutableStateOf(false) }
    // Reporting time staff picked; default 8:30 AM, because every FDG patient comes in the morning.
    var timeFor by remember { mutableStateOf(mapOf<String, LocalTime>()) }
    var timing by remember { mutableStateOf<Appointment?>(null) }
    var openId by rememberSaveable { mutableStateOf<String?>(null) }
    fun at(s: FdgSuggest.Suggestion, a: Appointment) = Dates.millis(s.day!!, timeFor[a.id] ?: defaultTime)
    val perDay = rules.opdPerDay + rules.wardPerDay
    val cap = mapOf(FdgSuggest.Pool.OPD to rules.opdPerDay, FdgSuggest.Pool.WARD to rules.wardPerDay)
    InfoCard {
        Row(verticalAlignment = Alignment.CenterVertically) {
            PlanDot(SuggestColors.suggested)
            SectionTitle("Suggested FDG dates (${rows.size})")
        }
        SymbolKey(
            listOf(KeyItem("Confirm this date", Icons.Filled.Check), KeyItem("Planning limits", Icons.Filled.Tune), KeyItem("Released place", Icons.Filled.SwapHoriz, SymTone.INFO)),
            help = "Only the date is suggested: everyone is asked for ${Dates.slotLabel(defaultTime)} unless you tap the time to change it. " +
                "Each FDG day has $perDay places: ${cap[FdgSuggest.Pool.OPD]} OPD and ${cap[FdgSuggest.Pool.WARD]} ward / ICU. ${if (rules.icuFirst) "ICU goes first, then " else "By "}fresh case, recurrence, interim, follow-up, waiting days and urgent. " +
                (if (rules.spillOver) "From ${if (rules.spillDaysBefore == 1) "the day" else "${rules.spillDaysBefore} days"} before, unused places go to the other pool. " else "") +
                "Nothing is booked until you confirm. Tap a name for the reasons. Rules: Manage → FDG planning.",
        )
        if (rows.isEmpty()) Muted("No FDG patients waiting for a date.")
        if (ok.size > 1) Button(onClick = { confirmAll = true }, enabled = !busy) { Text("Confirm all ${ok.size}") }
        val shown = if (showAll) ok else ok.take(6)
        var lastDay: LocalDate? = null
        shown.forEachIndexed { i, (s, a) ->
            if (s.day != lastDay) {
                lastDay = s.day
                Text(
                    Dates.date(s.dateTime), style = MaterialTheme.typography.labelLarge, fontWeight = FontWeight.SemiBold,
                    modifier = Modifier.padding(top = 8.dp).clip(RoundedCornerShape(50)).background(SuggestColors.suggestedSoft).padding(horizontal = 9.dp, vertical = 2.dp),
                )
            }
            ListLine(
                index = i, open = openId == a.id, onToggle = { openId = if (openId == a.id) null else a.id }, stripe = SuggestColors.suggested,
                trailing = {
                    TextButton(onClick = { timing = a }, contentPadding = androidx.compose.foundation.layout.PaddingValues(horizontal = 6.dp)) {
                        Text(Dates.slotLabel(timeFor[a.id] ?: defaultTime), maxLines = 1)
                    }
                    SymButton(Icons.Filled.Check, "Confirm ${a.patientName} on ${Dates.date(s.dateTime)}", enabled = !busy) { vm.confirmSuggestions(listOf(a to at(s, a))) }
                    SymButton(Icons.Filled.Tune, "Planning limits") { editing = a }
                },
                details = { SuggestionText(s, a) },
            ) {
                Text(a.patientName, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f, fill = false))
                PatientSymbols(a, null, missing = false)
                if (s.spill) SymBadge(Icons.Filled.SwapHoriz, SymTone.INFO, "Released place from the other pool")
            }
        }
        if (ok.size > 6) TextButton(onClick = { showAll = !showAll }) { Text(if (showAll) "Show fewer" else "Show all ${ok.size}") }
        stuck.forEach { (s, a) ->
            PlanStripe(SuggestColors.suggested) {
                Column(Modifier.fillMaxWidth()) {
                    SuggestionText(s, a)
                    Text(s.problem, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall)
                    TextButton(onClick = { editing = a }) { Text("Limits") }
                }
            }
        }
    }
    if (confirmAll) AlertDialog(
        onDismissRequest = { confirmAll = false },
        title = { Text("Confirm all ${ok.size} suggested dates?") },
        text = { Text("Each patient will be told their date and time.") },
        confirmButton = { Button(enabled = !busy, onClick = { vm.confirmSuggestions(ok.map { (s, a) -> a to at(s, a) }) { confirmAll = false } }) { Text("Confirm all") } },
        dismissButton = { TextButton(onClick = { confirmAll = false }) { Text("Cancel") } },
    )
    editing?.let { a -> LimitsDialog(vm, a, busy) { editing = null } }
    timing?.let { a ->
        AlertDialog(
            onDismissRequest = { timing = null },
            title = { Text("Reporting time for ${a.patientName}") },
            text = { com.nmconnect.ui.common.TimeChoice(timeFor[a.id] ?: defaultTime) { timeFor = timeFor + (a.id to it); timing = null } },
            confirmButton = { TextButton(onClick = { timing = null }) { Text("Close") } },
        )
    }
}

@Composable
private fun SuggestionText(s: FdgSuggest.Suggestion, a: Appointment) {
    val cat = PetCategory.labelOf(a.petCategory).ifEmpty { "Category not set" }
    Text("${a.patientName} · ${s.pool.label}${if (s.spill) " (released place)" else ""}", fontWeight = FontWeight.SemiBold)
    Muted(cat + limitsLine(a).let { if (it.isEmpty()) "" else " · $it" })
    s.reasons.forEach { Muted(it) }
}

private fun limitsLine(a: Appointment) = listOfNotNull(
    a.dischargeBy.takeIf { it > 0 }?.let { "Discharge ${Dates.date(it)}" },
    a.notBefore.takeIf { it > 0 }?.let { "Not before ${Dates.date(it)}" },
    a.unavailableDates.takeIf { it.isNotEmpty() }?.let { l -> "Can't come ${l.joinToString { Dates.date(it) }}" },
).joinToString(" · ")

/** Where the patient is, the urgent reason, and the dates the suggestion must respect. */
@Composable
private fun LimitsDialog(vm: AppViewModel, a: Appointment, busy: Boolean, onClose: () -> Unit) {
    var source by remember { mutableStateOf(a.source) }
    var reason by remember { mutableStateOf(a.priorityReason) }
    var discharge by remember { mutableStateOf(a.dischargeBy.takeIf { it > 0 }?.let { Dates.toLocalDate(it) }) }
    var notBefore by remember { mutableStateOf(a.notBefore.takeIf { it > 0 }?.let { Dates.toLocalDate(it) }) }
    var away by remember { mutableStateOf(a.unavailableDates.map { Dates.toLocalDate(it) }.toSet()) }
    val today = Dates.today()
    AlertDialog(
        onDismissRequest = onClose,
        title = { Text("Planning limits: ${a.patientName}") },
        text = {
            com.nmconnect.ui.common.DialogFitsKeyboard()
            Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Muted("Patient is from")
                WrapChips(PatientSource.entries.toList(), source, { it.label }) { source = it }
                OutlinedTextField(reason, { reason = it }, label = { Text("Reason for priority (marks urgent)") }, modifier = Modifier.fillMaxWidth())
                if (source != PatientSource.OPD) {
                    DateField("Expected discharge", discharge, { discharge = it }, selectable = { !it.isBefore(today) })
                    if (discharge != null) TextButton(onClick = { discharge = null }) { Text("Clear discharge date") }
                }
                DateField("Not before", notBefore, { notBefore = it }, selectable = { !it.isBefore(today) })
                if (notBefore != null) TextButton(onClick = { notBefore = null }) { Text("Clear “not before”") }
                DateField("Add a day the patient can't come", null, { away = away + it }, selectable = { !it.isBefore(today) })
                away.sorted().forEach { d ->
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(Dates.date(Dates.millis(d)), modifier = Modifier.weight(1f))
                        TextButton(onClick = { away = away - d }) { Text("Remove") }
                    }
                }
            }
        },
        confirmButton = {
            Button(enabled = !busy, onClick = {
                vm.setPlanLimits(
                    a, source, reason.trim(),
                    if (source != PatientSource.OPD) discharge?.let { Dates.millis(it) } ?: 0L else 0L,
                    notBefore?.let { Dates.millis(it) } ?: 0L,
                    away.filter { !it.isBefore(today) }.sorted().map { Dates.millis(it) },
                ) { onClose() }
            }) { Text("Save") }
        },
        dismissButton = { TextButton(onClick = onClose) { Text("Cancel") } },
    )
}
