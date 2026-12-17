package com.nmconnect.ui.staff

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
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
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.navigation.NavHostController
import com.nmconnect.data.Appointment
import com.nmconnect.data.AppointmentStatus
import com.nmconnect.data.Dates
import com.nmconnect.data.Person
import com.nmconnect.data.ScanDays
import com.nmconnect.ui.AppViewModel
import com.nmconnect.ui.common.InfoCard
import com.nmconnect.ui.common.Muted
import com.nmconnect.ui.common.SectionTitle
import com.nmconnect.ui.common.WrapChips
import java.time.LocalDate
import java.time.LocalTime

/** Same colour code as the web: amber = waiting for a date (unplanned), green = has a date (planned). */
/** "Thu, 18 Dec": the day in drag labels and the Undo bar. */
fun shortDay(d: LocalDate): String = d.format(java.time.format.DateTimeFormatter.ofPattern("EEE, d MMM"))

object PlanColors {
    val unplanned = Color(0xFFE8A33D)
    val planned = Color(0xFF3F8F5A)
    val unplannedSoft = Color(0x33E8A33D)
    val plannedSoft = Color(0x333F8F5A)
    // Scan kind, same as the web: blue = PET, magenta = gamma. Distinct from amber, green and violet (suggested).
    val pet = Color(0xFF2F6FD0)
    val gamma = Color(0xFFC2418F)
    val petSoft = Color(0x2E2F6FD0)
    val gammaSoft = Color(0x2EC2418F)
    val unplannedInk = Color(0xFF9A6200)
}

/** Small "PET" (blue) or "Gamma" (magenta) tag in front of a scan. */
@Composable
fun ScanKindTag(type: com.nmconnect.data.ServiceType) {
    val pet = type.category == com.nmconnect.data.ServiceCategory.PET
    if (!pet && type.category != com.nmconnect.data.ServiceCategory.GAMMA) return
    val c = if (pet) PlanColors.pet else PlanColors.gamma
    Text(
        if (pet) "PET" else "Gamma",
        style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.onSurface,
        modifier = Modifier.padding(end = 6.dp).clip(RoundedCornerShape(6.dp)).background(if (pet) PlanColors.petSoft else PlanColors.gammaSoft)
            .border(1.dp, c, RoundedCornerShape(6.dp)).padding(horizontal = 6.dp, vertical = 1.dp),
    )
}

enum class PlanState { UNPLANNED, PLANNED }

private val shortDateFmt = java.time.format.DateTimeFormatter.ofPattern("EEE d MMM")

/** Short symbols for the one-line rows (ICU, Ward, priority, wheelchair / bed-ridden, missing details). See Symbols.kt. */
@Composable
fun FlagSymbols(a: Appointment, p: Person?) = PatientSymbols(a, p)

/** Unplanned = scan request with no date yet; planned = scan with a date today or later, not yet done. */
fun planState(a: Appointment): PlanState? {
    if (!a.isScan) return null
    if (!a.isPlanned && a.status == AppointmentStatus.REQUESTED) return PlanState.UNPLANNED
    if (a.isPlanned && !Dates.toLocalDate(a.dateTime).isBefore(Dates.today()) &&
        (a.status == AppointmentStatus.CONFIRMED || a.status == AppointmentStatus.REQUESTED || a.status == AppointmentStatus.CHECKED_IN)
    ) return PlanState.PLANNED
    return null
}

private fun canMove(a: Appointment) = planState(a) == PlanState.PLANNED && a.status != AppointmentStatus.CHECKED_IN

@Composable
fun PlanDot(color: Color) {
    Box(Modifier.padding(end = 6.dp).size(10.dp).clip(CircleShape).background(color))
}

/** "Unplanned · Bone scan" in amber, or "Wed, 16 Dec · FDG PET-CT" in green. `short`: amber dot, or "Wed 16 Dec". */
@Composable
fun PlanBadge(a: Appointment, withScan: Boolean = true, short: Boolean = false) {
    val st = planState(a) ?: return
    val planned = st == PlanState.PLANNED
    if (short && !planned) {
        Box(Modifier.semantics { contentDescription = "Unplanned: waiting for a date" }) { PlanDot(PlanColors.unplanned) }
        return
    }
    if (short) {
        Text(
            Dates.toLocalDate(a.dateTime).format(shortDateFmt), style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.SemiBold,
            color = MaterialTheme.colorScheme.onSurface,
            modifier = Modifier.clip(RoundedCornerShape(50)).background(PlanColors.plannedSoft).padding(horizontal = 8.dp, vertical = 2.dp)
                .semantics { contentDescription = "Planned for ${Dates.dateTime(a.dateTime)}" },
        )
        return
    }
    Text(
        (if (planned) Dates.date(a.dateTime) else "Unplanned") + if (withScan) " · ${a.type.shortName}" else "",
        style = MaterialTheme.typography.labelMedium,
        fontWeight = FontWeight.SemiBold,
        color = MaterialTheme.colorScheme.onSurface,
        modifier = Modifier.clip(RoundedCornerShape(50)).background(if (planned) PlanColors.plannedSoft else PlanColors.unplannedSoft)
            .padding(horizontal = 9.dp, vertical = 2.dp),
    )
}

/** Light shade for every other row, so each patient is easy to pick out. */
@Composable
fun ZebraShade(): Color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.03f)

/** The patient you last tapped: a clear tint plus outline in the theme colour, never grey like the alternate rows. */
@Composable
fun SelectedShade(): Color = MaterialTheme.colorScheme.primary.copy(alpha = 0.16f)

/** A coloured bar down the left side of a row. */
@Composable
fun PlanStripe(color: Color, content: @Composable () -> Unit) {
    Row(Modifier.fillMaxWidth().height(IntrinsicSize.Min)) {
        Box(Modifier.width(4.dp).fillMaxHeight().clip(RoundedCornerShape(2.dp)).background(color))
        Box(Modifier.padding(start = 10.dp).weight(1f)) { content() }
    }
}

/** A patient that can be dragged onto a day: waiting for a date, or planned and not yet arrived. */
fun canDragToDay(a: Appointment) = planState(a) == PlanState.UNPLANNED || canMove(a)

/**
 * The patient list above the planning calendar. Two ways to give a date, as on the web:
 * hold a line and drag it onto a day in the calendar panel that opens ([onDragStart]), or
 * tap "Give a date" (or "Move day"), which opens a window to pick or type the date, then the time.
 */
@OptIn(androidx.compose.foundation.ExperimentalFoundationApi::class)
@Composable
fun PatientBoard(
    vm: AppViewModel, nav: NavHostController, appts: List<Appointment>, people: List<Person>, busy: Boolean,
    pickingId: String?, onPick: (Appointment) -> Unit, onDragStart: ((Appointment) -> Unit)? = null,
) {
    var show by rememberSaveable { mutableStateOf(PlanState.UNPLANNED) }
    var showAll by rememberSaveable { mutableStateOf(false) }
    // One line per patient by default (less clutter); tap a line to open it.
    var compact by rememberSaveable { mutableStateOf(true) }
    var openIds by remember { mutableStateOf(setOf<String>()) }
    var selectedId by rememberSaveable { mutableStateOf<String?>(null) }
    val unplanned = planningOrder(appts.filter { planState(it) == PlanState.UNPLANNED })
    val planned = appts.filter { planState(it) == PlanState.PLANNED }.sortedBy { it.dateTime }
    val list = if (show == PlanState.UNPLANNED) unplanned else planned
    val shown = if (showAll) list else list.take(8)
    InfoCard {
        SectionTitle("Patients")
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            FilterChip(show == PlanState.UNPLANNED, { show = PlanState.UNPLANNED },
                label = { Row(verticalAlignment = Alignment.CenterVertically) { PlanDot(PlanColors.unplanned); Text("Unplanned ${unplanned.size}") } })
            FilterChip(show == PlanState.PLANNED, { show = PlanState.PLANNED },
                label = { Row(verticalAlignment = Alignment.CenterVertically) { PlanDot(PlanColors.planned); Text("Planned ${planned.size}") } })
        }
        FilterChip(!compact, { compact = !compact; openIds = emptySet() }, label = { Text("Show all details") })
        SymbolKey(
            listOf(
                KeyItem("PET", custom = { ScanKindTag(com.nmconnect.data.ServiceType.PET_CT_FDG) }),
                KeyItem("Gamma", custom = { ScanKindTag(com.nmconnect.data.ServiceType.BONE_SCAN) }),
            ) + patientKey + KeyItem("Missing details", Syms.missing, SymTone.WARN),
            help = if (show == PlanState.UNPLANNED) "Hold a line (⠿): a calendar opens at the bottom; drag the patient onto a day (rest on ‹ › to change month), or open the line and tap “Give a date” to pick or type the date. Tap a line to open it."
            else "Hold a line (⠿): a calendar opens at the bottom; drag the patient onto the new day (rest on ‹ › to change month), or open the line and tap “Move day” to pick or type the date. “Time” changes only the time. “Unplan” puts the patient back on the unplanned list.",
        )
        if (list.isEmpty()) Muted(if (show == PlanState.UNPLANNED) "Nobody waiting for a date." else "No upcoming planned scans.")
        shown.forEachIndexed { i, a ->
            val p = people.firstOrNull { it.id.isNotEmpty() && it.id == a.personId }
            val planned = planState(a) == PlanState.PLANNED
            val short = compact && a.id !in openIds && a.id != pickingId
            val sel = a.id == (pickingId ?: selectedId)
            val drag = if (onDragStart != null && !busy && canDragToDay(a)) {
                { selectedId = a.id; onDragStart(a) }
            } else null
            val shape = RoundedCornerShape(6.dp)
            Box(
                Modifier.fillMaxWidth()
                    .then(if (sel) Modifier.clip(shape).background(SelectedShade()).border(2.dp, MaterialTheme.colorScheme.primary, shape)
                    else Modifier.background(if (i % 2 == 1) ZebraShade() else Color.Transparent))
                    .padding(vertical = 2.dp),
            ) {
            PlanStripe(if (planned) PlanColors.planned else PlanColors.unplanned) {
                if (short) Row(
                    Modifier.fillMaxWidth()
                        .combinedClickable(onLongClick = drag, onLongClickLabel = drag?.let { "Drag onto a day" }) { openIds = openIds + a.id; selectedId = a.id }
                        .padding(vertical = 6.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    if (drag != null) DragGrip()
                    ScanKindTag(a.type)
                    Column(Modifier.weight(1f)) {
                        Text(
                            listOfNotNull(a.patientName, p?.takeIf { it.age > 0 }?.let { "${it.age}${it.sex.label.first()}" }, a.type.shortName).joinToString(" · "),
                            fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis,
                        )
                        LocationNote(p)
                    }
                    FlagSymbols(a, p)
                    Spacer(Modifier.width(6.dp))
                    PlanBadge(a, withScan = false, short = true)
                    Text(" ▸", color = MaterialTheme.colorScheme.onSurfaceVariant)
                } else Column(Modifier.fillMaxWidth()) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        if (compact) TextButton(onClick = { openIds = openIds - a.id }) { Text("▾ Fold") }
                        if (drag != null) Row(
                            Modifier.clip(RoundedCornerShape(6.dp)).combinedClickable(onLongClick = drag, onLongClickLabel = "Drag onto a day") {}
                                .padding(horizontal = 8.dp, vertical = 10.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) { DragGrip(); Muted("Hold to drag onto a day") }
                    }
                    if (a.id == pickingId) Text("Choosing a day…", color = MaterialTheme.colorScheme.primary, style = MaterialTheme.typography.labelLarge)
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        ScanKindTag(a.type)
                        PlanBadge(a)
                        if (planned) Muted("  " + Dates.time(a.dateTime))
                    }
                    PlanPatientRow(vm, a, p, actions = {
                        if (!planned) RowAction("Give a date", enabled = !busy, primary = true) { selectedId = a.id; onPick(a) }
                        if (canMove(a)) {
                            TimeButton(vm, a, busy)
                            RowAction("Move day", enabled = !busy) { selectedId = a.id; onPick(a) }
                            UnplanButton(vm, a, busy)
                        }
                    }) { nav.navigate("details/${a.id}") }
                }
            }
            }
            HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
        }
        if (list.size > 8) TextButton(onClick = { showAll = !showAll }) { Text(if (showAll) "Show fewer" else "Show all ${list.size}") }
    }
}

/** Second line under a patient's name in a one-line list: where they are staying, with the time to reach in brackets. */
@Composable
fun LocationNote(p: Person?) {
    val text = p?.locationText.orEmpty()
    if (text.isBlank()) return
    Text(
        "📍 $text", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
        maxLines = 1, overflow = TextOverflow.Ellipsis,
        modifier = Modifier.semantics { contentDescription = "Location: $text" },
    )
}

/** The ⠿ handle in front of a line that can be dragged onto a calendar day. */
@Composable
fun DragGrip() {
    Text("⠿", color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.padding(end = 6.dp))
}

/** Any planned patient: change the reporting time on the same day (a usual time or any other); the patient is told. */
@Composable
fun TimeButton(vm: AppViewModel, a: Appointment, busy: Boolean) {
    var open by remember { mutableStateOf(false) }
    var time by remember { mutableStateOf<LocalTime?>(Dates.toLocalDateTime(a.dateTime).toLocalTime()) }
    RowAction("Time", enabled = !busy) { open = true }
    if (open) AlertDialog(
        onDismissRequest = { open = false },
        title = { Text("Reporting time for ${a.patientName}") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Muted("${a.type.label} · ${Dates.date(a.dateTime)} · now ${Dates.time(a.dateTime)}")
                com.nmconnect.ui.common.TimeChoice(time) { time = it }
                Muted("The patient is told the new time. The date stays the same.")
            }
        },
        confirmButton = {
            val t = time
            Button(enabled = !busy && t != null && Dates.millis(Dates.toLocalDate(a.dateTime), t) != a.dateTime, onClick = {
                if (t != null) vm.changeTime(a, Dates.millis(Dates.toLocalDate(a.dateTime), t)) { open = false }
            }) { Text("Change time") }
        },
        dismissButton = { TextButton(onClick = { open = false }) { Text("Cancel") } },
    )
}

/** Takes a planned patient off their date and back onto the unplanned list, with an optional reason for the patient. */
@Composable
fun UnplanButton(vm: AppViewModel, a: Appointment, busy: Boolean) {
    var open by remember { mutableStateOf(false) }
    var reason by remember { mutableStateOf("") }
    RowAction("Unplan", enabled = !busy, danger = true) { open = true }
    if (open) AlertDialog(
        onDismissRequest = { open = false },
        title = { Text("Unplan ${a.patientName}") },
        text = {
            com.nmconnect.ui.common.DialogFitsKeyboard()
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Muted("${a.type.label} · now ${Dates.dateTime(a.dateTime)}")
                Text("Goes back to the unplanned list. The old time is offered to others waiting.")
                OutlinedTextField(reason, { reason = it }, label = { Text("Reason (optional, shown to the patient)") }, modifier = Modifier.fillMaxWidth())
                Muted(if (a.patientId.isBlank()) "This patient has no app, so please tell them by phone." else "The patient is told gently that a new date will follow.")
            }
        },
        confirmButton = { Button(enabled = !busy, onClick = { vm.unplan(a, reason.trim()) { open = false } }) { Text("Unplan") } },
        dismissButton = { TextButton(onClick = { open = false }) { Text("Cancel") } },
    )
}

/**
 * Plan an unplanned patient: the day comes from a drop on the calendar, or is picked here ("Give a date"),
 * on the date picker's calendar or typed in. Then the time (a usual one or any other) and the doctor.
 */
@Composable
fun PlanOnDayDialog(
    vm: AppViewModel, a: Appointment, day: LocalDate?, config: ScanDays, holidays: Set<LocalDate>, doctorNames: List<String>,
    busy: Boolean, booked: (LocalDate) -> Int, undoable: Boolean = false, onClose: () -> Unit,
) {
    var date by remember { mutableStateOf(day) }
    var slot by remember { mutableStateOf<LocalTime?>(Dates.slots.firstOrNull()) }
    var doctor by remember { mutableStateOf<String?>(null) }
    AlertDialog(
        onDismissRequest = onClose,
        title = { Text("Plan ${a.patientName}") },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Muted(a.type.label)
                com.nmconnect.ui.common.DateField("Date", date, { date = it }, selectable = { d -> !d.isBefore(Dates.today()) && d !in holidays })
                if (date == null) Muted("Tap the button to pick the date, or use the pencil in the picker to type it.")
                date?.let { d ->
                    val n = booked(d)
                    Muted("$n${if (config.capacity > 0) "/${config.capacity}" else ""} already booked on ${shortDay(d)}")
                    if (d in holidays) Text("This is a department holiday.", color = MaterialTheme.colorScheme.error)
                    else if (!config.isScanDay(d)) Muted("Note: this is not a usual ${a.type.label} day.")
                    if (config.capacity in 1..n) Text("This goes over the limit of ${config.capacity}.", color = MaterialTheme.colorScheme.error)
                }
                com.nmconnect.ui.common.TimeChoice(slot) { slot = it }
                if (doctorNames.isNotEmpty()) WrapChips(doctorNames, doctor, { it }) { doctor = if (doctor == it) null else it }
            }
        },
        confirmButton = {
            val t = slot; val d = date
            Button(enabled = !busy && t != null && d != null && d !in holidays, onClick = {
                if (t != null && d != null) {
                    val at = Dates.millis(d, t); val who = doctor.orEmpty()
                    if (undoable) { vm.dropLater(a.id, "${a.patientName} planned for ${shortDay(d)}") { vm.plan(listOf(a), at, who) {} }; onClose() }
                    else vm.plan(listOf(a), at, who) { onClose() }
                }
            }) { Text("Plan and notify") }
        },
        dismissButton = { TextButton(onClick = onClose) { Text("Cancel") } },
    )
}
