package com.nmconnect.ui.staff

import androidx.compose.ui.platform.LocalContext
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.gestures.scrollBy
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.withFrameNanos
import androidx.compose.runtime.snapshotFlow
import kotlinx.coroutines.flow.drop
import kotlinx.coroutines.flow.first
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.foundation.gestures.animateScrollBy
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.drawText
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.input.pointer.PointerEventPass
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.LayoutCoordinates
import androidx.compose.ui.layout.boundsInRoot
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.items
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.material.icons.filled.Image
import androidx.compose.material.icons.filled.Phone
import androidx.compose.material.icons.filled.Star
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Chat
import androidx.compose.material.icons.filled.Description
import androidx.compose.material.icons.filled.EditCalendar
import androidx.compose.material.icons.filled.EditNote
import androidx.compose.material.icons.filled.BarChart
import androidx.compose.material.icons.filled.Forum
import androidx.compose.material.icons.filled.Groups
import androidx.compose.material.icons.filled.Inbox
import androidx.compose.material.icons.filled.LocalHospital
import androidx.compose.material.icons.filled.MedicalServices
import androidx.compose.material.icons.filled.Today
import androidx.compose.material.icons.filled.Update
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.ArrowForward
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Checkbox
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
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
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.zIndex
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.NavHostController
import com.nmconnect.data.Appointment
import com.nmconnect.data.AppointmentStatus
import com.nmconnect.data.Dates
import com.nmconnect.data.FollowUp
import com.nmconnect.data.FollowUpStatus
import com.nmconnect.data.PatientSource
import com.nmconnect.data.Person
import com.nmconnect.data.Report
import com.nmconnect.data.RequestStatus
import com.nmconnect.data.ScanDays
import com.nmconnect.data.ServiceCategory
import com.nmconnect.data.ServiceType
import com.nmconnect.data.SlotStatus
import com.nmconnect.ui.AppViewModel
import com.nmconnect.ui.common.ChoiceChips
import com.nmconnect.ui.common.DateField
import com.nmconnect.ui.common.InfoCard
import com.nmconnect.ui.common.Muted
import com.nmconnect.ui.common.SectionTitle
import com.nmconnect.ui.common.emptyState
import java.time.LocalDate
import java.time.LocalTime
import java.time.YearMonth
import java.time.format.TextStyle
import java.util.Locale

private const val DAY = 86_400_000L

@Composable
private fun Screen(padding: PaddingValues, content: LazyListScope.() -> Unit) {
    LazyColumn(
        modifier = Modifier.padding(padding),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
        content = content,
    )
}

private val dayNames = listOf("Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun")

/** Waiting scan requests in planning order: ICU, ward, OPD; a stated reason first; then oldest first. */
fun planningOrder(list: List<Appointment>): List<Appointment> = list.sortedWith(compareBy({ it.priorityRank }, { it.createdAt }))

/** "ICU · reason" tag shown on a request. */
@Composable
fun PriorityTag(a: Appointment, person: Person?) {
    val parts = listOfNotNull(
        a.source.takeIf { it != PatientSource.OPD }?.label,
        person?.mobility?.takeIf { it != com.nmconnect.data.Mobility.WALKING }?.label,
        a.priorityReason.takeIf { it.isNotBlank() },
    )
    if (parts.isEmpty()) return
    val urgent = a.source != PatientSource.OPD || a.priorityReason.isNotBlank()
    Text(
        parts.joinToString(" · "),
        style = MaterialTheme.typography.labelLarge,
        color = if (urgent) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onSurfaceVariant,
        fontWeight = FontWeight.SemiBold,
    )
}

fun personLine(p: Person?): String? = p?.takeIf { it.id.isNotEmpty() }?.summary

/** "Spouse of Col Vikram Sharma · No. IC-12345 · 5 Grenadiers", or null for civil patients. */
fun servingLine(p: Person?): String? {
    if (p == null || p.category == com.nmconnect.data.PersonCategory.CIVIL || p.servingName.isBlank()) return null
    val who = listOf(p.servingRank, p.servingName).filter { it.isNotBlank() }.joinToString(" ")
    return listOfNotNull(
        when (p.relation) {
            com.nmconnect.data.Relation.SELF -> "Self ($who)"
            com.nmconnect.data.Relation.SPOUSE -> (if (p.sex == com.nmconnect.data.Sex.FEMALE) "Wife" else if (p.sex == com.nmconnect.data.Sex.MALE) "Husband" else "Spouse") + " of $who"
            else -> "${p.relation.label} of $who"
        },
        p.serviceNumber.takeIf { it.isNotBlank() }?.let { "No. $it" },
        p.unit.takeIf { it.isNotBlank() },
        p.category.label,
    ).joinToString(" · ")
}

/** One patient in a planning list: name, age/sex/condition, serving details, priority and the requisition form. */
@Composable
fun PlanPatientRow(
    vm: AppViewModel, a: Appointment, p: Person?, leading: String? = null,
    actions: @Composable () -> Unit = {}, onDetails: (() -> Unit)? = null,
) {
    val context = androidx.compose.ui.platform.LocalContext.current
    Column(Modifier.fillMaxWidth()) {
        Text((leading?.let { "$it · " } ?: "") + a.patientName, fontWeight = FontWeight.SemiBold)
        p?.takeIf { it.id.isNotEmpty() }?.let { Muted("${it.sex.label}, ${it.age} y" + if (it.mobile.isNotBlank()) " · ${it.mobile}" else "") }
        servingLine(p)?.let { Text(it, style = MaterialTheme.typography.bodySmall) }
        if (a.source == PatientSource.OPD && p != null && (p.residence.isNotBlank() || p.travelTime.isNotBlank()))
            Muted(listOfNotNull(p.residence.takeIf { it.isNotBlank() }?.let { "Staying at $it" },
                p.travelTime.takeIf { it.isNotBlank() }?.let { "about $it to reach" }).joinToString(" · "))
        if (a.type.category == com.nmconnect.data.ServiceCategory.PET) {
            val cat = com.nmconnect.data.PetCategory.labelOf(a.petCategory)
            Text(
                "Category: " + cat.ifBlank { "not set" }, style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.SemiBold,
                color = if (cat.isBlank()) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.secondary,
            )
        }
        listOf(a.diagnosis, a.indication).filter { it.isNotBlank() }.takeIf { it.isNotEmpty() }?.let { Muted(it.joinToString(" · ")) }
        PriorityTag(a, p)
        val missing = if (onDetails != null) missingDetails(a, p) else emptyList()
        if (onDetails != null) Text(
            if (missing.isEmpty()) "Details complete ✓" else "Missing: ${missing.joinToString()}",
            style = MaterialTheme.typography.bodySmall,
            color = if (missing.isEmpty()) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.error,
        )
        // All buttons together at the bottom, each on one line; they wrap as whole buttons on narrow phones.
        ActionRow {
            actions()
            if (a.requisitionUrl.isNotBlank()) RowAction("Requisition") { vm.openFile(context, a.requisitionUrl) }
            NotesButton(a)
            if (onDetails != null) RowAction(if (missing.isEmpty()) "Edit details" else "Fill details", onClick = onDetails)
        }
    }
}

// ---------------- Dashboard ----------------

/** What the coloured line on top of a Home tile means. Same rule as the web Home. */
private enum class Tone(val color: Color?) {
    /** Ward, ICU or priority patients waiting. */
    URGENT(Color(0xFFB3261E)),
    /** Something here needs a member of staff to act. */
    ACTION(Color(0xFFE8A33D)),
    /** Nothing for staff to do now; the number is for information. */
    NONE(null),
}

private fun action(n: Int) = if (n > 0) Tone.ACTION else Tone.NONE

@Composable
private fun StatTile(label: String, value: String, modifier: Modifier, hint: String? = null, tone: Tone = Tone.NONE, onClick: () -> Unit) {
    Card(
        onClick = onClick,
        modifier = modifier,
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceContainerLowest),
    ) {
        Box(Modifier.fillMaxWidth().height(4.dp).background(tone.color ?: MaterialTheme.colorScheme.outlineVariant))
        Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(value, style = MaterialTheme.typography.headlineMedium, fontWeight = FontWeight.SemiBold,
                color = if (tone == Tone.URGENT) tone.color!! else MaterialTheme.colorScheme.primary)
            Text(label, style = MaterialTheme.typography.titleSmall)
            hint?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant) }
        }
    }
}

/** One-line key for the tile colours, shown above the tiles. */
@Composable
private fun ToneKey() {
    Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
        listOf(Tone.URGENT to "Urgent waiting", Tone.ACTION to "Needs staff action", Tone.NONE to "Nothing to do").forEach { (t, text) ->
            Row(verticalAlignment = Alignment.CenterVertically) {
                Box(Modifier.width(16.dp).height(4.dp).clip(RoundedCornerShape(2.dp)).background(t.color ?: MaterialTheme.colorScheme.outlineVariant))
                Text(" $text", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
    }
}

@Composable
fun DashboardScreen(vm: AppViewModel, nav: NavHostController, padding: PaddingValues) {
    val user by vm.user.collectAsStateWithLifecycle()
    val appts by vm.appointments.collectAsStateWithLifecycle()
    val requests by vm.requests.collectAsStateWithLifecycle()
    val reports by vm.reports.collectAsStateWithLifecycle()
    val docs by vm.documents.collectAsStateWithLifecycle()
    val slots by vm.openSlots.collectAsStateWithLifecycle()
    val followUps by vm.followUps.collectAsStateWithLifecycle()
    val scanDays by vm.scanDays.collectAsStateWithLifecycle()
    val consults by vm.consults.collectAsStateWithLifecycle()
    val plans by vm.therapyPlans.collectAsStateWithLifecycle()
    val doctors by vm.doctors.collectAsStateWithLifecycle()
    val storage by vm.storage.collectAsStateWithLifecycle()
    val today = Dates.today()
    // Greet with the linked doctor record (has rank, e.g. "Lt Col ..."), else the full login name.
    val myName = doctors.firstOrNull { user?.uid?.isNotBlank() == true && it.uid == user?.uid }?.name?.trim()?.takeIf { it.isNotBlank() }
        ?: user?.name?.trim().orEmpty()
    val now = System.currentTimeMillis()
    val consultWaiting = consults.count { it.isOpen && it.lastMessageBy == it.patientId }
    val therapySoon = plans.count { p -> p.active && p.nextCycle?.let { !Dates.toLocalDate(it.date).isAfter(today.plusDays(14)) } == true }

    val todayList = appts.filter { it.isPlanned && Dates.toLocalDate(it.dateTime) == today && it.status != AppointmentStatus.CANCELLED }
    val waiting = appts.filter { it.isScan && !it.isPlanned && it.status == AppointmentStatus.REQUESTED }
    val urgent = waiting.count { it.source != PatientSource.OPD || it.priorityReason.isNotBlank() }
    val petWaiting = waiting.count { it.type.category == ServiceCategory.PET }
    val gammaWaiting = waiting.count { it.type.category == ServiceCategory.GAMMA }
    val opdRequests = appts.count { it.isPlanned && it.status == AppointmentStatus.REQUESTED }
    val changes = requests.count { it.status == RequestStatus.PENDING }
    val claimed = slots.count { it.status == SlotStatus.CLAIMED || (it.status == SlotStatus.NEW && it.dateTime > now) }
    val toReport = appts.count { it.status == AppointmentStatus.COMPLETED }
    val toCollect = reports.count { it.collectedAt == 0L }
    val newDocs = docs.count { !it.reviewed }
    val unconfirmed = appts.filter {
        it.isActive && it.isPlanned && it.patientConfirmedAt == 0L && it.dateTime > now &&
            !Dates.toLocalDate(it.dateTime).isAfter(today.plusDays(2))
    }
    val followDue = followUps.count { it.status == FollowUpStatus.OPEN && it.nextDate in 1..(Dates.millis(today.plusDays(1))) }
    val needFollowUp = scannedForFollowUp(appts).count { a -> followUps.none { it.appointmentId == a.id } }
    // Team board: posts or comments by others since you last looked; staff notes tagging you since then.
    val team = checkNotNull(LocalTeam.current)
    val posts by team.posts.collectAsStateWithLifecycle()
    val staffNotes by team.notes.collectAsStateWithLifecycle()
    val boardSeen by team.boardSeen.collectAsStateWithLifecycle()
    val notesSeen by team.notesSeen.collectAsStateWithLifecycle()
    val boardNew = posts.count { maxOf(it.lastActivityAt, it.createdAt) > boardSeen && it.authorUid != user?.uid }
    val notesForMe = staffNotes.count { it.createdAt > notesSeen && (user?.uid ?: "") in it.mentions }

    Screen(padding) {
        item { com.nmconnect.ui.common.UpdateBanner() }
        item {
            Column(Modifier.padding(vertical = 4.dp)) {
                Text(Dates.date(Dates.millis(today)), style = MaterialTheme.typography.titleMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                Text(if (myName.isBlank()) "Hello" else "Hello, $myName", style = MaterialTheme.typography.headlineMedium)
            }
        }
        item {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf(
                    listOf(
                        Nav("Day list", "today", Icons.Filled.Today), Nav("Scan requests", "requests", Icons.Filled.Inbox),
                        Nav("Planning", "calendar", Icons.Filled.EditCalendar),
                    ),
                    listOf(
                        Nav("Reports", "collect", Icons.Filled.Description), Nav("Follow-ups", "followups", Icons.Filled.Update),
                        Nav("Teleconsult", "consults", Icons.AutoMirrored.Filled.Chat, consultWaiting),
                    ),
                    listOf(
                        Nav("OPD bookings", "requests", Icons.Filled.MedicalServices), Nav("Therapy", "therapy", Icons.Filled.LocalHospital),
                        Nav("Patients", "patients", Icons.Filled.Groups),
                    ),
                    listOf(
                        Nav("Statistics", "stats", Icons.Filled.BarChart), Nav("Team board", "team", Icons.Filled.Forum, boardNew),
                        Nav("Staff notes", "staffnotes", Icons.Filled.EditNote, notesForMe),
                    ),
                ).forEach { row ->
                    Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        row.forEach { n ->
                            com.nmconnect.ui.common.Tile3D(n.label, n.icon, Modifier.weight(1f), n.badge) {
                                com.nmconnect.ui.goToTab(nav, n.route, "home")
                            }
                        }
                        repeat(3 - row.size) { androidx.compose.foundation.layout.Spacer(Modifier.weight(1f)) }
                    }
                }
            }
        }
        item {
            val done = todayList.count { it.status == AppointmentStatus.COMPLETED || it.status == AppointmentStatus.REPORT_READY }
            val inDept = todayList.count { it.status == AppointmentStatus.CHECKED_IN }
            InfoCard(highlight = true, onClick = { com.nmconnect.ui.goToTab(nav, "today", "home") }) {
                Text("Today", style = MaterialTheme.typography.titleMedium)
                Text("${todayList.size} booked · $inDept in the department · $done done", style = MaterialTheme.typography.bodyLarge)
                val byType = todayList.groupBy { it.type }.entries.joinToString(" · ") { "${it.key.label} ${it.value.size}" }
                if (byType.isNotBlank()) Muted(byType)
            }
        }
        item {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                ToneKey()
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    StatTile("Scan requests", "${waiting.size}", Modifier.weight(1f), "PET $petWaiting · Gamma $gammaWaiting", if (urgent > 0) Tone.URGENT else action(waiting.size)) { com.nmconnect.ui.goToTab(nav, "requests", "home") }
                    StatTile("Ward / ICU / urgent", "$urgent", Modifier.weight(1f), null, if (urgent > 0) Tone.URGENT else Tone.NONE) { com.nmconnect.ui.goToTab(nav, "requests", "home") }
                }
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    StatTile("Not yet confirmed", "${unconfirmed.size}", Modifier.weight(1f), "Next 2 days", action(unconfirmed.size)) { nav.navigate("unconfirmed") }
                    StatTile("Reports to publish", "$toReport", Modifier.weight(1f), null, action(toReport)) { com.nmconnect.ui.goToTab(nav, "today", "home") }
                }
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    StatTile("Hard copies to collect", "$toCollect", Modifier.weight(1f), null) { nav.navigate("collect") }
                    StatTile("Follow-ups due", "$followDue", Modifier.weight(1f), if (needFollowUp > 0) "$needFollowUp not followed up" else null, action(followDue)) { nav.navigate("followups") }
                }
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    StatTile("Teleconsults waiting", "$consultWaiting", Modifier.weight(1f), null, action(consultWaiting)) { nav.navigate("consults") }
                    StatTile("OPD & change requests", "${changes + opdRequests + claimed}", Modifier.weight(1f),
                        "$changes change · $opdRequests OPD · $claimed free slot", action(changes + opdRequests + claimed)) { com.nmconnect.ui.goToTab(nav, "requests", "home") }
                }
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    StatTile("Therapy in 2 weeks", "$therapySoon", Modifier.weight(1f), null) { nav.navigate("therapy") }
                    StatTile("New documents", "$newDocs", Modifier.weight(1f), null, action(newDocs)) { com.nmconnect.ui.goToTab(nav, "patients", "home") }
                }
            }
        }
        item { SectionTitle("Coming scan days") }
        item { NextScanDays(appts, scanDays) { nav.navigate("calendar") } }
        storage.firstOrNull()?.takeIf { user?.admin == true }?.let { t -> item { StorageCard(t, reports) { nav.navigate("storage") } } }
    }
}

/** Space used on the free plan (1 GB), amber from 70 %, red from 90 %. Tap to open Storage & archive. */
@Composable
private fun StorageCard(t: com.nmconnect.data.StorageTally, reports: List<Report>, onOpen: () -> Unit) {
    val share = t.share.toFloat()
    val color = when {
        t.share >= com.nmconnect.data.StorageTally.DANGER_AT -> MaterialTheme.colorScheme.error
        t.share >= com.nmconnect.data.StorageTally.WARN_AT -> androidx.compose.ui.graphics.Color(0xFFE8A33D)
        else -> MaterialTheme.colorScheme.secondary
    }
    val ready = t.archiveReady(reports).size
    val asked = reports.count { it.isArchived && it.reRequestedAt > 0 }
    InfoCard(highlight = t.share >= com.nmconnect.data.StorageTally.WARN_AT || asked > 0, onClick = onOpen) {
        Text("App storage", style = MaterialTheme.typography.titleMedium)
        Text("${com.nmconnect.data.StorageTally.mb(t.usedEstimate)} of 1 GB used (estimate) · ${(t.share * 100).toInt()}%")
        androidx.compose.material3.LinearProgressIndicator(
            progress = { share.coerceIn(0f, 1f) }, color = color, modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp),
        )
        when {
            t.share >= com.nmconnect.data.StorageTally.DANGER_AT -> Text("Almost full. Please archive old reports now.", color = MaterialTheme.colorScheme.error, fontWeight = FontWeight.SemiBold)
            t.share >= com.nmconnect.data.StorageTally.WARN_AT -> Text("Over 70% full. Archiving old reports will free space.", fontWeight = FontWeight.SemiBold)
        }
        if (asked > 0) Text("$asked patient${if (asked > 1) "s" else ""} asked for an archived report again.", fontWeight = FontWeight.SemiBold)
        Muted(if (ready > 0) "$ready old report PDF${if (ready > 1) "s are" else " is"} ready to archive. Tap to review them." else "No reports are old enough to archive yet.")
    }
}

/** The next few PET / gamma scan days with how many patients are planned on each. */
@Composable
private fun NextScanDays(appts: List<Appointment>, scanDays: List<ScanDays>, onClick: () -> Unit) {
    val fdg = scanDays.firstOrNull { it.type == ServiceType.PET_CT_FDG } ?: ScanDays.default(ServiceType.PET_CT_FDG)
    val days = generateSequence(Dates.today()) { it.plusDays(1) }.take(21).filter { fdg.isScanDay(it) }.take(4).toList()
    InfoCard(onClick = onClick) {
        Text("FDG PET-CT", fontWeight = FontWeight.SemiBold)
        days.forEach { d ->
            val n = appts.count { it.type == ServiceType.PET_CT_FDG && it.isPlanned && it.status != AppointmentStatus.CANCELLED && Dates.toLocalDate(it.dateTime) == d }
            Text(Dates.date(Dates.millis(d)), style = MaterialTheme.typography.bodyMedium, modifier = Modifier.padding(top = 4.dp))
            CapacityBar(n, fdg.capacity)
        }
        val gamma = appts.filter { it.type.category == ServiceCategory.GAMMA && it.isPlanned && it.isActive && it.dateTime > System.currentTimeMillis() }
        if (gamma.isNotEmpty()) {
            Text("Gamma", fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(top = 6.dp))
            gamma.groupBy { Dates.toLocalDate(it.dateTime) }.toSortedMap().entries.take(4).forEach { (d, l) ->
                Text("${Dates.date(Dates.millis(d))}: " + l.groupBy { it.type }.entries.joinToString { "${it.key.label} ${it.value.size}" })
            }
        }
    }
}

@Composable
fun UnconfirmedScreen(vm: AppViewModel, padding: PaddingValues) {
    val context = androidx.compose.ui.platform.LocalContext.current
    val appts by vm.appointments.collectAsStateWithLifecycle()
    val people by vm.people.collectAsStateWithLifecycle()
    val today = Dates.today()
    val list = appts.filter { it.isActive && it.isPlanned && it.dateTime > System.currentTimeMillis() && !Dates.toLocalDate(it.dateTime).isAfter(today.plusDays(2)) }
    Screen(padding) {
        item {
            SymbolKey(listOf(
                KeyItem("Not confirmed yet", custom = { ToneDot(MaterialTheme.colorScheme.error, "Not confirmed yet") }),
                KeyItem("Confirmed", Syms.confirmed, SymTone.OK), KeyItem("Call the patient", Icons.Filled.Phone),
            ), help = "Patients get a reminder 2 days before asking them to confirm, and another the day before. Those who haven't confirmed are at the top; tap the phone to call.")
        }
        emptyState(list.isEmpty(), "No visits in the next 2 days.")
        itemsIndexed(list.sortedWith(compareBy({ it.patientConfirmedAt > 0 }, { it.dateTime })), key = { _, a -> a.id }) { i, a ->
            val p = people.firstOrNull { it.id == a.personId }
            val mobile = p?.mobile?.takeIf { it.isNotBlank() }
            ListLine(index = i, open = false, onToggle = null, selected = false, trailing = {
                if (mobile != null) SymButton(Icons.Filled.Phone, "Call $mobile") {
                    runCatching { context.startActivity(android.content.Intent(android.content.Intent.ACTION_DIAL, android.net.Uri.parse("tel:$mobile"))) }
                }
            }) {
                if (a.patientConfirmedAt > 0) SymBadge(Syms.confirmed, SymTone.OK, "Confirmed ${Dates.dateTime(a.patientConfirmedAt)}")
                else ToneDot(MaterialTheme.colorScheme.error, "Not confirmed yet")
                Text(shortDate(a.dateTime) + " " + Dates.time(a.dateTime), style = MaterialTheme.typography.labelMedium, modifier = Modifier.padding(start = 4.dp).width(120.dp))
                ScanKindTag(a.type)
                Hint(a.type.label) { Text(a.patientName, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis) }
            }
        }
    }
}

// ---------------- Planning calendar ----------------

private val scanTypes = ServiceType.entries.filter { it.category == ServiceCategory.PET || it.category == ServiceCategory.GAMMA }

@Composable
fun PlanningCalendarScreen(vm: AppViewModel, nav: NavHostController, padding: PaddingValues) {
    val appts by vm.appointments.collectAsStateWithLifecycle()
    val scanDays by vm.scanDays.collectAsStateWithLifecycle()
    val holidays by vm.holidays.collectAsStateWithLifecycle()
    val people by vm.people.collectAsStateWithLifecycle()
    val doctors by vm.doctors.collectAsStateWithLifecycle()
    val busy by vm.busy.collectAsStateWithLifecycle()
    var category by rememberSaveable { mutableStateOf(ServiceCategory.PET) }
    var type by rememberSaveable { mutableStateOf(ServiceType.PET_CT_FDG) }
    var month by rememberSaveable { mutableStateOf(YearMonth.now().toString()) }
    var selectedDay by rememberSaveable { mutableStateOf<Long?>(null) }
    var editPattern by rememberSaveable { mutableStateOf(false) }
    var pickingId by rememberSaveable { mutableStateOf<String?>(null) }
    var dropOn by remember { mutableStateOf<LocalDate?>(null) }
    val picking = appts.firstOrNull { it.id == pickingId }
    // Index of the month heading in the list below: chips, scan type, patient board, [FDG suggestions], [picking card], usual days.
    val calendarIndex = 4 + (if (category == ServiceCategory.PET) 1 else 0) + (if (picking != null && dropOn == null) 1 else 0)
    // Drag and drop, as on the web: hold a patient's line, drag it onto a day in the calendar.
    val listState = rememberLazyListState()
    val haptic = LocalHapticFeedback.current
    val density = LocalDensity.current
    val ym = YearMonth.parse(month)
    var dragging by remember { mutableStateOf<Appointment?>(null) }
    var dragAt by remember { mutableStateOf(Offset.Zero) } // finger, in the frame below
    var touchAt by remember { mutableStateOf(Offset.Zero) }
    var week by remember { mutableStateOf<Int?>(null) } // the calendar row in use; kept while the thumb is below or above the calendar
    var frame by remember { mutableStateOf<LayoutCoordinates?>(null) }
    var barHeight by remember { mutableStateOf(0) }
    val dayBounds = remember { mutableStateMapOf<LocalDate, Rect>() } // calendar days on screen, in root coordinates
    val pending by vm.pendingDrop.collectAsStateWithLifecycle()
    fun weekOf(d: LocalDate) = (d.dayOfMonth - 1 + d.withDayOfMonth(1).dayOfWeek.value - 1) / 7 // row in its month
    fun toFrame(r: Rect): Rect? {
        val f = frame?.takeIf { it.isAttached } ?: return null
        return r.translate(-f.localToRoot(Offset.Zero))
    }
    /** The row under the finger, if the finger is over the calendar (up or down a little counts too). */
    fun weekUnder(at: Offset): Int? {
        val rows = dayBounds.entries.mapNotNull { (d, r) -> toFrame(r)?.let { weekOf(d) to it } }.groupBy({ it.first }, { it.second })
        if (rows.isEmpty()) return null
        val top = rows.values.minOf { l -> l.minOf { it.top } }; val bottom = rows.values.maxOf { l -> l.maxOf { it.bottom } }
        if (at.y < top - 8f || at.y > bottom + 8f) return null
        return rows.entries.minBy { (_, l) -> kotlin.math.abs(l.first().center.y - at.y) }.key
    }
    /**
     * The day the patient will land on. Left-right, the weekday column nearest the thumb wins wherever the thumb is,
     * so it never has to sit on the small date; the row is the one last under the thumb (to start with, this week).
     */
    fun cellAt(at: Offset): LocalDate? {
        if (dayBounds.isEmpty() || frame?.isAttached != true) return null
        val cols = dayBounds.entries.groupBy({ it.key.dayOfWeek.value }, { it.value })
        val origin = frame!!.localToRoot(Offset.Zero)
        val dow = cols.entries.minBy { (_, l) -> kotlin.math.abs(l.first().center.x - origin.x - at.x) }.key
        val today = Dates.today()
        val shown = YearMonth.from(dayBounds.keys.first())
        val row = week ?: weekOf(when {
            YearMonth.from(today) == shown -> today
            shown.atDay(1).isAfter(today) -> shown.atDay(1)
            else -> shown.atEndOfMonth()
        })
        return dayBounds.keys.filter { it.dayOfWeek.value == dow }.minByOrNull { kotlin.math.abs(weekOf(it) - row) }
    }
    val hoverCell = if (dragging != null) cellAt(dragAt) else null
    val hoverDay = hoverCell?.takeIf { !it.isBefore(Dates.today()) }
    LaunchedEffect(hoverCell) { if (hoverCell != null) haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove) }
    /** Same rules as the web: no past days; unplanned → plan on that day; planned → move if it's a different day. */
    fun dropped(a: Appointment, d: LocalDate) {
        selectedDay = d.toEpochDay()
        if (a.isPlanned && Dates.toLocalDate(a.dateTime) == d) return
        pickingId = a.id
        dropOn = d
    }
    LaunchedEffect(dragging != null) {
        if (dragging == null) return@LaunchedEffect
        // Bring the month into view under the patient bar, so the days are on screen without a long drag down the list.
        val reserve = barHeight + with(density) { 72.dp.toPx() } // patient bar + room for the arrow and its label
        fun grid(): Rect? = dayBounds.values.mapNotNull { toFrame(it) }.reduceOrNull { x, y -> Rect(minOf(x.left, y.left), minOf(x.top, y.top), maxOf(x.right, y.right), maxOf(x.bottom, y.bottom)) }
        val h0 = frame?.size?.height?.toFloat() ?: 0f
        val g0 = grid()
        when {
            g0 == null || g0.bottom < 0f || g0.top > h0 -> { listState.animateScrollToItem(calendarIndex - 1); withFrameNanos { } }
            g0.top < reserve || g0.bottom > h0 -> listState.animateScrollBy(if (g0.top < reserve) g0.top - reserve else minOf(g0.bottom - h0, g0.top - reserve))
        }
        grid()?.let { g -> if (g.top < reserve) listState.animateScrollBy(g.top - reserve) }
        // Then scroll only while the thumb is near an edge and part of the calendar is still out of sight.
        val edge = with(density) { 96.dp.toPx() }
        val fast = with(density) { 14.dp.toPx() }
        while (dragging != null) {
            val h = frame?.size?.height?.toFloat() ?: 0f
            val y = dragAt.y
            val g = grid()
            val step = when {
                h <= 0f || g == null -> 0f
                y < edge && g.top < reserve -> -fast * ((edge - y) / edge).coerceIn(0f, 1f)
                y > h - edge && g.bottom > h -> fast * ((y - (h - edge)) / edge).coerceIn(0f, 1f)
                else -> 0f
            }
            if (step != 0f) { listState.scrollBy(step); withFrameNanos { } }
            else snapshotFlow { dragAt to dragging }.drop(1).first() // wait for the finger to move
        }
    }
    val config = scanDays.firstOrNull { it.type == type } ?: ScanDays.default(type)
    val holidayDates = holidays.map { Dates.toLocalDate(it.date) }.toSet()
    val planned = appts.filter { it.type == type && it.isPlanned && it.status != AppointmentStatus.CANCELLED && it.status != AppointmentStatus.NO_SHOW }
    val countByDay = planned.groupingBy { Dates.toLocalDate(it.dateTime) }.eachCount()
    val waiting = planningOrder(appts.filter { it.type == type && !it.isPlanned && it.status == AppointmentStatus.REQUESTED })
    val day = selectedDay?.let { LocalDate.ofEpochDay(it) }

    Box(
        Modifier.padding(padding).fillMaxSize()
            .onGloballyPositioned { frame = it }
            .pointerInput(Unit) {
                // Watches every touch before the list does. Once a line is being dragged, the finger moves the
                // patient instead of scrolling, and lifting it drops the patient on the day underneath.
                awaitPointerEventScope {
                    while (true) {
                        val e = awaitPointerEvent(PointerEventPass.Initial)
                        val c = e.changes.firstOrNull() ?: continue
                        touchAt = c.position
                        val a = dragging ?: continue
                        dragAt = c.position
                        weekUnder(c.position)?.let { week = it }
                        e.changes.forEach { it.consume() }
                        if (!c.pressed) {
                            val d = cellAt(c.position)?.takeIf { !it.isBefore(Dates.today()) }
                            dragging = null
                            if (d != null) dropped(a, d)
                        }
                    }
                }
            },
    ) {
    LazyColumn(
        state = listState,
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        item { ChoiceChips(listOf(ServiceCategory.PET, ServiceCategory.GAMMA), category, { it.label }) { category = it; type = scanTypes.first { t -> t.category == it }; selectedDay = null } }
        item {
            val list = scanTypes.filter { it.category == category }
            if (category == ServiceCategory.PET) com.nmconnect.ui.common.WrapChips(list, type, { it.label }) { type = it; selectedDay = null }
            else com.nmconnect.ui.common.SearchPicker("Choose a gamma scan", list, type, { it.label }, { it.group }, { it.keywords }) { type = it; selectedDay = null }
        }
        item {
            PatientBoard(
                vm, nav, appts.filter { it.type.category == category && it.id != pending?.appointmentId }, people, busy, pickingId,
                onPick = { a ->
                    pickingId = a.id; type = a.type; selectedDay = null
                    if (a.isPlanned) month = YearMonth.from(Dates.toLocalDate(a.dateTime)).toString()
                },
                onDragStart = { a ->
                    haptic.performHapticFeedback(HapticFeedbackType.LongPress)
                    pickingId = null; type = a.type; dragAt = touchAt; week = null; dragging = a
                },
            )
        }
        if (category == ServiceCategory.PET) item { FdgSuggestionsCard(vm, appts, scanDays, holidays, busy) }
        if (picking != null && dropOn == null) item {
            InfoCard(highlight = true) {
                Text(
                    if (picking.isPlanned) "Tap a new day below for ${picking.patientName} (now ${Dates.date(picking.dateTime)})"
                    else "Tap a day below to plan ${picking.patientName}",
                    fontWeight = FontWeight.SemiBold,
                )
                Muted("${picking.type.label}. Shaded days are ${picking.type.label} days.")
                TextButton(onClick = { pickingId = null }) { Text("Cancel") }
            }
        }
        item {
            InfoCard {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text("Usual days: " + config.weekdays.sorted().joinToString { dayNames[it - 1] }.ifBlank { "none set" }, fontWeight = FontWeight.SemiBold)
                        Muted("${waiting.size} waiting to be planned" + if (config.capacity > 0) " · up to ${config.capacity} a day" else "")
                    }
                    TextButton(onClick = { editPattern = !editPattern }) { Text(if (editPattern) "Close" else "Change") }
                }
                if (editPattern) ScanPatternEditor(vm, config) { editPattern = false }
            }
        }
        item(key = "month") {
            Row(verticalAlignment = Alignment.CenterVertically) {
                IconButton(onClick = { month = ym.minusMonths(1).toString() }) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Previous month") }
                Text("${ym.month.getDisplayName(TextStyle.FULL, Locale.getDefault())} ${ym.year}",
                    style = MaterialTheme.typography.titleMedium, modifier = Modifier.weight(1f), textAlign = TextAlign.Center)
                IconButton(onClick = { month = ym.plusMonths(1).toString() }) { Icon(Icons.AutoMirrored.Filled.ArrowForward, "Next month") }
            }
        }
        item(key = "grid") {
            MonthGrid(ym, day, isScanDay = { config.isScanDay(it) && it !in holidayDates }, isClosed = { it in holidayDates || it.dayOfWeek.value == 7 },
                count = { countByDay[it] ?: 0 }, capacity = config.capacity, dropTarget = hoverDay, blocked = hoverCell?.takeIf { hoverDay == null },
                onBounds = { d, r -> if (r == null) dayBounds.remove(d) else dayBounds[d] = r }) {
                if (picking != null && !it.isBefore(Dates.today())) dropOn = it
                selectedDay = it.toEpochDay()
            }
        }
        item { SymbolKey(emptyList(), help = "Shaded days are ${type.label} days. The green number is booked / capacity; red means over capacity. Tap a day to see its patients, add a patient or open an extra day.") }
        if (day != null) {
            item { DayPlanner(vm, nav, type, day, config, planned.filter { Dates.toLocalDate(it.dateTime) == day }, waiting, people, doctors.map { it.name }, busy, day in holidayDates) }
            item {
                val sameModality = appts.filter {
                    it.type.category == category && it.isPlanned && Dates.toLocalDate(it.dateTime) == day &&
                        it.status != AppointmentStatus.CANCELLED && it.status != AppointmentStatus.NO_SHOW
                }
                WorklistCard(category, day, sameModality, people)
            }
        }
    }
    dragging?.let { a ->
        val cell = hoverCell?.let { dayBounds[it] }?.let { toFrame(it) }
        DragOverlay(a, hoverCell, hoverDay != null, cell, dragAt, barHeight)
        DragPatientBar(a, people.firstOrNull { it.id == a.personId }, Modifier.align(Alignment.TopCenter).onSizeChanged { barHeight = it.height })
    }
    pending?.let { p -> UndoBar(p.text, Modifier.align(Alignment.BottomCenter)) { vm.undoDrop() } }
    }
    val target = dropOn
    if (picking != null && target != null) {
        val close = { dropOn = null; pickingId = null }
        if (picking.isPlanned) MoveDialog(vm, picking, config, busy, target, undoable = true) { close() }
        else PlanOnDayDialog(vm, picking, target, config, holidayDates, doctors.map { it.name }, busy, countByDay[target] ?: 0, undoable = true) { close() }
    }
}

/** Light blue patient bar pinned on top while dragging: who is being moved, and for which scan. */
@Composable
private fun DragPatientBar(a: Appointment, person: Person?, modifier: Modifier) {
    val dark = MaterialTheme.colorScheme.surface.luminance() < 0.5f
    val who = listOfNotNull(
        a.patientName,
        person?.takeIf { it.age > 0 }?.let { "${it.age}${it.sex.label.first()}" },
        a.indication.ifBlank { a.diagnosis }.takeIf { it.isNotBlank() },
    ).joinToString(" · ")
    androidx.compose.material3.Surface(
        modifier = modifier.fillMaxWidth().padding(8.dp),
        shape = RoundedCornerShape(12.dp),
        color = if (dark) Color(0xFF16263D) else Color(0xFFE3EEFC),
        contentColor = if (dark) Color(0xFFB5D4F4) else Color(0xFF0C447C),
        shadowElevation = 4.dp,
    ) {
        Column(Modifier.padding(horizontal = 12.dp, vertical = 8.dp)) {
            Text(who, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Text(a.type.label + if (a.isPlanned) " · now ${Dates.dateTime(a.dateTime)}" else "",
                style = MaterialTheme.typography.labelMedium, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
    }
}

/**
 * Drawn over the screen while dragging: a light band from the chosen day down to the thumb, an arrow from the
 * patient bar to that day with "Drop on Thu, 18 Dec" (grey "Can't drop here" over a past day), and the patient's
 * initials under the thumb.
 */
@Composable
private fun DragOverlay(a: Appointment, day: LocalDate?, ok: Boolean, cell: Rect?, finger: Offset, barHeight: Int) {
    val measurer = rememberTextMeasurer()
    val scheme = MaterialTheme.colorScheme
    val dark = scheme.surface.luminance() < 0.5f
    val green = if (dark) Color(0xFF7CC08E) else Color(0xFF3B6D11)
    val pillFill = if (dark) Color(0xFF1F3311) else Color(0xFFEAF3DE)
    val ink = if (ok) green else scheme.onSurfaceVariant
    val fill = if (ok) pillFill else scheme.surfaceContainerHighest
    val label = when {
        day == null -> null
        ok -> "Drop on ${shortDay(day)}"
        else -> "Can't drop here"
    }
    val initials = a.patientName.split(' ').filter { it.isNotBlank() }.take(2).joinToString("") { it.take(1).uppercase() }
    val labelStyle = MaterialTheme.typography.labelLarge.copy(color = ink, fontWeight = FontWeight.SemiBold)
    val ghostStyle = MaterialTheme.typography.labelLarge.copy(color = Color.White, fontWeight = FontWeight.Bold)
    val said = label?.let { "${a.patientName}: $it" } ?: "${a.patientName}: move left or right to choose a day"
    androidx.compose.foundation.Canvas(Modifier.fillMaxSize().semantics { contentDescription = said; liveRegion = LiveRegionMode.Polite }) {
        if (cell != null) {
            // The chosen day is drawn 18% larger and lifted 6 dp (see MonthGrid).
            val w = cell.width * 1.18f; val hh = cell.height * 1.18f
            val top = cell.center.y - hh / 2 - 6.dp.toPx()
            val bandTop = minOf(top - 4.dp.toPx(), finger.y)
            val bandBottom = maxOf(top + hh, finger.y)
            drawRoundRect(
                (if (ok) Color(0xFF1A9B3A) else scheme.outline).copy(alpha = if (dark) 0.18f else 0.10f),
                topLeft = Offset(cell.center.x - w / 2 - 3.dp.toPx(), bandTop),
                size = androidx.compose.ui.geometry.Size(w + 6.dp.toPx(), bandBottom - bandTop),
                cornerRadius = androidx.compose.ui.geometry.CornerRadius(12.dp.toPx()),
            )
            // Arrow from under the patient bar to the top of the chosen day.
            val y1 = barHeight + 8.dp.toPx(); val x2 = cell.center.x; val y2 = top - 6.dp.toPx()
            val x1 = (size.width / 2 + x2) / 2
            val color = if (ok) green else scheme.outline
            if (y2 - y1 > 28.dp.toPx()) {
                val path = Path().apply {
                    moveTo(x1, y1)
                    cubicTo(x1, y1 + (y2 - y1) * 0.6f, x2, y1 + (y2 - y1) * 0.3f, x2, y2 - 8.dp.toPx())
                }
                drawPath(path, color, style = Stroke(width = 2.5.dp.toPx(), cap = androidx.compose.ui.graphics.StrokeCap.Round))
                val head = Path().apply {
                    moveTo(x2, y2); lineTo(x2 - 7.dp.toPx(), y2 - 11.dp.toPx()); lineTo(x2 + 7.dp.toPx(), y2 - 11.dp.toPx()); close()
                }
                drawPath(head, color)
            }
            if (label != null) {
                val t = measurer.measure(label, labelStyle, maxLines = 1)
                val pw = t.size.width + 20.dp.toPx(); val ph = t.size.height + 6.dp.toPx()
                val cx = ((x1 + x2) / 2).coerceIn(pw / 2 + 8.dp.toPx(), size.width - pw / 2 - 8.dp.toPx())
                val cy = if (y2 - y1 > 28.dp.toPx()) (y1 + y2) / 2 else y1 + ph / 2 + 4.dp.toPx()
                val tl = Offset(cx - pw / 2, cy - ph / 2)
                val r = androidx.compose.ui.geometry.CornerRadius(8.dp.toPx())
                val sz = androidx.compose.ui.geometry.Size(pw, ph)
                drawRoundRect(fill, tl, sz, r)
                drawRoundRect(color, tl, sz, r, style = Stroke(1.5.dp.toPx()))
                drawText(t, topLeft = Offset(tl.x + 10.dp.toPx(), tl.y + 3.dp.toPx()))
            }
        }
        // The patient's initials under the thumb.
        drawCircle(green, radius = 23.dp.toPx(), center = finger)
        val g = measurer.measure(initials, ghostStyle, maxLines = 1)
        drawText(g, topLeft = Offset(finger.x - g.size.width / 2f, finger.y - g.size.height / 2f))
    }
}

/** After a drop: "Test 3 planned for Thu, 18 Dec  Undo". Nothing is saved or sent until it goes (6 seconds). */
@Composable
private fun UndoBar(text: String, modifier: Modifier, onUndo: () -> Unit) {
    androidx.compose.material3.Surface(
        modifier = modifier.fillMaxWidth().padding(12.dp),
        shape = RoundedCornerShape(10.dp),
        color = MaterialTheme.colorScheme.inverseSurface,
        contentColor = MaterialTheme.colorScheme.inverseOnSurface,
        shadowElevation = 6.dp,
    ) {
        Row(Modifier.padding(start = 16.dp, end = 4.dp).semantics { liveRegion = LiveRegionMode.Polite }, verticalAlignment = Alignment.CenterVertically) {
            Text(text, Modifier.weight(1f).padding(vertical = 12.dp), maxLines = 2, overflow = TextOverflow.Ellipsis)
            TextButton(onClick = onUndo) { Text("Undo", color = MaterialTheme.colorScheme.inversePrimary, fontWeight = FontWeight.Bold) }
        }
    }
}

@Composable
private fun MonthGrid(
    ym: YearMonth, selected: LocalDate?, isScanDay: (LocalDate) -> Boolean, isClosed: (LocalDate) -> Boolean,
    count: (LocalDate) -> Int, capacity: Int, dropTarget: LocalDate? = null, blocked: LocalDate? = null,
    onBounds: ((LocalDate, Rect?) -> Unit)? = null, onPick: (LocalDate) -> Unit,
) {
    val first = ym.atDay(1)
    val lead = first.dayOfWeek.value - 1
    val cells = List(lead) { null } + (1..ym.lengthOfMonth()).map { ym.atDay(it) }
    val today = Dates.today()
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Row { dayNames.forEach { Text(it.take(2), Modifier.weight(1f), textAlign = TextAlign.Center, style = MaterialTheme.typography.labelMedium) } }
        cells.chunked(7).forEach { week ->
            Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                (0 until 7).forEach { i ->
                    val d = week.getOrNull(i)
                    Box(Modifier.weight(1f).aspectRatio(0.9f).zIndex(if (week.getOrNull(i) == dropTarget && dropTarget != null) 1f else 0f)) {
                        if (d != null) {
                            val scan = isScanDay(d)
                            val n = count(d)
                            val full = capacity in 1 until n
                            val bg = when {
                                isClosed(d) -> Color.Transparent
                                scan -> if (full) MaterialTheme.colorScheme.errorContainer else MaterialTheme.colorScheme.primaryContainer
                                else -> MaterialTheme.colorScheme.surfaceContainer
                            }
                            if (onBounds != null) DisposableEffect(d) { onDispose { onBounds(d, null) } }
                            val drop = d == dropTarget
                            Column(
                                Modifier.fillMaxWidth().aspectRatio(0.9f)
                                    .then(if (onBounds != null) Modifier.onGloballyPositioned { onBounds(d, it.boundsInRoot()) } else Modifier)
                                    // The day that will receive the drop: grows a little, solid green with white text and a dark rim.
                                    .graphicsLayer { if (drop) { scaleX = 1.18f; scaleY = 1.18f; translationY = -6.dp.toPx() } }
                                    .clip(RoundedCornerShape(10.dp)).background(if (drop) PlanColors.planned else bg)
                                    .then(
                                        if (drop) Modifier.border(3.dp, MaterialTheme.colorScheme.onSurface, RoundedCornerShape(10.dp))
                                        else if (d == blocked) Modifier.border(2.dp, MaterialTheme.colorScheme.outline, RoundedCornerShape(10.dp))
                                        else if (d == selected) Modifier.border(2.dp, MaterialTheme.colorScheme.primary, RoundedCornerShape(10.dp)) else Modifier,
                                    )
                                    .clickable { onPick(d) },
                                horizontalAlignment = Alignment.CenterHorizontally,
                                verticalArrangement = Arrangement.Center,
                            ) {
                                Text("${d.dayOfMonth}", fontWeight = if (d == today || drop) FontWeight.Bold else FontWeight.Normal,
                                    color = if (drop) Color.White else if (isClosed(d)) MaterialTheme.colorScheme.outline else MaterialTheme.colorScheme.onSurface)
                                if (n > 0 || (scan && capacity > 0)) Text(
                                    if (capacity > 0) "$n/$capacity" else "$n",
                                    style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.Bold,
                                    color = if (drop) Color.White else if (capacity in 1 until n) MaterialTheme.colorScheme.error else if (n > 0) PlanColors.planned else MaterialTheme.colorScheme.primary,
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun DayPlanner(
    vm: AppViewModel, nav: NavHostController, type: ServiceType, day: LocalDate, config: ScanDays, plannedToday: List<Appointment>,
    waiting: List<Appointment>, people: List<Person>, doctorNames: List<String>, busy: Boolean, isHoliday: Boolean,
) {
    val scanDay = config.isScanDay(day) && !isHoliday
    val isExtra = config.extraDates.any { Dates.toLocalDate(it) == day }
    val isClosed = config.closedDates.any { Dates.toLocalDate(it) == day }
    var selected by rememberSaveable(day.toEpochDay(), type.name) { mutableStateOf(listOf<String>()) }
    var slot by remember(day, type) { mutableStateOf<LocalTime?>(null) }
    var doctor by rememberSaveable(type.name) { mutableStateOf<String?>(null) }
    var openId by rememberSaveable(day.toEpochDay()) { mutableStateOf<String?>(null) }
    val past = day.isBefore(Dates.today())
    InfoCard(highlight = true) {
        Text(Dates.date(Dates.millis(day)), style = MaterialTheme.typography.titleMedium)
        Text(
            when {
                isHoliday -> "Department holiday"
                scanDay && isExtra -> "Extra ${type.label} day"
                scanDay -> "${type.label} day"
                isClosed -> "${type.label} closed on this day"
                else -> "Not a ${type.label} day"
            },
            color = MaterialTheme.colorScheme.primary,
        )
        if (!past && !isHoliday) Row {
            if (!scanDay) TextButton(onClick = {
                vm.saveScanDays(config.copy(extraDates = config.extraDates + Dates.millis(day), closedDates = config.closedDates.filterNot { Dates.toLocalDate(it) == day }))
            }) { Text("Open as an extra day") }
            else TextButton(onClick = {
                vm.saveScanDays(
                    if (isExtra) config.copy(extraDates = config.extraDates.filterNot { Dates.toLocalDate(it) == day })
                    else config.copy(closedDates = config.closedDates + Dates.millis(day))
                )
            }) { Text(if (isExtra) "Remove extra day" else "Close this day") }
        }
        Row(verticalAlignment = Alignment.CenterVertically) { PlanDot(PlanColors.planned); SectionTitle("Planned") }
        CapacityBar(plannedToday.size, config.capacity)
        if (plannedToday.isEmpty()) Muted("No one yet.")
        plannedToday.sortedBy { it.dateTime }.forEachIndexed { i, a ->
            val p = people.firstOrNull { it.id.isNotEmpty() && it.id == a.personId }
            ListLine(
                index = i, open = openId == a.id, onToggle = { openId = if (openId == a.id) null else a.id }, stripe = PlanColors.planned,
                details = {
                    PlanPatientRow(vm, a, p, actions = {
                        if (a.status == AppointmentStatus.CONFIRMED || a.status == AppointmentStatus.REQUESTED) {
                            if (a.source == PatientSource.OPD) TimeButton(vm, a, busy)
                            MoveButton(vm, a, config, busy)
                            UnplanButton(vm, a, busy)
                        }
                    }) { nav.navigate("details/${a.id}") }
                },
            ) {
                Text(Dates.time(a.dateTime), style = MaterialTheme.typography.labelLarge, modifier = Modifier.width(58.dp))
                Text(listOfNotNull(a.patientName, p?.takeIf { it.age > 0 }?.let { "${it.age}${it.sex.label.first()}" }).joinToString(" · "),
                    fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f, fill = false))
                PatientSymbols(a, p)
                if (a.patientConfirmedAt > 0) SymBadge(Syms.confirmed, SymTone.OK, "Patient confirmed they are coming")
            }
        }
        if (!past && !isHoliday) OutlinedButton(onClick = { nav.navigate("addscan/${type.name}/${day.toEpochDay()}") }) {
            Text("+ Add a patient to this day")
        }
        if (scanDay && !past) {
            Row(verticalAlignment = Alignment.CenterVertically) { PlanDot(PlanColors.unplanned); SectionTitle("Unplanned (${waiting.size}), most urgent first") }
            if (waiting.isEmpty()) Muted("No requests waiting for this scan.")
            waiting.forEachIndexed { i, a ->
                val p = people.firstOrNull { it.id.isNotEmpty() && it.id == a.personId }
                ListLine(
                    index = i, open = openId == a.id, onToggle = { openId = if (openId == a.id) null else a.id },
                    selected = openId == a.id || a.id in selected, stripe = PlanColors.unplanned,
                    details = {
                        PlanPatientRow(vm, a, p) { nav.navigate("details/${a.id}") }
                        Muted("Requested ${Dates.date(a.createdAt)}")
                    },
                ) {
                    Checkbox(a.id in selected, { on -> selected = if (on) selected + a.id else selected - a.id })
                    Text(listOfNotNull(a.patientName, p?.takeIf { it.age > 0 }?.let { "${it.age}${it.sex.label.first()}" }).joinToString(" · "),
                        fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f, fill = false))
                    PatientSymbols(a, p)
                }
            }
            if (selected.isNotEmpty()) {
                ChoiceChips(Dates.slots, slot, { Dates.slotLabel(it) }) { slot = it }
                if (doctorNames.isNotEmpty()) ChoiceChips(doctorNames, doctor, { it }) { doctor = it }
                val t = slot
                Button(
                    enabled = !busy && t != null,
                    onClick = {
                        if (t != null) vm.plan(waiting.filter { it.id in selected }, Dates.millis(day, t), doctor.orEmpty()) { selected = emptyList() }
                    },
                ) { Text("Plan ${selected.size} and notify") }
            }
        }
    }
}

@Composable
private fun ScanPatternEditor(vm: AppViewModel, config: ScanDays, onDone: () -> Unit) {
    var days by rememberSaveable(config.type.name) { mutableStateOf(config.weekdays) }
    var cap by rememberSaveable(config.type.name) { mutableStateOf(if (config.capacity > 0) config.capacity.toString() else "") }
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Muted("Days ${config.type.label} is usually done")
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(4.dp)) {
            dayNames.forEachIndexed { i, label ->
                val d = i + 1
                androidx.compose.material3.FilterChip(selected = d in days, onClick = { days = if (d in days) days - d else days + d },
                    label = { Text(label.take(2)) })
            }
        }
        if (config.type == ServiceType.PET_CT_FDG) {
            val r = rememberFdgRules(vm)
            Muted("${r.opdPerDay} OPD + ${r.wardPerDay} ward/ICU a day (Manage → FDG planning).")
        } else OutlinedTextField(cap, { cap = it.filter { c -> c.isDigit() }.take(3) }, label = { Text("Patients per day (optional)") }, singleLine = true)
        Button(onClick = {
            vm.saveScanDays(config.copy(weekdays = days.sorted(), capacity = if (config.type == ServiceType.PET_CT_FDG) config.capacity else cap.toIntOrNull() ?: 0)); onDone()
        }) { Text("Save") }
    }
}

// ---------------- Report collection ----------------

@Composable
fun CollectionScreen(vm: AppViewModel, padding: PaddingValues) {
    val reports by vm.reports.collectAsStateWithLifecycle()
    var query by rememberSaveable { mutableStateOf("") }
    var marking by remember { mutableStateOf<Report?>(null) }
    val match = { r: Report -> query.isBlank() || r.patientName.contains(query, true) || r.title.contains(query, true) }
    val people by vm.people.collectAsStateWithLifecycle()
    val accounts by vm.patients.collectAsStateWithLifecycle()
    val (waiting, collected) = reports.filter(match).partition { it.collectedAt == 0L }
    Screen(padding) {
        item { OutlinedTextField(query, { query = it }, label = { Text("Search patient or scan") }, singleLine = true, modifier = Modifier.fillMaxWidth()) }
        item { SectionTitle("Awaiting collection (${waiting.size})") }
        emptyState(waiting.isEmpty(), "All signed reports have been collected.")
        val callAbout = waiting.associate { it.id to com.nmconnect.data.ReportCall.mobileFor(it, people, accounts) }
        val keys = listOfNotNull(
            KeyItem("Hand over with the images", Icons.Filled.Image, SymTone.WARN).takeIf { waiting.any { it.isGamma } },
            KeyItem("iPhone app: call to say it's ready", Icons.Filled.Phone).takeIf { callAbout.values.any { it != null } },
        )
        if (keys.isNotEmpty()) item {
            SymbolKey(keys, help = "Patients on the iPhone app may not get the alert that their report is ready, so phone them. The symbol is only a reminder; long-press it for the number.")
        }
        itemsIndexed(waiting, key = { _, r -> r.id }) { i, r ->
            ListLine(index = i, open = false, onToggle = null, selected = false, trailing = {
                // A reminder only (not a button): long-press says why and gives the number.
                callAbout[r.id]?.let { mobile ->
                    SymBadge(Icons.Filled.Phone, SymTone.INFO, "Uses the iPhone app, which may not alert them. Call $mobile to say the report is ready.")
                }
                SmallAction("Collected") { marking = r }
            }) {
                Text(shortDate(r.readyAt), style = MaterialTheme.typography.labelMedium, modifier = Modifier.width(84.dp))
                Hint(r.title) {
                    Text("${r.patientName.ifBlank { "Patient" }} · ${r.title}", fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                }
                if (r.isGamma) SymBadge(Icons.Filled.Image, SymTone.WARN, "Hand over with the images")
            }
        }
        if (collected.isNotEmpty()) {
            item { SectionTitle("Collected") }
            itemsIndexed(collected.sortedByDescending { it.collectedAt }.take(50), key = { _, r -> "c" + r.id }) { i, r ->
                val by = "Collected ${Dates.dateTime(r.collectedAt)} by ${r.collectedBy}" + if (r.collectedByMobile.isNotBlank()) " (${r.collectedByMobile})" else ""
                ListLine(index = i, open = false, onToggle = null, selected = false) {
                    Text(shortDate(r.collectedAt), style = MaterialTheme.typography.labelMedium, modifier = Modifier.width(84.dp))
                    Hint(by) {
                        Text("${r.patientName.ifBlank { "Patient" }} · ${r.title}", maxLines = 1, overflow = TextOverflow.Ellipsis)
                    }
                    Text(" · ${r.collectedBy}", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1)
                }
            }
        }
    }
    marking?.let { r -> CollectDialog(r, onDismiss = { marking = null }) { by, mobile -> vm.markCollected(r, by, mobile) { marking = null } } }
}

@Composable
private fun CollectDialog(r: Report, onDismiss: () -> Unit, onSave: (String, String) -> Unit) {
    var self by remember { mutableStateOf(true) }
    var name by remember { mutableStateOf("") }
    var mobile by remember { mutableStateOf("") }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Report collected") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("${r.patientName} · ${r.title}")
                ChoiceChips(listOf(true, false), self, { if (it) "By the patient" else "By someone else" }) { self = it }
                if (!self) {
                    OutlinedTextField(name, { name = it }, label = { Text("Collector's name") }, singleLine = true)
                    OutlinedTextField(mobile, { mobile = com.nmconnect.data.Mobile.typed(it) }, label = { Text("Collector's mobile (10 digits)") }, singleLine = true,
                        isError = com.nmconnect.data.Mobile.isBad(mobile),
                        supportingText = { if (com.nmconnect.data.Mobile.isBad(mobile)) Text(com.nmconnect.data.Mobile.problem(mobile)) },
                        keyboardOptions = androidx.compose.foundation.text.KeyboardOptions(keyboardType = androidx.compose.ui.text.input.KeyboardType.Number))
                }
                Muted("Today's date and time are recorded automatically.")
            }
        },
        confirmButton = {
            TextButton(enabled = self || (name.isNotBlank() && com.nmconnect.data.Mobile.isValid(mobile)),
                onClick = { if (self) onSave("Self", "") else onSave(name.trim(), com.nmconnect.data.Mobile.ten(mobile)) }) { Text("Save") }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } },
    )
}

// ---------------- Follow-ups ----------------

/** Scans done in the last year: the patients we follow up. */
fun scannedForFollowUp(appts: List<Appointment>): List<Appointment> {
    val since = System.currentTimeMillis() - 365 * DAY
    return appts.filter {
        it.isScan && it.isPlanned && it.dateTime > since &&
            (it.status == AppointmentStatus.COMPLETED || it.status == AppointmentStatus.REPORT_READY)
    }.sortedByDescending { it.dateTime }
}

private enum class FollowFilter(val label: String) { DUE("Due"), ASKED("Asked patients"), NEW("Not followed up"), OPEN("Open"), CLOSED("Closed") }

@Composable
fun FollowUpsScreen(vm: AppViewModel, nav: NavHostController, padding: PaddingValues) {
    val appts by vm.appointments.collectAsStateWithLifecycle()
    val followUps by vm.followUps.collectAsStateWithLifecycle()
    val requests by vm.followUpRequests.collectAsStateWithLifecycle()
    var filter by rememberSaveable { mutableStateOf(FollowFilter.DUE) }
    var query by rememberSaveable { mutableStateOf("") }
    val scanned = scannedForFollowUp(appts)
    val byAppt = followUps.associateBy { it.appointmentId }
    val tomorrow = Dates.millis(Dates.today().plusDays(1))
    val list = scanned.filter { a ->
        val f = byAppt[a.id]
        when (filter) {
            FollowFilter.DUE -> f != null && f.status == FollowUpStatus.OPEN && f.nextDate in 1 until tomorrow
            FollowFilter.ASKED -> false
            FollowFilter.NEW -> f == null
            FollowFilter.OPEN -> f != null && f.status == FollowUpStatus.OPEN
            FollowFilter.CLOSED -> f != null && f.status == FollowUpStatus.CLOSED
        } && (query.isBlank() || a.patientName.contains(query, true) || a.type.label.contains(query, true))
    }
    Screen(padding) {
        item { ChoiceChips(FollowFilter.entries, filter, { it.label }) { filter = it } }
        item { OutlinedTextField(query, { query = it }, label = { Text("Search patient or scan") }, singleLine = true, modifier = Modifier.fillMaxWidth()) }
        if (filter == FollowFilter.ASKED) {
            val asked = requests.filter { query.isBlank() || it.patientName.contains(query, true) || it.type.label.contains(query, true) }
                .sortedWith(compareBy({ it.status != com.nmconnect.data.FollowUpRequestStatus.ANSWERED }, { -maxOf(it.createdAt, it.lastReplyAt) }))
            item { Muted("Questions sent to patients from the reporting apps or from here. Replies first.") }
            emptyState(asked.isEmpty(), "No questions sent yet.")
            items(asked, key = { "r" + it.id }) { r -> com.nmconnect.ui.common.FollowUpListItem(r, forStaff = true) { nav.navigate("fu/${r.id}") } }
            return@Screen
        }
        item {
            SymbolKey(listOf(
                KeyItem("Not followed up yet", custom = { ToneDot(MaterialTheme.colorScheme.error, "Not followed up yet") }),
                KeyItem("Follow-up open", custom = { ToneDot(PlanColors.unplanned, "Follow-up open") }),
                KeyItem("Closed", custom = { ToneDot(PlanColors.planned, "Closed") }),
                KeyItem("Asked by the reporting app", Icons.Filled.Star),
            ), help = "Each line: scan date, patient, scan, and the next follow-up date. Tap a line to open the follow-up.")
        }
        emptyState(list.isEmpty(), "No patients here.")
        itemsIndexed(list, key = { _, a -> a.id }) { i, a ->
            val f = byAppt[a.id]
            ListLine(index = i, open = false, selected = false, onToggle = { nav.navigate("followup/${a.id}") }, trailing = {
                Text(if (f != null && f.nextDate > 0) "Next ${shortDate(f.nextDate)}" else "", style = MaterialTheme.typography.labelMedium)
                Text(" ▸", color = MaterialTheme.colorScheme.onSurfaceVariant)
            }) {
                when {
                    f == null -> ToneDot(MaterialTheme.colorScheme.error, "Not followed up yet")
                    f.status == FollowUpStatus.CLOSED -> ToneDot(PlanColors.planned, "Closed")
                    else -> ToneDot(PlanColors.unplanned, "Follow-up open")
                }
                Text(shortDate(a.dateTime), style = MaterialTheme.typography.labelMedium, modifier = Modifier.width(84.dp))
                ScanKindTag(a.type)
                val hint = listOfNotNull(a.type.label, f?.histopathStatus?.takeIf { it.isNotBlank() }?.let { "Histopath: $it" },
                    f?.presentCondition?.takeIf { it.isNotBlank() }?.let { "Condition: $it" },
                    f?.updatedBy?.takeIf { it.isNotBlank() }?.let { "Updated ${shortDate(f.updatedAt)} by $it" }).joinToString(" · ")
                Hint(hint) {
                    Text(a.patientName, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                }
                if (f?.source == "REPORTER") SymBadge(Icons.Filled.Star, SymTone.INFO, "Asked by the reporting app" + if (f.reason.isNotBlank()) ": ${f.reason}" else "")
            }
        }
    }
}

private val histopathOptions = listOf("Awaited", "Received", "Not done", "Not applicable")

@Composable
fun FollowUpScreen(vm: AppViewModel, nav: NavHostController, padding: PaddingValues, appointmentId: String) {
    val appts by vm.appointments.collectAsStateWithLifecycle()
    val followUps by vm.followUps.collectAsStateWithLifecycle()
    val people by vm.people.collectAsStateWithLifecycle()
    val busy by vm.busy.collectAsStateWithLifecycle()
    val a = appts.firstOrNull { it.id == appointmentId }
    val existing = followUps.firstOrNull { it.appointmentId == appointmentId }
    val key = appointmentId + (existing?.id ?: "")
    var histo by rememberSaveable(key) { mutableStateOf(existing?.histopathStatus.orEmpty()) }
    var investigations by rememberSaveable(key) { mutableStateOf(existing?.investigations.orEmpty()) }
    var condition by rememberSaveable(key) { mutableStateOf(existing?.presentCondition.orEmpty()) }
    var notes by rememberSaveable(key) { mutableStateOf(existing?.notes.orEmpty()) }
    var next by remember(key) { mutableStateOf(existing?.nextDate?.takeIf { it > 0 }?.let { Dates.toLocalDate(it) }) }
    var closed by rememberSaveable(key) { mutableStateOf(existing?.status == FollowUpStatus.CLOSED) }
    Screen(padding) {
        if (a == null) { item { Text("Scan not found.") }; return@Screen }
        val p = people.firstOrNull { it.id == a.personId }
        item {
            InfoCard {
                Text(a.patientName, style = MaterialTheme.typography.titleMedium)
                personLine(p)?.let { Muted(it) }
                p?.mobile?.takeIf { it.isNotBlank() }?.let { Muted("Mobile: $it") }
                Text("${a.type.label} · ${Dates.date(a.dateTime)}")
            }
        }
        item { SectionTitle("Histopathology report") }
        item { ChoiceChips(histopathOptions, histo.takeIf { it in histopathOptions }, { it }) { histo = it } }
        item { OutlinedTextField(histo, { histo = it }, label = { Text("Histopath status / result") }, modifier = Modifier.fillMaxWidth(), minLines = 1) }
        item { OutlinedTextField(investigations, { investigations = it }, label = { Text("Other investigations (done / not done, results)") }, modifier = Modifier.fillMaxWidth(), minLines = 2) }
        item { OutlinedTextField(condition, { condition = it }, label = { Text("Present condition") }, modifier = Modifier.fillMaxWidth(), minLines = 2) }
        item { OutlinedTextField(notes, { notes = it }, label = { Text("Notes / plan") }, modifier = Modifier.fillMaxWidth(), minLines = 2) }
        item { DateField("Next follow-up", next, { next = it }, selectable = { !it.isBefore(Dates.today()) }) }
        item { ChoiceChips(listOf(false, true), closed, { if (it) "Closed" else "Open" }) { closed = it } }
        item {
            Button(
                enabled = !busy,
                onClick = {
                    vm.saveFollowUp(
                        (existing ?: FollowUp()).copy(
                            appointmentId = a.id, patientId = a.patientId, personId = a.personId, patientName = a.patientName, type = a.type,
                            histopathStatus = histo.trim(), investigations = investigations.trim(), presentCondition = condition.trim(),
                            notes = notes.trim(), nextDate = next?.let { Dates.millis(it) } ?: 0L,
                            status = if (closed) FollowUpStatus.CLOSED else FollowUpStatus.OPEN,
                        )
                    ) { nav.popBackStack() }
                },
                modifier = Modifier.fillMaxWidth(),
            ) { Text("Save follow-up") }
        }
        item { AskPatientCard(vm, nav, a, busy) }
    }
}

private data class Nav(val label: String, val route: String, val icon: androidx.compose.ui.graphics.vector.ImageVector, val badge: Int = 0)

/** "Move to another day": pick the new day and time, add an optional reason; the patient is told gently. */
@Composable
private fun MoveButton(vm: AppViewModel, a: Appointment, config: ScanDays, busy: Boolean) {
    var open by remember { mutableStateOf(false) }
    RowAction("Move day", enabled = !busy) { open = true }
    if (open) MoveDialog(vm, a, config, busy, null) { open = false }
}

@Composable
internal fun MoveDialog(vm: AppViewModel, a: Appointment, config: ScanDays, busy: Boolean, initial: LocalDate?, undoable: Boolean = false, onClose: () -> Unit) {
    val holidays by vm.holidays.collectAsStateWithLifecycle()
    var date by remember { mutableStateOf(initial) }
    var time by remember { mutableStateOf<LocalTime?>(Dates.toLocalDateTime(a.dateTime).toLocalTime()) }
    var reason by remember { mutableStateOf("") }
    val holidayDates = holidays.map { Dates.toLocalDate(it.date) }.toSet()
    AlertDialog(
        onDismissRequest = onClose,
        title = { Text("Move ${a.patientName}") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Muted("Now: ${Dates.dateTime(a.dateTime)}")
                DateField("New date", date, { date = it }, selectable = { d ->
                    !d.isBefore(Dates.today()) && d !in holidayDates && d != Dates.toLocalDate(a.dateTime)
                })
                date?.let { d -> if (!config.isScanDay(d)) Muted("Note: this is not a usual ${a.type.label} day.") }
                com.nmconnect.ui.common.WrapChips(Dates.slots, time, { Dates.slotLabel(it) }) { time = it }
                OutlinedTextField(reason, { reason = it }, label = { Text("Reason (optional, shown to the patient)") },
                    modifier = Modifier.fillMaxWidth(), minLines = 2)
                Muted("The patient gets a gentle message with the new date, the reason, and an apology for the change.")
            }
        },
        confirmButton = {
            val d = date; val t = time
            Button(enabled = !busy && d != null && t != null, onClick = {
                if (d != null && t != null) {
                    val at = Dates.millis(d, t); val why = reason.trim()
                    if (undoable) { vm.dropLater(a.id, "${a.patientName} moved to ${shortDay(d)}") { vm.moveAppointment(a, at, why) }; onClose() }
                    else vm.moveAppointment(a, at, why) { onClose() }
                }
            }) { Text("Move and tell the patient") }
        },
        dismissButton = { TextButton(onClick = onClose) { Text("Cancel") } },
    )
}

/** Export the day's patients as a worklist for the PET/CT or gamma reporting app. */
@Composable
private fun WorklistCard(category: ServiceCategory, day: LocalDate, appts: List<Appointment>, people: List<Person>) {
    val context = androidx.compose.ui.platform.LocalContext.current
    InfoCard {
        Text("Worklist for the ${if (category == ServiceCategory.PET) "PET/CT" else "gamma"} reporting app", fontWeight = FontWeight.SemiBold)
        Muted(
            if (appts.isEmpty()) "No ${category.label} patients planned on ${Dates.date(Dates.millis(day))}."
            else "${appts.size} patient${if (appts.size == 1) "" else "s"} on ${Dates.date(Dates.millis(day))}, all ${category.label} scans. " +
                "Open the CSV in the reporting app with Import worklist."
        )
        Button(
            enabled = appts.isNotEmpty(),
            onClick = { Worklist.share(context, category, day, appts.map { a -> a to people.firstOrNull { it.id == a.personId } }) },
        ) { Text("Export worklist (CSV)") }
    }
}

/** Ask the patient a follow-up question they can answer in the app (with documents); shows earlier questions. */
@Composable
private fun AskPatientCard(vm: AppViewModel, nav: NavHostController, a: Appointment, busy: Boolean) {
    val requests by vm.followUpRequests.collectAsStateWithLifecycle()
    var message by rememberSaveable(a.id) { mutableStateOf(com.nmconnect.data.Messages.FOLLOW_UP_DEFAULT) }
    val mine = requests.filter { it.appointmentId == a.id }
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        SectionTitle("Ask the patient")
        mine.forEach { r -> com.nmconnect.ui.common.FollowUpListItem(r, forStaff = true) { nav.navigate("fu/${r.id}") } }
        OutlinedTextField(message, { message = it }, label = { Text("Message to the patient") }, modifier = Modifier.fillMaxWidth(), minLines = 3)
        OutlinedButton(onClick = { vm.askForFollowUp(a, message.trim()) }, enabled = !busy && message.isNotBlank(), modifier = Modifier.fillMaxWidth()) {
            Text("Send to the patient's app")
        }
        Muted("They can reply and send reports or photos under Follow-up. You'll see the replies here and in Follow-ups → Asked patients.")
    }
}
