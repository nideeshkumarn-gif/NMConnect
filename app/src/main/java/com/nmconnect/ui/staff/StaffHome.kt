package com.nmconnect.ui.staff

import androidx.compose.ui.platform.LocalContext
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.layout.onSizeChanged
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
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.widthIn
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
import androidx.compose.material.icons.filled.QuestionAnswer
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
        p?.locationText?.takeIf { it.isNotBlank() }?.let { Muted("Location: $it") }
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
            else if (onDetails != null) RowAction("Add requisition", onClick = onDetails)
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
fun DashboardScreen(vm: AppViewModel, nav: NavHostController, padding: PaddingValues, desk: com.nmconnect.ui.common.DeskViewModel? = null) {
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
    val questionsWaiting = desk?.enquiries?.collectAsStateWithLifecycle()?.value?.let { com.nmconnect.data.Desk.waiting(it) } ?: 0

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
                // Grouped by kind of work, like the web dashboard's menu: the scan day, then what patients ask of us,
                // then the patient list and records, then the team.
                listOf(
                    listOf(
                        Nav("Day list", "today", Icons.Filled.Today), Nav("Scan requests", "requests", Icons.Filled.Inbox),
                        Nav("Planning", "calendar", Icons.Filled.EditCalendar),
                    ),
                    listOf(
                        Nav("Reports", "collect", Icons.Filled.Description), Nav("Follow-ups", "followups", Icons.Filled.Update),
                        Nav("Therapy", "therapy", Icons.Filled.LocalHospital),
                    ),
                    listOf(
                        Nav("OPD bookings", "requests", Icons.Filled.MedicalServices),
                        Nav("Teleconsult", "consults", Icons.AutoMirrored.Filled.Chat, consultWaiting),
                        Nav("Patient questions", "desk", Icons.Filled.QuestionAnswer, questionsWaiting),
                    ),
                    listOf(
                        Nav("Patients", "patients", Icons.Filled.Groups), Nav("Statistics", "stats", Icons.Filled.BarChart),
                        Nav("Team board", "team", Icons.Filled.Forum, boardNew),
                    ),
                    listOf(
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
    var askDate by remember { mutableStateOf(false) } // "Give a date" / "Move day": the window picks or types the date
    val picking = appts.firstOrNull { it.id == pickingId }
    // Drag and drop, as on the web: hold a patient's line and drag it onto a day. While the finger is down, a
    // calendar panel stays fixed at the bottom of the screen with the whole month in view (nothing scrolls), and a
    // lifted copy of the line follows the finger.
    val listState = rememberLazyListState()
    val haptic = LocalHapticFeedback.current
    val focus = androidx.compose.ui.platform.LocalFocusManager.current
    val ym = YearMonth.parse(month)
    var dragging by remember { mutableStateOf<Appointment?>(null) }
    var dragAt by remember { mutableStateOf(Offset.Zero) } // finger, in the frame below
    var touchAt by remember { mutableStateOf(Offset.Zero) }
    var dragMonth by remember { mutableStateOf(YearMonth.now()) } // month shown in the panel while dragging
    var frame by remember { mutableStateOf<LayoutCoordinates?>(null) }
    val dayBounds = remember { mutableStateMapOf<LocalDate, Rect>() } // panel days on screen, in root coordinates
    val arrowBounds = remember { mutableStateMapOf<Int, Rect>() } // -1 previous month, +1 next month
    val pending by vm.pendingDrop.collectAsStateWithLifecycle()
    fun toFrame(r: Rect): Rect? {
        val f = frame?.takeIf { it.isAttached } ?: return null
        return r.translate(-f.localToRoot(Offset.Zero))
    }
    /** The day under the finger. Gaps between days count as the nearest day; off the calendar there is none. */
    fun cellAt(at: Offset): LocalDate? {
        val cells = dayBounds.mapNotNull { (d, r) -> toFrame(r)?.let { d to it } }
        if (cells.isEmpty()) return null
        cells.firstOrNull { it.second.contains(at) }?.let { return it.first }
        val slack = 6f
        val grid = cells.map { it.second }.reduce { x, y -> Rect(minOf(x.left, y.left), minOf(x.top, y.top), maxOf(x.right, y.right), maxOf(x.bottom, y.bottom)) }
        if (at.x < grid.left - slack || at.x > grid.right + slack || at.y < grid.top - slack || at.y > grid.bottom + slack) return null
        return cells.minBy { (it.second.center - at).getDistanceSquared() }.first
    }
    fun arrowAt(at: Offset): Int = arrowBounds.entries.firstOrNull { (_, r) -> toFrame(r)?.inflate(8f)?.contains(at) == true }?.key ?: 0
    val hoverCell = if (dragging != null) cellAt(dragAt) else null
    val hoverDay = hoverCell?.takeIf { !it.isBefore(Dates.today()) }
    val hoverArrow = if (dragging != null) arrowAt(dragAt).takeIf { it > 0 || dragMonth.isAfter(YearMonth.now()) } ?: 0 else 0
    LaunchedEffect(hoverCell) { if (hoverCell != null) haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove) }
    // Rest on ‹ or › for a moment to turn the month (and keep turning while the finger stays there).
    LaunchedEffect(hoverArrow, dragging != null) {
        if (hoverArrow == 0 || dragging == null) return@LaunchedEffect
        kotlinx.coroutines.delay(550)
        while (true) {
            val next = dragMonth.plusMonths(hoverArrow.toLong())
            if (next.isBefore(YearMonth.now())) break
            dragMonth = next
            haptic.performHapticFeedback(HapticFeedbackType.LongPress)
            kotlinx.coroutines.delay(900)
        }
    }
    /** Same rules as the web: no past days; unplanned → plan on that day; planned → move if it's a different day. */
    fun dropped(a: Appointment, d: LocalDate) {
        month = YearMonth.from(d).toString()
        selectedDay = d.toEpochDay()
        if (a.isPlanned && Dates.toLocalDate(a.dateTime) == d) return
        pickingId = a.id
        dropOn = d
    }
    fun startDrag(a: Appointment) {
        haptic.performHapticFeedback(HapticFeedbackType.LongPress)
        focus.clearFocus() // the keyboard must not cover the calendar
        val now = YearMonth.now()
        val home = if (a.isPlanned) YearMonth.from(Dates.toLocalDate(a.dateTime)) else ym
        dragMonth = if (home.isBefore(now)) now else home
        pickingId = null; dragAt = touchAt; dragging = a
    }
    val config = scanDays.firstOrNull { it.type == type } ?: ScanDays.default(type)
    val holidayDates = holidays.map { Dates.toLocalDate(it.date) }.toSet()
    val planned = appts.filter { it.type == type && it.isPlanned && it.status != AppointmentStatus.CANCELLED && it.status != AppointmentStatus.NO_SHOW }
    val countByDay = planned.groupingBy { Dates.toLocalDate(it.dateTime) }.eachCount()
    val waiting = planningOrder(appts.filter { it.type == type && !it.isPlanned && it.status == AppointmentStatus.REQUESTED })
    val day = selectedDay?.let { LocalDate.ofEpochDay(it) }

    androidx.compose.foundation.layout.BoxWithConstraints(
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
    val screenH = maxHeight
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
                onPick = { a -> pickingId = a.id; dropOn = null; askDate = true },
                onDragStart = { a -> type = a.type; startDrag(a) },
            )
        }
        if (category == ServiceCategory.PET) item { FdgSuggestionsCard(vm, appts, scanDays, holidays, busy) }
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
                count = { countByDay[it] ?: 0 }, capacity = config.capacity) {
                selectedDay = it.toEpochDay()
            }
        }
        item { SymbolKey(emptyList(), help = "Shaded days are ${type.label} days. The green number is booked / capacity; red means over capacity. Tap a day to see its patients, add a patient or open an extra day. Hold a patient's line (⠿) to drag them onto a day; rest on ‹ › to change month.") }
        if (day != null) {
            item {
                DayPlanner(vm, nav, type, day, config, planned.filter { Dates.toLocalDate(it.dateTime) == day && it.id != pending?.appointmentId },
                    waiting, people, doctors.map { it.name }, busy, day in holidayDates,
                    // As on the web: hold a planned patient in the day's list and drag them onto another day.
                    onDragStart = { a -> startDrag(a) })
            }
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
        val dragCfg = scanDays.firstOrNull { it.type == a.type } ?: ScanDays.default(a.type)
        val dragCount = appts.filter { it.type == a.type && it.isPlanned && it.status != AppointmentStatus.CANCELLED && it.status != AppointmentStatus.NO_SHOW && it.id != a.id }
            .groupingBy { Dates.toLocalDate(it.dateTime) }.eachCount()
        // The list behind dims, so the eye goes to the calendar.
        Box(Modifier.fillMaxSize().background(Color.Black.copy(alpha = 0.28f)))
        DropPanel(
            dragMonth, maxPanel = screenH * 0.7f, from = if (a.isPlanned) Dates.toLocalDate(a.dateTime) else null,
            isScanDay = { dragCfg.isScanDay(it) && it !in holidayDates }, isClosed = { it in holidayDates || it.dayOfWeek.value == 7 },
            count = { dragCount[it] ?: 0 }, capacity = dragCfg.capacity, dropTarget = hoverDay, blocked = hoverCell?.takeIf { hoverDay == null },
            hoverArrow = hoverArrow, canGoBack = dragMonth.isAfter(YearMonth.now()),
            onBounds = { d, r -> if (r == null) dayBounds.remove(d) else dayBounds[d] = r },
            onArrow = { k, r -> if (r == null) arrowBounds.remove(k) else arrowBounds[k] = r },
            modifier = Modifier.align(Alignment.BottomCenter),
        )
        DragGhost(a, dragAt, ok = hoverDay != null, past = hoverCell != null && hoverDay == null, target = hoverDay)
    }
    pending?.let { p -> UndoBar(p.text, Modifier.align(Alignment.BottomCenter)) { vm.undoDrop() } }
    }
    val target = dropOn
    if (picking != null && (target != null || askDate)) {
        val close = { dropOn = null; pickingId = null; askDate = false }
        val cfg = scanDays.firstOrNull { it.type == picking.type } ?: ScanDays.default(picking.type)
        val countOn = { d: LocalDate ->
            appts.count { it.type == picking.type && it.isPlanned && it.status != AppointmentStatus.CANCELLED && it.status != AppointmentStatus.NO_SHOW && Dates.toLocalDate(it.dateTime) == d }
        }
        if (picking.isPlanned) MoveDialog(vm, picking, cfg, busy, target, undoable = true) { close() }
        else PlanOnDayDialog(vm, picking, target, cfg, holidayDates, doctors.map { it.name }, busy, countOn, undoable = true) { close() }
    }
}

/**
 * The patient's line, lifted off the list: one line "Test 3 · FDG PET-CT" that follows the finger, sitting just above
 * the thumb so the day underneath stays in sight. Light green over a day that can take the drop, grey otherwise.
 */
@Composable
private fun DragGhost(a: Appointment, at: Offset, ok: Boolean, past: Boolean, target: LocalDate?) {
    val scheme = MaterialTheme.colorScheme
    val density = LocalDensity.current
    var size by remember { mutableStateOf(androidx.compose.ui.unit.IntSize.Zero) }
    val said = when {
        ok && target != null -> "${a.patientName}: lift your finger to drop on ${Dates.date(Dates.millis(target))}"
        past -> "${a.patientName}: past day, can't drop here"
        else -> "${a.patientName}: move onto a day in the calendar"
    }
    androidx.compose.foundation.layout.BoxWithConstraints(Modifier.fillMaxSize()) {
        val w = constraints.maxWidth
        val margin = with(density) { 8.dp.roundToPx() }
        val lift = with(density) { 40.dp.roundToPx() }
        androidx.compose.material3.Surface(
            modifier = Modifier
                .widthIn(max = 300.dp)
                .onSizeChanged { size = it }
                .offset {
                    androidx.compose.ui.unit.IntOffset(
                        (at.x.toInt() - size.width / 2).coerceIn(margin, (w - size.width - margin).coerceAtLeast(margin)),
                        (at.y.toInt() - size.height - lift).coerceAtLeast(0),
                    )
                }
                .graphicsLayer { rotationZ = -1.5f; scaleX = 1.04f; scaleY = 1.04f }
                .semantics { contentDescription = said; liveRegion = LiveRegionMode.Polite },
            shape = RoundedCornerShape(12.dp),
            color = if (ok) androidx.compose.ui.graphics.lerp(scheme.surface, PlanColors.planned, 0.16f) else scheme.surfaceContainerHighest,
            contentColor = if (ok) scheme.onSurface else scheme.onSurfaceVariant,
            border = androidx.compose.foundation.BorderStroke(1.5.dp, if (ok) PlanColors.planned else scheme.outline),
            shadowElevation = 10.dp,
        ) {
            Row(Modifier.padding(start = 8.dp, end = 14.dp, top = 9.dp, bottom = 9.dp), verticalAlignment = Alignment.CenterVertically) {
                DragGrip()
                Text(
                    buildAnnotatedString {
                        withStyle(SpanStyle(fontWeight = FontWeight.SemiBold)) { append(a.patientName) }
                        append(" · ${a.type.label}")
                    },
                    style = MaterialTheme.typography.titleSmall, maxLines = 1, overflow = TextOverflow.Ellipsis,
                )
            }
        }
    }
}

/**
 * Shown at the bottom of the screen for as long as a patient is being dragged: the whole month, sized to fit the
 * phone, so no day is ever cut off. Resting on ‹ or › turns the month. The patient's present day has an outline.
 */
@Composable
private fun DropPanel(
    ym: YearMonth, maxPanel: androidx.compose.ui.unit.Dp, from: LocalDate?,
    isScanDay: (LocalDate) -> Boolean, isClosed: (LocalDate) -> Boolean, count: (LocalDate) -> Int, capacity: Int,
    dropTarget: LocalDate?, blocked: LocalDate?, hoverArrow: Int, canGoBack: Boolean,
    onBounds: (LocalDate, Rect?) -> Unit, onArrow: (Int, Rect?) -> Unit, modifier: Modifier,
) {
    val scheme = MaterialTheme.colorScheme
    androidx.compose.material3.Surface(
        modifier = modifier.fillMaxWidth(),
        shape = RoundedCornerShape(topStart = 22.dp, topEnd = 22.dp),
        color = scheme.surface,
        shadowElevation = 16.dp,
    ) {
        androidx.compose.foundation.layout.BoxWithConstraints(Modifier.padding(start = 12.dp, end = 12.dp, top = 6.dp, bottom = 12.dp)) {
            val rows = (ym.atDay(1).dayOfWeek.value - 1 + ym.lengthOfMonth() + 6) / 7
            val cellW = (maxWidth - 24.dp) / 7
            val gridH = maxPanel - 52.dp - 24.dp - 18.dp - 4.dp * (rows - 1)
            val cellH = minOf(cellW / 0.9f, gridH / rows).coerceAtLeast(28.dp)
            Column {
                Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.height(52.dp)) {
                    MonthArrow(-1, hoverArrow == -1, canGoBack, onArrow)
                    Text("${ym.month.getDisplayName(TextStyle.FULL, Locale.getDefault())} ${ym.year}",
                        style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold,
                        modifier = Modifier.weight(1f), textAlign = TextAlign.Center)
                    MonthArrow(1, hoverArrow == 1, true, onArrow)
                }
                MonthGrid(ym, from, isScanDay, isClosed, count, capacity, dropTarget, blocked, onBounds, cellRatio = cellW / cellH) { }
            }
        }
    }
}

/** ‹ or › in the drag panel: rest the patient on it to turn the month. Lights up while the finger is on it. */
@Composable
private fun MonthArrow(k: Int, hot: Boolean, enabled: Boolean, onArrow: (Int, Rect?) -> Unit) {
    val scheme = MaterialTheme.colorScheme
    DisposableEffect(k) { onDispose { onArrow(k, null) } }
    Box(
        Modifier.size(48.dp).clip(androidx.compose.foundation.shape.CircleShape)
            .background(if (hot && enabled) scheme.primaryContainer else Color.Transparent)
            .onGloballyPositioned { onArrow(k, it.boundsInRoot()) },
        contentAlignment = Alignment.Center,
    ) {
        Icon(
            if (k < 0) Icons.AutoMirrored.Filled.ArrowBack else Icons.AutoMirrored.Filled.ArrowForward,
            if (k < 0) "Previous month (rest here)" else "Next month (rest here)",
            tint = if (!enabled) scheme.outlineVariant else if (hot) scheme.onPrimaryContainer else scheme.onSurfaceVariant,
        )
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
    onBounds: ((LocalDate, Rect?) -> Unit)? = null, cellRatio: Float = 0.9f, onPick: (LocalDate) -> Unit,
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
                    Box(Modifier.weight(1f).aspectRatio(cellRatio).zIndex(if (week.getOrNull(i) == dropTarget && dropTarget != null) 1f else 0f)) {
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
                                Modifier.fillMaxWidth().aspectRatio(cellRatio)
                                    .then(if (onBounds != null) Modifier.onGloballyPositioned { onBounds(d, it.boundsInRoot()) } else Modifier)
                                    // The day that will receive the drop: grows a little, solid green with white text and a dark rim.
                                    .graphicsLayer {
                                        if (drop) { scaleX = 1.18f; scaleY = 1.18f; translationY = -6.dp.toPx() }
                                        else if (onBounds != null && d.isBefore(today)) alpha = 0.4f // past days can't take a drop
                                    }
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
    onDragStart: ((Appointment) -> Unit)? = null,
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
        if (plannedToday.isNotEmpty() && onDragStart != null && plannedToday.any { canDragToDay(it) }) Muted("Hold a line (⠿) and drag it onto another day to move the patient.")
        plannedToday.sortedBy { it.dateTime }.forEachIndexed { i, a ->
            val p = people.firstOrNull { it.id.isNotEmpty() && it.id == a.personId }
            val drag = if (onDragStart != null && !busy && canDragToDay(a)) ({ onDragStart(a) }) else null
            ListLine(
                index = i, open = openId == a.id, onToggle = { openId = if (openId == a.id) null else a.id }, stripe = PlanColors.planned,
                onLongPress = drag,
                details = {
                    PlanPatientRow(vm, a, p, actions = {
                        if (a.status == AppointmentStatus.CONFIRMED || a.status == AppointmentStatus.REQUESTED) {
                            TimeButton(vm, a, busy)
                            MoveButton(vm, a, config, busy)
                            UnplanButton(vm, a, busy)
                        }
                    }) { nav.navigate("details/${a.id}") }
                },
            ) {
                if (drag != null) DragGrip()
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
                com.nmconnect.ui.common.TimeChoice(slot) { slot = it }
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
    var tried by remember { mutableStateOf(false) }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Report collected") },
        text = {
            com.nmconnect.ui.common.DialogFitsKeyboard()
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("${r.patientName} · ${r.title}")
                ChoiceChips(listOf(true, false), self, { if (it) "By the patient" else "By someone else" }) { self = it }
                if (!self) {
                    OutlinedTextField(name, { name = com.nmconnect.data.Names.titleCase(it) }, label = { Text("Collector's name") }, singleLine = true,
                        isError = tried && name.isBlank())
                    OutlinedTextField(mobile, { mobile = com.nmconnect.data.Mobile.typed(it) }, label = { Text("Collector's mobile (10 digits)") }, singleLine = true,
                        isError = com.nmconnect.data.Mobile.isBad(mobile) || (tried && !com.nmconnect.data.Mobile.isValid(mobile)),
                        supportingText = { if (com.nmconnect.data.Mobile.isBad(mobile)) Text(com.nmconnect.data.Mobile.problem(mobile)) },
                        keyboardOptions = androidx.compose.foundation.text.KeyboardOptions(keyboardType = androidx.compose.ui.text.input.KeyboardType.Number))
                }
                Muted("Today's date and time are recorded automatically.")
            }
        },
        confirmButton = {
            TextButton(onClick = {
                tried = true
                if (self) onSave("Self", "")
                else if (name.isNotBlank() && com.nmconnect.data.Mobile.isValid(mobile)) onSave(name.trim(), com.nmconnect.data.Mobile.ten(mobile))
            }) { Text("Save") }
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
            com.nmconnect.ui.common.DialogFitsKeyboard()
            Column(Modifier.verticalScroll(androidx.compose.foundation.rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Muted("Now: ${Dates.dateTime(a.dateTime)}")
                DateField("New date", date, { date = it }, selectable = { d ->
                    !d.isBefore(Dates.today()) && d !in holidayDates && d != Dates.toLocalDate(a.dateTime)
                })
                date?.let { d -> if (!config.isScanDay(d)) Muted("Note: this is not a usual ${a.type.label} day.") }
                com.nmconnect.ui.common.TimeChoice(time) { time = it }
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
