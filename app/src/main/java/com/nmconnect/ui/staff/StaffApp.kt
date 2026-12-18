package com.nmconnect.ui.staff

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.layout.width
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.ArrowForward
import androidx.compose.material.icons.filled.Groups
import androidx.compose.material.icons.filled.Dashboard
import androidx.compose.material.icons.filled.Inbox
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Description
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material.icons.filled.EditCalendar
import androidx.compose.material.icons.automirrored.filled.OpenInNew
import androidx.compose.material.icons.filled.Phone
import androidx.compose.foundation.background
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.ui.draw.clip
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.filled.Today
import androidx.compose.material3.Button
import androidx.compose.material3.FilterChip
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Switch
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
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.NavHostController
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import com.nmconnect.data.Appointment
import com.nmconnect.data.Person
import com.nmconnect.data.AppointmentStatus
import com.nmconnect.data.ChangeRequest
import com.nmconnect.data.Dates
import com.nmconnect.data.RequestKind
import com.nmconnect.data.RequestStatus
import com.nmconnect.data.ServiceCategory
import com.nmconnect.data.ServiceType
import com.nmconnect.data.SlotStatus
import com.nmconnect.ui.AppFrame
import com.nmconnect.ui.AppViewModel
import com.nmconnect.ui.NotificationsScreen
import com.nmconnect.ui.Tab
import com.nmconnect.ui.common.ChoiceChips
import com.nmconnect.ui.common.DateField
import com.nmconnect.ui.common.InfoCard
import com.nmconnect.ui.common.Muted
import com.nmconnect.ui.common.SectionTitle
import com.nmconnect.ui.common.StatusChip
import com.nmconnect.ui.common.emptyState
import java.time.LocalDate
import java.time.LocalTime

private val tabs = listOf(
    Tab("home", "Home", Icons.Filled.Dashboard),
    Tab("today", "Day list", Icons.Filled.Today),
    Tab("requests", "Requests", Icons.Filled.Inbox),
    Tab("patients", "Patients", Icons.Filled.Groups),
    Tab("manage", "Manage", Icons.Filled.Settings),
)

private val titles = mapOf(
    "desk" to "Patient questions", "enquiry" to "Patient question", "notice" to "Notices to patients",
    "home" to "Dashboard", "calendar" to "Planning calendar", "collect" to "Report collection",
    "followups" to "Follow-ups", "followup" to "Follow-up", "fu" to "Follow-up request", "details" to "Patient & scan details", "editperson" to "Edit patient", "addscan" to "Add a patient", "unconfirmed" to "Next 2 days",
    "consults" to "Teleconsultations", "consult" to "Teleconsultation", "advice" to "Advice & prescription",
    "therapy" to "Therapy planning", "therapyplan" to "Therapy plan",
    "today" to "Day list", "requests" to "Requests", "patients" to "Patients & documents", "manage" to "Manage & settings",
    "report" to "Publish report", "schedule" to "Schedule for patient", "notifications" to "Notifications", "appearance" to "Appearance",
    "team" to "Team board", "post" to "Team board", "notes" to "Staff notes", "staffnotes" to "Staff notes",
    "staffadmin" to "Staff & roles", "storage" to "Storage & archive", "stats" to "Statistics", "fdgsettings" to "FDG planning", "password" to "Change password",
    "accesslog" to "Access log",
    "testitems" to "Remove test items",
)

@Composable
fun StaffApp(vm: AppViewModel) {
    val nav = rememberNavController()
    val team: TeamViewModel = androidx.lifecycle.viewmodel.compose.viewModel()
    val desk: com.nmconnect.ui.common.DeskViewModel = androidx.lifecycle.viewmodel.compose.viewModel()
    val notifications by vm.notifications.collectAsStateWithLifecycle()
    val context = LocalContext.current
    val askPermission = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { vm.checkReminders(context) }
    androidx.compose.runtime.LaunchedEffect(Unit) {
        if (android.os.Build.VERSION.SDK_INT >= 33 &&
            androidx.core.content.ContextCompat.checkSelfPermission(context, android.Manifest.permission.POST_NOTIFICATIONS) !=
            android.content.pm.PackageManager.PERMISSION_GRANTED
        ) askPermission.launch(android.Manifest.permission.POST_NOTIFICATIONS)
        else vm.checkReminders(context)
    }
    androidx.compose.runtime.CompositionLocalProvider(LocalTeam provides team, LocalStaffNav provides nav) {
    AppFrame(vm, nav, tabs, titles, notifications.count { !it.read }, onNotifications = { nav.navigate("notifications") }) { padding ->
        NavHost(nav, startDestination = "home") {
            composable("home") { DashboardScreen(vm, nav, padding, desk) }
            composable("calendar") { PlanningCalendarScreen(vm, nav, padding) }
            composable("details/{id}") { e -> ScanDetailsScreen(vm, nav, padding, e.arguments?.getString("id").orEmpty()) }
            composable("editperson/{id}") { e -> EditPersonScreen(vm, nav, padding, e.arguments?.getString("id").orEmpty()) }
            composable("addscan/{type}/{day}") { e ->
                AddScanPatientScreen(vm, nav, padding, e.arguments?.getString("type").orEmpty(), e.arguments?.getString("day")?.toLongOrNull() ?: 0L)
            }
            composable("collect") { CollectionScreen(vm, padding) }
            composable("followups") { FollowUpsScreen(vm, nav, padding) }
            composable("followup/{id}") { e -> FollowUpScreen(vm, nav, padding, e.arguments?.getString("id").orEmpty()) }
            composable("fu/{id}") { e -> com.nmconnect.ui.common.FollowUpThread(vm, padding, e.arguments?.getString("id").orEmpty(), asStaff = true) }
            composable("unconfirmed") { UnconfirmedScreen(vm, padding) }
            composable("consults") { StaffConsultsScreen(vm, nav, padding) }
            composable("consult/{id}") { e -> com.nmconnect.ui.common.ConsultChat(vm, nav, padding, e.arguments?.getString("id").orEmpty(), asDoctor = true) }
            composable("desk") { com.nmconnect.ui.common.StaffDeskScreen(desk, nav, padding) }
            composable("notice/{id}") { com.nmconnect.ui.common.StaffDeskScreen(desk, nav, padding, startOnNotices = true) }
            composable("enquiry/{id}") { e -> com.nmconnect.ui.common.EnquiryThreadScreen(desk, padding, e.arguments?.getString("id").orEmpty(), asStaff = true) }
            composable("advice/{id}") { e -> com.nmconnect.ui.common.AdviceScreen(vm, nav, padding, e.arguments?.getString("id").orEmpty()) }
            composable("therapy") { TherapyPlansScreen(vm, nav, padding) }
            composable("therapyplan/{id}") { e -> TherapyPlanEditor(vm, nav, padding, e.arguments?.getString("id").orEmpty()) }
            composable("today") { DayListScreen(vm, nav, padding) }
            composable("requests") { RequestsScreen(vm, padding, desk, nav) }
            composable("patients") { PatientsScreen(vm, nav, padding) }
            composable("manage") { ManageScreen(vm, nav, padding) }
            composable("report/{id}") { e -> PublishReportScreen(vm, nav, padding, e.arguments?.getString("id").orEmpty()) }
            composable("schedule/{uid}") { e -> ScheduleScreen(vm, nav, padding, e.arguments?.getString("uid").orEmpty()) }
            composable("notifications") { NotificationsScreen(vm, padding) { link -> nav.navigate(link) } }
            composable("appearance") { com.nmconnect.ui.AppearanceScreen(padding, vm) }
            composable("team") { TeamBoardScreen(team, nav, padding) }
            composable("post/{id}") { e -> TeamPostScreen(team, nav, padding, e.arguments?.getString("id").orEmpty()) }
            composable("notes/{id}") { e -> PatientNotesScreen(vm, team, padding, e.arguments?.getString("id").orEmpty()) }
            composable("staffnotes") { AllNotesScreen(team, nav, padding) }
            composable("staffadmin") { StaffAdminScreen(team, padding) }
            composable("storage") { StorageScreen(vm, padding) }
            composable("accesslog") { AccessLogScreen(vm, padding) }
            composable("testitems") { TestItemsScreen(vm, padding) }
            composable("fdgsettings") { FdgSettingsScreen(vm, padding) }
            composable("stats") { StatisticsScreen(vm, padding) }
            composable("password") { com.nmconnect.ui.common.ChangePasswordScreen(vm, vm.user.value?.email.orEmpty(), padding) }
        }
    }
    }
}

@Composable
private fun Screen(padding: PaddingValues, content: LazyListScope.() -> Unit) {
    LazyColumn(
        modifier = Modifier.padding(padding),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
        content = content,
    )
}

// ---------------- Day list / queue ----------------

@Composable
private fun DayListScreen(vm: AppViewModel, nav: NavHostController, padding: PaddingValues) {
    val appts by vm.appointments.collectAsStateWithLifecycle()
    val people by vm.people.collectAsStateWithLifecycle()
    val busy by vm.busy.collectAsStateWithLifecycle()
    val staffList = LocalTeam.current?.staff?.collectAsStateWithLifecycle()?.value.orEmpty()
    var day by rememberSaveable { mutableStateOf(Dates.today().toEpochDay()) }
    var openId by rememberSaveable { mutableStateOf<String?>(null) }
    val date = LocalDate.ofEpochDay(day)
    val list = appts.filter { Dates.toLocalDate(it.dateTime) == date && it.status != AppointmentStatus.CANCELLED }.sortedBy { it.dateTime }
    val toReport = appts.filter { it.status == AppointmentStatus.COMPLETED }.sortedBy { it.dateTime }
    val nextToken = (appts.filter { Dates.toLocalDate(it.dateTime) == date }.maxOfOrNull { it.queueNumber } ?: 0) + 1

    Screen(padding) {
        item {
            Row(verticalAlignment = Alignment.CenterVertically) {
                IconButton(onClick = { day -= 1 }) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Previous day") }
                Column(Modifier.weight(1f)) {
                    Text((if (date == Dates.today()) "Today, " else "") + shortDate(Dates.millis(date)), style = MaterialTheme.typography.titleMedium)
                    val waiting = list.count { it.status == AppointmentStatus.CHECKED_IN }
                    val done = list.count { it.status == AppointmentStatus.COMPLETED || it.status == AppointmentStatus.REPORT_READY }
                    Muted("${list.size} booked · $waiting waiting · $done done")
                }
                if (date != Dates.today()) TextButton(onClick = { day = Dates.today().toEpochDay() }) { Text("Today") }
                IconButton(onClick = { day += 1 }) { Icon(Icons.AutoMirrored.Filled.ArrowForward, "Next day") }
            }
        }
        item {
            SymbolKey(
                listOf(KeyItem("PET", custom = { ScanKindTag(ServiceType.PET_CT_FDG) }), KeyItem("Gamma", custom = { ScanKindTag(ServiceType.BONE_SCAN) })) +
                    patientKey + listOf(KeyItem("Patient confirmed", Syms.confirmed, SymTone.OK), KeyItem("Staff notes", Syms.note)),
                help = "Each line is time, token, patient. The button on the right is the next step. Tap a line for the scan, notes, who changed it last and the other choices.",
            )
        }
        emptyState(list.isEmpty(), "No appointments on this day.")
        itemsIndexed(list, key = { _, a -> a.id }) { i, a ->
            val p = people.firstOrNull { it.id.isNotEmpty() && it.id == a.personId }
            ListLine(
                index = i, open = openId == a.id, onToggle = { openId = if (openId == a.id) null else a.id },
                stripe = if (a.status == AppointmentStatus.CHECKED_IN) MaterialTheme.colorScheme.primary else null,
                trailing = { StatusActions(vm, nav, a, nextToken, busy) },
                details = {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(a.type.label + if (a.doctorName.isNotBlank()) " · ${a.doctorName}" else "", modifier = Modifier.weight(1f))
                        StatusChip(a.status)
                    }
                    staffList.firstOrNull { a.statusBy.isNotBlank() && it.uid == a.statusBy }?.let { m ->
                        Muted("Last change by " + com.nmconnect.data.StaffRoles.withTitle(m.name, m.staffRole))
                    }
                    PriorityTag(a, p)
                    if (a.status == AppointmentStatus.CONFIRMED) Muted(if (a.patientConfirmedAt > 0) "Patient confirmed they are coming" else "Patient has not confirmed yet")
                    if (a.notes.isNotBlank()) Muted(a.notes)
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        SecondaryStatusAction(vm, a, busy)
                        NotesButton(a, icon = true)
                        if (a.isScan) TextButton(onClick = { nav.navigate("details/${a.id}") }) { Text("Patient & scan details") }
                    }
                },
            ) {
                Text(Dates.time(a.dateTime), style = MaterialTheme.typography.labelLarge, modifier = Modifier.width(58.dp))
                if (a.queueNumber > 0) Hint("Token ${a.queueNumber}") {
                    Text("#${a.queueNumber}", style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.primary,
                        fontWeight = FontWeight.Bold, modifier = Modifier.padding(end = 6.dp))
                }
                ScanKindTag(a.type)
                Text(a.patientName, fontWeight = FontWeight.SemiBold, maxLines = 1,
                    overflow = androidx.compose.ui.text.style.TextOverflow.Ellipsis, modifier = Modifier.weight(1f, fill = false))
                PatientSymbols(a, p, missing = false)
                if (a.status == AppointmentStatus.CONFIRMED && a.patientConfirmedAt > 0) SymBadge(Syms.confirmed, SymTone.OK, "Patient confirmed they are coming")
            }
        }
        if (toReport.isNotEmpty()) {
            item { SectionTitle("Awaiting report (${toReport.size})") }
            itemsIndexed(toReport, key = { _, a -> "r" + a.id }) { i, a ->
                ListLine(index = i, open = false, onToggle = null, trailing = { SmallAction("Publish") { nav.navigate("report/${a.id}") } }) {
                    Text(shortDate(a.dateTime), style = MaterialTheme.typography.labelMedium, modifier = Modifier.width(84.dp))
                    ScanKindTag(a.type)
                    Text(a.patientName, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = androidx.compose.ui.text.style.TextOverflow.Ellipsis)
                }
            }
        }
    }
}

/** The next step for this patient, as one short button at the end of the line (or the status when there is none). */
@Composable
private fun StatusActions(vm: AppViewModel, nav: NavHostController, a: Appointment, nextToken: Int, busy: Boolean) {
    when (a.status) {
        AppointmentStatus.REQUESTED -> SmallAction("Confirm", !busy) { vm.setStatus(a, AppointmentStatus.CONFIRMED) }
        AppointmentStatus.CONFIRMED -> SmallAction("Check in", !busy) { vm.setStatus(a, AppointmentStatus.CHECKED_IN, nextToken) }
        AppointmentStatus.CHECKED_IN -> SmallAction("Done", !busy) { vm.setStatus(a, AppointmentStatus.COMPLETED) }
        AppointmentStatus.COMPLETED -> SmallAction("Report", !busy) { nav.navigate("report/${a.id}") }
        else -> StatusChip(a.status)
    }
    NotesButton(a, icon = true, hideIfNone = true)
}

/** Decline / No-show, kept inside the opened line and asked about first, so they are not tapped by mistake. */
@Composable
private fun SecondaryStatusAction(vm: AppViewModel, a: Appointment, busy: Boolean) {
    var asking by remember { mutableStateOf(false) }
    when (a.status) {
        AppointmentStatus.REQUESTED -> OutlinedButton(onClick = { asking = true }, enabled = !busy) { Text("Decline") }
        AppointmentStatus.CONFIRMED -> OutlinedButton(onClick = { asking = true }, enabled = !busy) { Text("No-show") }
        else -> {}
    }
    if (asking) {
        if (a.status == AppointmentStatus.REQUESTED) AskDialog("Decline ${a.patientName}'s ${a.type.label}?", "The patient is told gently.", "Decline", "Keep", danger = true,
            onOk = { vm.setStatus(a, AppointmentStatus.CANCELLED) }, onClose = { asking = false })
        else AskDialog("Mark ${a.patientName} as a no-show?", "They did not come for their appointment.", "No-show",
            onOk = { vm.setStatus(a, AppointmentStatus.NO_SHOW) }, onClose = { asking = false })
    }
}

// ---------------- Requests ----------------

@Composable
private fun RequestsScreen(vm: AppViewModel, padding: PaddingValues, desk: com.nmconnect.ui.common.DeskViewModel, nav: NavHostController) {
    val appts by vm.appointments.collectAsStateWithLifecycle()
    val requests by vm.requests.collectAsStateWithLifecycle()
    val slots by vm.openSlots.collectAsStateWithLifecycle()
    val busy by vm.busy.collectAsStateWithLifecycle()
    val toPlan = appts.filter { it.isScan && !it.isPlanned && it.status == AppointmentStatus.REQUESTED }
    val groups = toPlan.groupBy { it.type }.toList()
        .sortedWith(compareBy({ g -> g.second.minOf { it.priorityRank } }, { g -> -g.second.size }))
    val newBookings = appts.filter { it.isPlanned && it.status == AppointmentStatus.REQUESTED }.sortedBy { it.dateTime }
    val (pending, resolved) = requests.partition { it.status == RequestStatus.PENDING }
    val now = System.currentTimeMillis()
    val liveSlots = slots.filter { it.dateTime > now && (it.status == SlotStatus.NEW || it.status == SlotStatus.OPEN || it.status == SlotStatus.CLAIMED) }
        .sortedWith(compareBy({ it.status != SlotStatus.CLAIMED }, { it.dateTime }))
    var notifying by remember { mutableStateOf<com.nmconnect.data.OpenSlot?>(null) }
    var openId by rememberSaveable { mutableStateOf<String?>(null) }
    var declining by remember { mutableStateOf<Appointment?>(null) }
    var showResolved by rememberSaveable { mutableStateOf(false) }
    val toggle = { id: String -> openId = if (openId == id) null else id }
    notifying?.let { slot -> NotifySlotDialog(vm, slot, appts, toPlan.count { it.type == slot.type && it.patientId.isBlank() }) { notifying = null } }
    declining?.let { a ->
        AskDialog("Decline ${a.patientName}'s request?", "The patient is told gently.", "Decline", "Keep", danger = true,
            onOk = { vm.setStatus(a, AppointmentStatus.CANCELLED) }, onClose = { declining = null })
    }
    Screen(padding) {
        item { com.nmconnect.ui.common.StaffDeskCard(desk, nav) }
        item { SectionTitle("Scan requests to plan (${toPlan.size})") }
        item {
            SymbolKey(
                patientKey + listOf(KeyItem("Missing details", Syms.missing, SymTone.WARN), KeyItem("Requisition form", Icons.Filled.Description)),
                help = "Grouped by scan, most urgent first (ICU, ward, then OPD). Tick the patients, then plan a date on a scan day, or use Planning on Home.",
            )
        }
        emptyState(toPlan.isEmpty(), "No scan requests waiting.")
        items(groups, key = { "g" + it.first.name }) { (type, list) -> PlanGroupCard(vm, type, planningOrder(list)) }

        if (liveSlots.isNotEmpty()) {
            item { SectionTitle("Freed slots (${liveSlots.size})") }
            item {
                SymbolKey(emptyList(), help = "When a planned scan is cancelled, moved or unplanned, its time appears here. Patients are not told until you tap Notify. " +
                    "If a patient asks for it, give it to them or turn it down. The ✕ removes the slot.")
            }
            itemsIndexed(liveSlots, key = { _, s -> "s" + s.id }) { i, slot ->
                val waitingCount = toPlan.count { it.type == slot.type }
                val claimed = slot.status == SlotStatus.CLAIMED
                ListLine(
                    index = i, open = claimed || openId == slot.id, selected = claimed, onToggle = if (claimed) null else ({ toggle(slot.id) }),
                    trailing = {
                        when (slot.status) {
                            SlotStatus.NEW -> SmallAction("Notify…", !busy) { notifying = slot }
                            SlotStatus.OPEN -> Hint("Patients were told; $waitingCount waiting") { Muted("Open") }
                            else -> {}
                        }
                        if (!claimed) SymButton(Icons.Filled.Close, "Remove this slot", enabled = !busy) { vm.withdrawSlot(slot) }
                    },
                    details = {
                        if (claimed) {
                            Text("${slot.claimedByName} would like this time")
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                Button(onClick = { vm.resolveSlot(slot, true) }, enabled = !busy) { Text("Give it to ${slot.claimedByName.substringBefore(' ')}") }
                                OutlinedButton(onClick = { vm.resolveSlot(slot, false) }, enabled = !busy) { Text("Turn down") }
                            }
                        } else Muted(slot.type.label + " · " + if (waitingCount > 0) "$waitingCount waiting for this scan" else "No one is waiting for this scan yet")
                        if (slot.notifiedAt > 0) Muted("Notified by ${slot.notifiedByName.ifBlank { "staff" }}, ${shortDate(slot.notifiedAt)} ${Dates.time(slot.notifiedAt)} · ${slot.notifiedCount} told")
                    },
                ) {
                    ScanKindTag(slot.type)
                    Text("${shortDate(slot.dateTime)} · ${Dates.time(slot.dateTime)}", fontWeight = FontWeight.SemiBold, maxLines = 1)
                    if (claimed) Text("  ${slot.claimedByName.substringBefore(' ')} asks", color = MaterialTheme.colorScheme.primary, maxLines = 1,
                        overflow = androidx.compose.ui.text.style.TextOverflow.Ellipsis, modifier = Modifier.weight(1f, fill = false))
                    else if (slot.status == SlotStatus.NEW) ToneDot(PlanColors.unplanned, "Not notified yet")
                }
            }
        }

        item { SectionTitle("OPD requests (${newBookings.size})") }
        emptyState(newBookings.isEmpty(), "None.")
        itemsIndexed(newBookings, key = { _, a -> a.id }) { i, a ->
            ListLine(
                index = i, open = openId == a.id, onToggle = { toggle(a.id) },
                trailing = {
                    SymButton(Icons.Filled.Check, "Confirm ${a.patientName}'s request", enabled = !busy) { vm.setStatus(a, AppointmentStatus.CONFIRMED) }
                    SymButton(Icons.Filled.Close, "Decline (asks first)", enabled = !busy, tint = MaterialTheme.colorScheme.error) { declining = a }
                },
                details = {
                    Text(a.type.label + " · " + a.doctorName.ifBlank { "Any doctor" })
                    Muted("Asked for ${Dates.dateTime(a.dateTime)}")
                    if (a.notes.isNotBlank()) Muted("Note from patient: ${a.notes}")
                    NotesButton(a)
                },
            ) {
                Text(shortDate(a.dateTime), style = MaterialTheme.typography.labelMedium, modifier = Modifier.width(84.dp))
                Text(a.patientName, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = androidx.compose.ui.text.style.TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f, fill = false))
                if (a.notes.isNotBlank()) SymBadge(Syms.note, SymTone.INFO, "Note from patient: ${a.notes}")
            }
        }
        item { SectionTitle("Reschedule / cancel requests (${pending.size})") }
        emptyState(pending.isEmpty(), "None.")
        itemsIndexed(pending, key = { _, r -> r.id }) { i, r -> ChangeRequestLine(vm, r, i, openId == r.id) { toggle(r.id) } }
        if (resolved.isNotEmpty()) {
            item {
                TextButton(onClick = { showResolved = !showResolved }) { Text((if (showResolved) "▾ " else "▸ ") + "Recently resolved (${minOf(resolved.size, 30)})") }
            }
            if (showResolved) itemsIndexed(resolved.sortedByDescending { it.createdAt }.take(30), key = { _, r -> r.id }) { i, r ->
                ListLine(index = i, open = false, onToggle = null, trailing = {
                    Text(r.status.label, style = MaterialTheme.typography.labelMedium,
                        color = if (r.status == RequestStatus.APPROVED) PlanColors.planned else MaterialTheme.colorScheme.error)
                }) {
                    Text(shortDate(r.createdAt), style = MaterialTheme.typography.labelMedium, modifier = Modifier.width(84.dp))
                    Hint(listOf(r.kind.label + " " + r.appointmentLabel, r.staffNote).filter { it.isNotBlank() }.joinToString(" · ")) {
                        Text("${r.patientName} · ${r.kind.label}", maxLines = 1, overflow = androidx.compose.ui.text.style.TextOverflow.Ellipsis)
                    }
                }
            }
        }
    }
}

/** Asks before telling patients about a free slot, and shows exactly who will be told. Can be sent only once. */
@Composable
private fun NotifySlotDialog(vm: AppViewModel, slot: com.nmconnect.data.OpenSlot, appts: List<Appointment>, noApp: Int, onClose: () -> Unit) {
    val to = com.nmconnect.data.Rules.slotRecipients(slot, appts)
    androidx.compose.material3.AlertDialog(
        onDismissRequest = onClose,
        title = { Text("Tell waiting patients about this time?") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text("${slot.type.label} on ${Dates.dateTime(slot.dateTime)}", fontWeight = FontWeight.SemiBold)
                if (to.isEmpty()) Text("No one waiting for this scan has the app, so no message will go out. The time will still show as open.")
                else {
                    Text("These ${to.size} patient${if (to.size == 1) "" else "s"} will get “A time has opened up for you” in the app, and can ask for it:")
                    to.take(12).forEach { Text("• ${it.patientName}") }
                    if (to.size > 12) Muted("and ${to.size - 12} more")
                }
                if (noApp > 0) Muted("$noApp waiting patient${if (noApp == 1) " has" else "s have"} no app login and won't be told.")
                Muted("This can be sent only once for this slot.")
            }
        },
        confirmButton = {
            Button(onClick = { vm.notifySlot(slot); onClose() }) {
                Text(if (to.isEmpty()) "Open the time" else "Notify ${to.size} patient${if (to.size == 1) "" else "s"}")
            }
        },
        dismissButton = { TextButton(onClick = onClose) { Text("Cancel") } },
    )
}

/** Waiting requests for one scan type: one line per patient with a tick box, symbols, the form, and ▸ for details; then "plan date". */
@Composable
private fun PlanGroupCard(vm: AppViewModel, type: ServiceType, list: List<Appointment>) {
    val context = LocalContext.current
    val nav = LocalStaffNav.current
    val doctors by vm.doctors.collectAsStateWithLifecycle()
    val people by vm.people.collectAsStateWithLifecycle()
    val scanDays by vm.scanDays.collectAsStateWithLifecycle()
    val holidays by vm.holidays.collectAsStateWithLifecycle()
    val config = scanDays.firstOrNull { it.type == type } ?: com.nmconnect.data.ScanDays.default(type)
    val holidayDates = holidays.map { Dates.toLocalDate(it.date) }.toSet()
    val busy by vm.busy.collectAsStateWithLifecycle()
    var selected by rememberSaveable(type.name) { mutableStateOf(listOf<String>()) }
    var planning by rememberSaveable(type.name) { mutableStateOf(false) }
    var openId by rememberSaveable(type.name) { mutableStateOf<String?>(null) }
    var date by remember { mutableStateOf<LocalDate?>(null) }
    var slot by remember { mutableStateOf<LocalTime?>(null) }
    var doctor by rememberSaveable(type.name) { mutableStateOf<String?>(null) }
    InfoCard {
        Row(verticalAlignment = Alignment.CenterVertically) {
            ScanKindTag(type)
            Text(type.label, style = MaterialTheme.typography.titleMedium, modifier = Modifier.weight(1f))
            Text("${list.size} waiting", color = MaterialTheme.colorScheme.primary, fontWeight = FontWeight.SemiBold)
        }
        list.forEachIndexed { i, a ->
            val p = people.firstOrNull { it.id.isNotEmpty() && it.id == a.personId }
            ListLine(
                index = i, open = openId == a.id, onToggle = { openId = if (openId == a.id) null else a.id },
                selected = openId == a.id || a.id in selected,
                trailing = {
                    if (a.requisitionUrl.isNotBlank()) SymButton(Icons.Filled.Description, "Open the requisition form") { vm.openFile(context, a.requisitionUrl) }
                },
                details = {
                    PlanPatientRow(vm, a, p) { nav?.navigate("details/${a.id}") }
                    Muted("Requested ${Dates.date(a.createdAt)}" + if (a.notes.isNotBlank()) " · ${a.notes}" else "")
                },
            ) {
                androidx.compose.material3.Checkbox(a.id in selected, { on -> selected = if (on) selected + a.id else selected - a.id })
                Column(Modifier.weight(1f, fill = false)) {
                    Text(
                        listOfNotNull(a.patientName, p?.takeIf { it.age > 0 }?.let { "${it.age}${it.sex.label.first()}" }).joinToString(" · "),
                        fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = androidx.compose.ui.text.style.TextOverflow.Ellipsis,
                    )
                    LocationNote(p)
                }
                PatientSymbols(a, p)
            }
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            TextButton(onClick = { selected = if (selected.size == list.size) emptyList() else list.map { it.id } }) {
                Text(if (selected.size == list.size) "Clear" else "Select all")
            }
            Button(onClick = { planning = !planning }, enabled = selected.isNotEmpty()) { Text("Plan ${selected.size} on a date") }
        }
        if (planning && selected.isNotEmpty()) {
            DateField("Date", date, { date = it }, selectable = { !it.isBefore(Dates.today()) && config.isScanDay(it) && it !in holidayDates })
            Muted("Only ${type.label} days: " + config.weekdays.sorted().joinToString { listOf("Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun")[it - 1] } + " and extra days.")
            com.nmconnect.ui.common.TimeChoice(slot) { slot = it }
            ChoiceChips(doctors.map { it.name }, doctor, { it }) { doctor = it }
            val d = date; val t = slot
            Button(
                enabled = !busy && d != null && t != null,
                onClick = {
                    if (d != null && t != null) vm.plan(list.filter { it.id in selected }, Dates.millis(d, t), doctor.orEmpty()) {
                        selected = emptyList(); planning = false
                    }
                },
            ) { Text("Plan and notify ${selected.size} patient(s)") }
        }
    }
}

/** One change request per line; open it for the reason, a note to the patient and Approve / Decline. */
@Composable
private fun ChangeRequestLine(vm: AppViewModel, r: ChangeRequest, index: Int, open: Boolean, onToggle: () -> Unit) {
    var note by rememberSaveable(r.id) { mutableStateOf("") }
    val busy by vm.busy.collectAsStateWithLifecycle()
    val what = when {
        r.kind == RequestKind.RESCHEDULE && r.preferredDate > 0 -> "Move to ${shortDate(r.preferredDate)}"
        r.kind == RequestKind.CHANGE_DOCTOR -> "See ${r.newDoctorName}"
        else -> r.kind.label
    }
    ListLine(
        index = index, open = open, onToggle = onToggle,
        details = {
            Text(r.appointmentLabel)
            Muted(if (r.reason.isNotBlank()) "Reason: ${r.reason}" else "No reason given")
            Muted("Sent ${shortDate(r.createdAt)}, ${Dates.time(r.createdAt)}")
            OutlinedTextField(note, { note = it }, label = { Text("Note to patient (optional)") }, modifier = Modifier.fillMaxWidth())
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Button(onClick = { vm.resolve(r, true, note.trim()) }, enabled = !busy) { Text("Approve") }
                OutlinedButton(onClick = { vm.resolve(r, false, note.trim()) }, enabled = !busy) { Text("Decline") }
            }
        },
    ) {
        Text(r.patientName, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = androidx.compose.ui.text.style.TextOverflow.Ellipsis,
            modifier = Modifier.weight(1f, fill = false))
        Text(
            what, style = MaterialTheme.typography.labelMedium, maxLines = 1, color = PlanColors.unplannedInk,
            modifier = Modifier.padding(start = 6.dp).clip(RoundedCornerShape(50)).background(PlanColors.unplannedSoft).padding(horizontal = 8.dp, vertical = 2.dp),
        )
        if (r.reason.isNotBlank()) SymBadge(Syms.note, SymTone.INFO, "Reason: ${r.reason}")
    }
}

// ---------------- Patients & documents ----------------

@Composable
private fun PatientsScreen(vm: AppViewModel, nav: NavHostController, padding: PaddingValues) {
    val patients by vm.patients.collectAsStateWithLifecycle()
    val people by vm.people.collectAsStateWithLifecycle()
    val docs by vm.documents.collectAsStateWithLifecycle()
    val context = LocalContext.current
    var query by rememberSaveable { mutableStateOf("") }
    val appts by vm.appointments.collectAsStateWithLifecycle()
    var filter by rememberSaveable { mutableStateOf<PlanState?>(null) }
    var openKey by rememberSaveable { mutableStateOf<String?>(null) }
    var showReviewed by rememberSaveable { mutableStateOf(false) }
    var reactivateFor by remember { mutableStateOf<Person?>(null) }
    reactivateFor?.let { com.nmconnect.ui.common.ReactivateDialog(vm, it) { reactivateFor = null } }
    val unreviewed = docs.filter { !it.reviewed }
    val scansOf = { personId: String, accountId: String ->
        appts.filter { a -> planState(a) != null && (if (a.personId.isNotBlank()) a.personId == personId else accountId.isNotBlank() && a.patientId == accountId) }
    }
    val withProfile = people.filter { it.id.isNotEmpty() }
    val all = withProfile.map { p ->
        val acct = patients.firstOrNull { it.uid == p.accountId }
        PatientRow("p" + p.id, p.name, p.accountId, p.hospitalId.ifBlank { acct?.hospitalId.orEmpty() }, p.mobile.ifBlank { acct?.phone.orEmpty() }, p, scansOf(p.id, p.accountId))
    } + patients.filter { u -> withProfile.none { it.accountId == u.uid } }.map { u ->
        PatientRow("u" + u.uid, u.name, u.uid, u.hospitalId, u.phone, null, scansOf("", u.uid))
    }
    val rows = all.sortedBy { it.name.lowercase() }.filter { r ->
        (query.isBlank() || r.name.contains(query, true) || r.hospitalId.contains(query, true) || r.phone.contains(query) ||
            r.person?.servingName?.contains(query, true) == true) &&
            (filter == null || r.scans.any { planState(it) == filter })
    }
    val shownDocs = (if (showReviewed) docs else unreviewed).take(30)
    Screen(padding) {
        item {
            Row(verticalAlignment = Alignment.CenterVertically) {
                SectionTitle("Documents from patients (${unreviewed.size} new)", Modifier.weight(1f))
                if (docs.size > unreviewed.size) TextButton(onClick = { showReviewed = !showReviewed }) { Text(if (showReviewed) "New only" else "All") }
            }
        }
        emptyState(shownDocs.isEmpty(), if (docs.isEmpty()) "No documents received." else "No new documents.")
        itemsIndexed(shownDocs, key = { _, d -> d.id }) { i, d ->
            ListLine(
                index = i, open = false, onToggle = null, selected = false, stripe = if (!d.reviewed) PlanColors.unplanned else null,
                trailing = {
                    if (d.fileUrl.isNotBlank()) SymButton(Icons.AutoMirrored.Filled.OpenInNew, "Open ${d.fileName}") { vm.openFile(context, d.fileUrl) }
                    if (!d.reviewed) SymButton(Icons.Filled.Check, "Mark reviewed") { vm.reviewed(d) }
                },
            ) {
                Column(Modifier.weight(1f)) {
                    Text("${d.patientName} · ${d.kind.label}", fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = androidx.compose.ui.text.style.TextOverflow.Ellipsis)
                    Muted(shortDate(d.uploadedAt) + (if (d.note.isNotBlank()) " · ${d.note}" else ""))
                }
            }
        }
        item {
            Row(verticalAlignment = Alignment.CenterVertically) {
                SectionTitle("Patients (${rows.size})", Modifier.weight(1f))
                Button(onClick = { nav.navigate("addscan/RECEPTION/0") }) { Text("+ Add patient") }
            }
        }
        item {
            OutlinedTextField(query, { query = it }, label = { Text("Search name, hospital ID or phone") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
        }
        item {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                androidx.compose.material3.FilterChip(filter == null, { filter = null }, label = { Text("All") })
                androidx.compose.material3.FilterChip(filter == PlanState.UNPLANNED, { filter = PlanState.UNPLANNED },
                    label = { Row(verticalAlignment = Alignment.CenterVertically) { PlanDot(PlanColors.unplanned); Text("Unplanned") } })
                androidx.compose.material3.FilterChip(filter == PlanState.PLANNED, { filter = PlanState.PLANNED },
                    label = { Row(verticalAlignment = Alignment.CenterVertically) { PlanDot(PlanColors.planned); Text("Planned") } })
            }
        }
        item {
            SymbolKey(listOf(
                KeyItem("Unplanned scan", custom = { PlanDot(PlanColors.unplanned) }),
                KeyItem("Planned scan", custom = { PlanDot(PlanColors.planned) }),
                KeyItem("Added at reception", Syms.reception), KeyItem("App account closed", Syms.closed, SymTone.BAD), KeyItem("Wheelchair", Syms.wheelchair, SymTone.WARN), KeyItem("Bed-ridden", Syms.bed, SymTone.BAD),
                KeyItem("Edit details", Icons.Filled.Edit), KeyItem("Schedule scan / therapy", Icons.Filled.EditCalendar),
            ), help = "Tap a name for the patient's details and scans.")
        }
        emptyState(rows.isEmpty(), "No patients found.")
        itemsIndexed(rows, key = { _, r -> r.key }) { i, r ->
            val scans = r.scans
            val tone = when {
                scans.any { planState(it) == PlanState.UNPLANNED } -> PlanColors.unplanned
                scans.isNotEmpty() -> PlanColors.planned
                else -> androidx.compose.ui.graphics.Color.Transparent
            }
            val p = r.person
            ListLine(
                index = i, open = openKey == r.key, onToggle = { openKey = if (openKey == r.key) null else r.key }, stripe = tone,
                trailing = {
                    p?.let { SymButton(Icons.Filled.Edit, "Edit ${it.name}'s details") { nav.navigate("editperson/${it.id}") } }
                    if (r.accountId.isNotBlank()) SymButton(Icons.Filled.EditCalendar, "Schedule scan / therapy for ${r.name}") { nav.navigate("schedule/${r.accountId}") }
                    if (p?.accountClosed == true) SymButton(Syms.reactivate, "Reactivate ${r.name}'s app account") { reactivateFor = p }
                },
                details = {
                    p?.let { Muted(it.summary) }
                    p?.locationText?.takeIf { it.isNotBlank() }?.let { Muted("Location: $it") }
                    servingLine(p)?.let { Muted(it) }
                    listOf(r.hospitalId, r.phone).filter { it.isNotBlank() }.takeIf { it.isNotEmpty() }?.let { Muted(it.joinToString(" · ")) }
                    if (p?.addedByStaff == true && r.accountId.isBlank()) Muted("Added at reception, no app login yet")
                    if (p?.accountClosed == true) Muted(
                        "App account closed by the patient on ${com.nmconnect.ui.common.dayText(p.accountClosedAt)}" +
                            if (p.accountReactivatedAt > 0) ". Reactivated by ${p.accountReactivatedByName.ifBlank { "staff" }} on ${com.nmconnect.ui.common.dayText(p.accountReactivatedAt)}" else ""
                    )
                    if (p != null && !p.accountClosed && p.restoredAt > 0) Muted("Earlier details brought back to a new login on ${com.nmconnect.ui.common.dayText(p.restoredAt)}")
                    scans.forEach { a -> Row(verticalAlignment = Alignment.CenterVertically) { ScanKindTag(a.type); PlanBadge(a) } }
                    if (scans.isEmpty()) Muted("No scan waiting or planned.")
                },
            ) {
                Column(Modifier.weight(1f, fill = false)) {
                    Text(
                        listOfNotNull(r.name, p?.takeIf { it.age > 0 }?.let { "${it.age}${it.sex.label.first()}" }).joinToString(" · "),
                        fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = androidx.compose.ui.text.style.TextOverflow.Ellipsis,
                    )
                    LocationNote(p)
                }
                MobilitySymbol(p)
                if (p?.addedByStaff == true && r.accountId.isBlank()) SymBadge(Syms.reception, SymTone.INFO, "Added at reception, no app login yet")
                if (p?.accountClosed == true) SymBadge(Syms.closed, SymTone.BAD, "App account closed by the patient")
                scans.take(2).forEach { a -> Box(Modifier.padding(start = 4.dp)) { PlanBadge(a, withScan = false, short = true) } }
                if (scans.size > 2) Text(" +${scans.size - 2}", style = MaterialTheme.typography.labelSmall)
            }
        }
    }
}

/** One line in the staff Patients list: a patient profile, or an older account with no profile. */
private data class PatientRow(val key: String, val name: String, val accountId: String, val hospitalId: String, val phone: String, val person: Person?, val scans: List<Appointment>)

@Composable
private fun ScheduleScreen(vm: AppViewModel, nav: NavHostController, padding: PaddingValues, uid: String) {
    val patients by vm.patients.collectAsStateWithLifecycle()
    val doctors by vm.doctors.collectAsStateWithLifecycle()
    val busy by vm.busy.collectAsStateWithLifecycle()
    val patient = patients.firstOrNull { it.uid == uid }
    var category by rememberSaveable { mutableStateOf(ServiceCategory.THERAPY) }
    var type by rememberSaveable { mutableStateOf<ServiceType?>(null) }
    var date by remember { mutableStateOf<LocalDate?>(null) }
    var slot by remember { mutableStateOf<LocalTime?>(null) }
    var doctor by rememberSaveable { mutableStateOf<String?>(null) }
    var notes by rememberSaveable { mutableStateOf("") }

    Screen(padding) {
        if (patient == null) { item { Text("Patient not found.") }; return@Screen }
        item { Text(patient.name, style = MaterialTheme.typography.titleLarge) }
        item { ChoiceChips(ServiceCategory.entries, category, { it.label }) { category = it; type = null } }
        item { ChoiceChips(ServiceType.entries.filter { it.category == category }, type, { it.label }) { type = it } }
        item { DateField("Date", date, { date = it }) }
        item { com.nmconnect.ui.common.TimeChoice(slot) { slot = it } }
        item { ChoiceChips(doctors.map { it.name }, doctor, { it }) { doctor = it } }
        item {
            OutlinedTextField(notes, { notes = it }, label = { Text("Instructions for patient (e.g. admission, isolation, dose)") },
                modifier = Modifier.fillMaxWidth(), minLines = 2)
        }
        item {
            val t = type; val d = date; val s = slot
            Button(
                enabled = !busy && t != null && d != null && s != null,
                onClick = { if (t != null && d != null && s != null) vm.schedule(patient, t, Dates.millis(d, s), doctor.orEmpty(), notes.trim()) { nav.popBackStack() } },
                modifier = Modifier.fillMaxWidth(),
            ) { Text("Schedule and notify patient") }
        }
    }
}

@Composable
private fun PublishReportScreen(vm: AppViewModel, nav: NavHostController, padding: PaddingValues, id: String) {
    val context = LocalContext.current
    val appts by vm.appointments.collectAsStateWithLifecycle()
    val busy by vm.busy.collectAsStateWithLifecycle()
    val a = appts.firstOrNull { it.id == id }
    var summary by rememberSaveable { mutableStateOf("") }
    var file by remember { mutableStateOf<android.net.Uri?>(null) }
    val picker = rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { file = it }
    Screen(padding) {
        if (a == null) { item { Text("Appointment not found.") }; return@Screen }
        item {
            InfoCard {
                Text(a.patientName, fontWeight = FontWeight.SemiBold)
                Text("${a.type.label} · ${Dates.date(a.dateTime)}")
            }
        }
        item {
            OutlinedTextField(summary, { summary = it }, label = { Text("Impression / message to patient (optional)") },
                modifier = Modifier.fillMaxWidth(), minLines = 4)
        }
        item {
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                OutlinedButton(onClick = { picker.launch("application/pdf") }) { Text(if (file == null) "Attach signed report PDF" else "PDF attached ✓") }
                Muted("PDF up to 5 MB.")
            }
        }
        item {
            Button(
                enabled = !busy,
                onClick = { vm.publishReport(context, a, summary.trim(), file) { nav.popBackStack() } },
                modifier = Modifier.fillMaxWidth(),
            ) { Text("Publish and notify patient") }
        }
    }
}

// ---------------- Manage doctors & holidays ----------------

@Composable
private fun ManageScreen(vm: AppViewModel, nav: NavHostController, padding: PaddingValues) {
    val doctors by vm.doctors.collectAsStateWithLifecycle()
    val holidays by vm.holidays.collectAsStateWithLifecycle()
    val user by vm.user.collectAsStateWithLifecycle()
    var holidayDate by remember { mutableStateOf<LocalDate?>(null) }
    var holidayName by rememberSaveable { mutableStateOf("") }
    val dayNames = listOf("Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun")
    var openDoctor by rememberSaveable { mutableStateOf<String?>(null) }

    Screen(padding) {
        item { SectionTitle("Doctor availability") }

        item { SymbolKey(emptyList(), help = "The switch says whether a doctor is available today; patients see it when booking OPD. Tap a name for the note shown to patients, teleconsultation link, edit and remove.") }
        itemsIndexed(doctors, key = { _, d -> d.id }) { i, d ->
            var note by rememberSaveable(d.id) { mutableStateOf(d.note) }
            var teleNote by rememberSaveable(d.id) { mutableStateOf(d.teleNote) }
            var editing by rememberSaveable(d.id) { mutableStateOf(false) }
            var confirmRemove by remember { mutableStateOf(false) }
            ListLine(
                index = i, open = openDoctor == d.id, onToggle = { openDoctor = if (openDoctor == d.id) null else d.id },
                trailing = {
                    Hint(if (d.availableToday) "In clinic today" else "Not in clinic today") {
                        Switch(checked = d.availableToday, onCheckedChange = { vm.saveDoctor(d.copy(availableToday = it, note = note, teleNote = teleNote)) })
                    }
                },
                details = {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text("Teleconsultations")
                            Muted("Replies on " + d.replyDays.sorted().joinToString { dayNames[it - 1] })
                        }
                        Hint(if (d.teleAvailable) "Taking teleconsultations" else "Not taking teleconsultations") {
                            Switch(checked = d.teleAvailable, onCheckedChange = { vm.saveDoctor(d.copy(teleAvailable = it, note = note, teleNote = teleNote)) })
                        }
                    }
                    if (d.availableToday != d.teleAvailable) Muted(
                        if (d.teleAvailable) "On leave from the clinic, but still answering teleconsultations."
                        else "In clinic, but not taking teleconsultations."
                    )
                    if (!d.teleAvailable) {
                        OutlinedTextField(teleNote, { teleNote = it }, label = { Text("Note for teleconsultation patients") }, modifier = Modifier.fillMaxWidth())
                        TextButton(onClick = { vm.saveDoctor(d.copy(teleNote = teleNote.trim())) }) { Text("Save teleconsultation note") }
                    }
                    Muted(
                        when {
                            d.uid.isNotBlank() && d.uid == user?.uid -> "Teleconsultation: linked to this login"
                            d.uid.isNotBlank() -> "Teleconsultation: linked to the doctor's login"
                            else -> "Teleconsultation: off (the doctor signs in and taps \"This is me\")"
                        }
                    )
                    OutlinedTextField(note, { note = it }, label = { Text("Note for OPD patients (e.g. on leave till Monday)") }, modifier = Modifier.fillMaxWidth())
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        TextButton(onClick = { vm.saveDoctor(d.copy(note = note.trim())) }) { Text("Save note") }
                        if (d.uid != user?.uid) TextButton(onClick = { vm.linkDoctor(d) }) { Text("This is me") }
                        androidx.compose.foundation.layout.Spacer(Modifier.weight(1f))
                        SymButton(Icons.Filled.Edit, if (editing) "Close editing" else "Edit ${d.name}'s details") { editing = !editing }
                        SymButton(Icons.Filled.Close, "Remove ${d.name}", tint = MaterialTheme.colorScheme.error) { confirmRemove = true }
                    }
                    if (editing) DoctorForm(vm, d) { editing = false }
                },
            ) {
                Column(Modifier.weight(1f)) {
                    Text(d.name, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = androidx.compose.ui.text.style.TextOverflow.Ellipsis)
                    Text("${d.opdDays.sorted().joinToString { dayNames[it - 1] }} · ${d.hours}" + if (d.note.isNotBlank()) " · ${d.note}" else "",
                        style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1,
                        overflow = androidx.compose.ui.text.style.TextOverflow.Ellipsis)
                }
            }
            if (confirmRemove) AskDialog("Remove ${d.name}?", "Patients will no longer see this doctor when booking OPD. Existing appointments are not changed.",
                "Remove", danger = true, onOk = { vm.deleteDoctor(d.id) }, onClose = { confirmRemove = false })
        }
        item { AddDoctorCard(vm) }
        item { SectionTitle("Holidays") }
        itemsIndexed(holidays.sortedBy { it.date }, key = { _, h -> h.id }) { i, h ->
            ListLine(index = i, open = false, selected = false, onToggle = null, trailing = {
                SymButton(Icons.Filled.Close, "Remove ${h.name}", tint = MaterialTheme.colorScheme.error) { vm.removeHoliday(h.id) }
            }) {
                Text(shortDate(h.date), style = MaterialTheme.typography.labelMedium, modifier = Modifier.width(110.dp))
                Text(h.name, maxLines = 1, overflow = androidx.compose.ui.text.style.TextOverflow.Ellipsis)
            }
        }
        item {
            InfoCard {
                Text("Add holiday", fontWeight = FontWeight.SemiBold)
                DateField("Date", holidayDate, { holidayDate = it })
                OutlinedTextField(holidayName, { holidayName = it }, label = { Text("Name") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
                Button(
                    enabled = holidayDate != null && holidayName.isNotBlank(),
                    onClick = {
                        holidayDate?.let { vm.addHoliday(Dates.millis(it), holidayName.trim()) }
                        holidayDate = null; holidayName = ""
                    },
                ) { Text("Add and notify patients") }
            }
        }
        item { SectionTitle("Settings") }
        item {
            androidx.compose.material3.ListItem(
                headlineContent = { Text("FDG planning") },
                supportingContent = { Text(if (user?.admin == true) "Places per day (OPD, ward/ICU), points, reporting time" else "Places per day and rules (only an Admin can change them)") },
                modifier = Modifier.clickable { nav.navigate("fdgsettings") },
            )
        }
        if (user?.admin == true) item {
            androidx.compose.material3.ListItem(
                headlineContent = { Text("Staff & roles") },
                supportingContent = { Text("Add staff, job titles, admin rights") },
                modifier = Modifier.clickable { nav.navigate("staffadmin") },
            )
        }
        if (user?.admin == true) item {
            androidx.compose.material3.ListItem(
                headlineContent = { Text("Storage & archive") },
                supportingContent = { Text("Space used, archive old reports, send one back") },
                modifier = Modifier.clickable { nav.navigate("storage") },
            )
        }
        if (user?.admin == true) item {
            androidx.compose.material3.ListItem(
                headlineContent = { Text("Access log") },
                supportingContent = { Text("Who added a patient, gave, moved or cancelled an appointment, or opened a file, with the date and time") },
                modifier = Modifier.clickable { nav.navigate("accesslog") },
            )
        }
        if (user?.admin == true) item {
            androidx.compose.material3.ListItem(
                headlineContent = { Text("Remove test items") },
                supportingContent = { Text("Delete notices, patient questions, teleconsultations, follow-up questions and team posts made while testing") },
                modifier = Modifier.clickable { nav.navigate("testitems") },
            )
        }
        item {
            androidx.compose.material3.ListItem(
                headlineContent = { Text("Change password") },
                supportingContent = { Text("Choose a new password for your login") },
                modifier = Modifier.clickable { nav.navigate("password") },
            )
        }
        item {
            androidx.compose.material3.ListItem(
                headlineContent = { Text("Appearance") },
                supportingContent = { Text("Light or dark, and colour theme") },
                modifier = Modifier.clickable { nav.navigate("appearance") },
            )
        }
        item { com.nmconnect.ui.common.AppVersionLine() }
    }
}

@Composable
private fun AddDoctorCard(vm: AppViewModel) {
    InfoCard {
        Text("Add a doctor", fontWeight = FontWeight.SemiBold)
        DoctorForm(vm, null) {}
    }
}

/** Add a new doctor ([existing] = null) or edit an existing one. */
@OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class)
@Composable
private fun DoctorForm(vm: AppViewModel, existing: com.nmconnect.data.Doctor?, onSaved: () -> Unit) {
    val key = existing?.id ?: "new"
    var name by rememberSaveable(key) { mutableStateOf(existing?.name.orEmpty()) }
    var designation by rememberSaveable(key) { mutableStateOf(existing?.designation.orEmpty()) }
    var hours by rememberSaveable(key) { mutableStateOf(existing?.hours ?: "9:00 AM – 1:00 PM") }
    var days by rememberSaveable(key) { mutableStateOf(existing?.opdDays ?: listOf<Int>()) }
    // null: same as the OPD days until someone picks teleconsultation days of their own.
    var teleDays by rememberSaveable(key) {
        mutableStateOf(existing?.let { e -> e.replyDays.takeIf { it.sorted() != e.opdDays.sorted() } })
    }
    val tele = teleDays ?: days
    var tried by remember(key) { mutableStateOf(false) }
    val dayNames = listOf("Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun")
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        OutlinedTextField(name, { name = com.nmconnect.data.Names.titleCase(it) }, label = { Text("Name (e.g. Dr. A. Kumar)") }, modifier = Modifier.fillMaxWidth(), singleLine = true,
            isError = tried && name.isBlank())
        OutlinedTextField(designation, { designation = it }, label = { Text("Designation") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
        OutlinedTextField(hours, { hours = it }, label = { Text("OPD hours") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
        Muted("OPD days")
        androidx.compose.foundation.layout.FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            dayNames.forEachIndexed { i, label ->
                val day = i + 1
                FilterChip(
                    selected = day in days,
                    onClick = { days = if (day in days) days - day else days + day },
                    label = { Text(label) },
                )
            }
        }
        Muted("Teleconsultation days" + if (teleDays == null) " (same as the OPD days unless you change them)" else "")
        androidx.compose.foundation.layout.FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            dayNames.forEachIndexed { i, label ->
                val day = i + 1
                FilterChip(
                    selected = day in tele,
                    onClick = { teleDays = if (day in tele) tele - day else tele + day },
                    label = { Text(label) },
                )
            }
        }
        Button(
            onClick = {
                tried = true
                if (name.isBlank() || days.isEmpty() || tele.isEmpty()) return@Button
                tried = false
                val base = existing ?: com.nmconnect.data.Doctor(availableToday = true)
                vm.saveDoctor(base.copy(name = name.trim(), designation = designation.trim(), hours = hours.trim(), opdDays = days.sorted(), teleDays = tele.sorted()))
                if (existing == null) { name = ""; designation = ""; days = emptyList(); teleDays = null }
                onSaved()
            },
        ) { Text(if (existing == null) "Add doctor" else "Save changes") }
        if (tried && (name.isBlank() || days.isEmpty() || tele.isEmpty())) Text(
            when {
                name.isBlank() -> "Please fill in the name marked in red" + (if (days.isEmpty()) " and choose the OPD days." else ".")
                days.isEmpty() -> "Please choose the OPD days."
                else -> "Please choose the teleconsultation days."
            },
            color = MaterialTheme.colorScheme.error,
        )
    }
}
