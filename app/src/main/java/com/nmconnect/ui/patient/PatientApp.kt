package com.nmconnect.ui.patient

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.clickable
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.filled.Call
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material.icons.filled.Groups
import androidx.compose.material.icons.filled.Spa
import androidx.compose.material.icons.filled.UploadFile
import androidx.compose.material3.Icon
import androidx.compose.ui.Alignment
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.painterResource
import com.nmconnect.R
import com.nmconnect.data.Comfort
import com.nmconnect.ui.common.Warm
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Article
import androidx.compose.material.icons.filled.CalendarMonth
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.Menu
import androidx.compose.material3.Button
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.ListItem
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
import com.nmconnect.data.AppointmentStatus
import com.nmconnect.data.Dates
import com.nmconnect.data.DepartmentInfo
import com.nmconnect.data.DocKind
import com.nmconnect.data.PrepGuide
import com.nmconnect.data.RadiationSafety
import com.nmconnect.data.RequestKind
import com.nmconnect.data.RequestStatus
import com.nmconnect.data.ServiceCategory
import com.nmconnect.data.ServiceType
import com.nmconnect.data.SlotStatus
import com.nmconnect.ui.AppFrame
import com.nmconnect.ui.AppViewModel
import com.nmconnect.ui.NotificationsScreen
import com.nmconnect.ui.Tab
import com.nmconnect.ui.common.Bullets
import com.nmconnect.ui.common.ChoiceChips
import com.nmconnect.ui.common.DateField
import com.nmconnect.ui.common.InfoCard
import com.nmconnect.ui.common.Muted
import com.nmconnect.ui.common.SectionTitle
import com.nmconnect.ui.common.StatusChip
import com.nmconnect.ui.common.displayName
import com.nmconnect.ui.common.emptyState
import com.nmconnect.ui.common.openUrl
import java.time.LocalDate
import java.time.LocalTime

private val tabs = listOf(
    Tab("home", "Home", Icons.Filled.Home),
    Tab("appointments", "Visits", Icons.Filled.CalendarMonth),
    Tab("reports", "Reports", Icons.AutoMirrored.Filled.Article),
    Tab("more", "More", Icons.Filled.Menu),
)

private val titles = mapOf(
    "ask" to "Ask us a question", "enquiry" to "Your question",
    "home" to "NMConnect", "appointments" to "Your visits", "reports" to "Your reports", "more" to "More for you",
    "book" to "Book a visit", "scan" to "Scan request", "opd" to "See a doctor (OPD)", "change" to "Change your visit", "therapy" to "Your therapy",
    "documents" to "Send us documents", "followups" to "Follow-up", "followup" to "Follow-up", "language" to "Language", "doctors" to "Our doctors", "prep" to "Getting ready",
    "safety" to "Staying safe after", "contact" to "Reach us", "notifications" to "Messages for you", "appearance" to "Appearance", "privacy" to "Your privacy", "closeaccount" to "Delete my app account",
    "family" to "Patients on this account", "person" to "Patient details", "otherdoctor" to "See another doctor",
    "consults" to "Teleconsultation", "newconsult" to "Ask a doctor", "consult" to "Teleconsultation",
)

@Composable
fun PatientApp(vm: AppViewModel) {
    val nav = rememberNavController()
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
    PrivacyGate(vm)
    val uid = vm.user.collectAsStateWithLifecycle().value?.uid
    androidx.compose.runtime.LaunchedEffect(uid) { if (uid != null) vm.recordAppUsed() }
    AppFrame(vm, nav, tabs, titles, notifications.count { !it.read }, onNotifications = { nav.navigate("notifications") }) { padding ->
        NavHost(nav, startDestination = "home") {
            composable("home") { HomeScreen(vm, nav, padding, desk) }
            composable("appointments") { AppointmentsScreen(vm, nav, padding) }
            composable("reports") { ReportsScreen(vm, padding) }
            composable("more") { MoreScreen(nav, padding) }
            composable("book/{type}") { e -> BookScreen(vm, nav, padding, e.arguments?.getString("type")) }
            // From the Home tiles: a scan request shows only scans, an OPD visit shows only doctors.
            composable("scan") { BookScreen(vm, nav, padding, null, BookMode.SCAN) }
            composable("opd") { BookScreen(vm, nav, padding, ServiceType.OPD_CONSULT.name, BookMode.OPD) }
            composable("change/{id}") { e -> ChangeScreen(vm, nav, padding, e.arguments?.getString("id").orEmpty()) }
            composable("otherdoctor/{id}") { e -> ChangeScreen(vm, nav, padding, e.arguments?.getString("id").orEmpty(), RequestKind.CHANGE_DOCTOR) }
            composable("consults") { ConsultsScreen(vm, nav, padding) }
            composable("newconsult") { NewConsultScreen(vm, nav, padding) }
            composable("consult/{id}") { e -> com.nmconnect.ui.common.ConsultChat(vm, nav, padding, e.arguments?.getString("id").orEmpty(), asDoctor = false) }
            composable("therapy") { TherapyPlanScreen(vm, nav, padding) }
            composable("documents") { DocumentsScreen(vm, padding) }
            composable("doctors") { DoctorsScreen(vm, padding) }
            composable("prep/{type}") { e -> PrepScreen(padding, e.arguments?.getString("type")) }
            composable("safety") { SafetyScreen(padding) }
            composable("contact") { ContactScreen(padding) { nav.navigate("ask") } }
            composable("notifications") { NotificationsScreen(vm, padding) }
            composable("appearance") { com.nmconnect.ui.AppearanceScreen(padding, vm) }
            composable("privacy") { PrivacyScreen(padding) }
            composable("closeaccount") { Screen(padding) { item { com.nmconnect.ui.common.CloseAccountContent(vm) } } }
            composable("language") { LanguageScreen(padding) }
            composable("followups") { FollowUpsListScreen(vm, nav, padding) }
            composable("followup/{id}") { e -> com.nmconnect.ui.common.FollowUpThread(vm, padding, e.arguments?.getString("id").orEmpty(), asStaff = false) }
            composable("family") { FamilyScreen(vm, nav, padding) }
            composable("person/{id}") { e -> PersonScreen(vm, nav, padding, e.arguments?.getString("id").orEmpty()) }
            composable("ask") { com.nmconnect.ui.common.AskUsScreen(desk, nav, padding, vm.people.collectAsStateWithLifecycle().value) }
            composable("enquiry/{id}") { e -> com.nmconnect.ui.common.EnquiryThreadScreen(desk, padding, e.arguments?.getString("id").orEmpty(), asStaff = false) }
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

// ---------------- Home ----------------

private fun greeting(): String = when (java.time.LocalTime.now().hour) {
    in 4..11 -> "Good morning"
    in 12..16 -> "Good afternoon"
    else -> "Good evening"
}

/** Appointments that were cancelled recently and not yet re-booked: we gently offer a new time. */
private fun needsNewTime(appts: List<Appointment>, now: Long): List<Appointment> =
    appts.filter { a ->
        (a.status == AppointmentStatus.CANCELLED || a.status == AppointmentStatus.NO_SHOW) &&
            a.dateTime > now - 21L * 86_400_000L &&
            appts.none { it.type == a.type && it.isActive && it.createdAt > a.createdAt }
    }

@Composable
private fun SoftIcon(icon: androidx.compose.ui.graphics.vector.ImageVector, tint: androidx.compose.ui.graphics.Color, bg: androidx.compose.ui.graphics.Color) {
    androidx.compose.foundation.layout.Box(
        Modifier.size(44.dp).clip(CircleShape).background(bg),
        contentAlignment = Alignment.Center,
    ) { Icon(icon, null, tint = tint) }
}

@Composable
private fun HomeScreen(vm: AppViewModel, nav: NavHostController, padding: PaddingValues, desk: com.nmconnect.ui.common.DeskViewModel) {
    val user by vm.user.collectAsStateWithLifecycle()
    val appts by vm.appointments.collectAsStateWithLifecycle()
    val reports by vm.reports.collectAsStateWithLifecycle()
    val holidays by vm.holidays.collectAsStateWithLifecycle()
    val now = System.currentTimeMillis()
    val upcoming = appts.filter { it.isActive && it.dateTime >= Dates.startOfDay(now) }
    val next = upcoming.firstOrNull()
    val toRebook = needsNewTime(appts, now)
    val nextHoliday = holidays.firstOrNull { it.date >= Dates.startOfDay(now) }
    val firstName = user?.name?.trim().orEmpty() // full name, so titles/ranks ("Lt Col", "Dr") are not shown alone

    Screen(padding) {
        item {
            Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(vertical = 8.dp)) {
                com.nmconnect.ui.common.CareIllustration(Modifier.size(84.dp))
                Spacer(Modifier.width(16.dp))
                Column {
                    Text("${com.nmconnect.ui.common.tr(greeting())},", style = MaterialTheme.typography.titleMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    Text(firstName, style = MaterialTheme.typography.headlineMedium)
                    Muted(com.nmconnect.ui.common.tr("We're glad you're here."))
                }
            }
        }

        item { com.nmconnect.ui.common.UpdateBanner() }
        item { com.nmconnect.ui.common.RestoreCard(vm) }
        item { com.nmconnect.ui.common.PatientNoticeCards(desk) }
        item { com.nmconnect.ui.common.EnquiryReplyCards(desk, nav) }
        item { ConfirmCards(vm, nav) }
        item { FollowUpCards(vm, nav) }
        item { ConsultReplies(vm, nav) }
        item { CompleteDetailsCard(vm, nav) }
        item { SlotOffers(vm) }
        val waitingScans = appts.filter { it.isScan && !it.isPlanned && it.status == AppointmentStatus.REQUESTED }
        if (waitingScans.isNotEmpty()) item {
            InfoCard(onClick = { com.nmconnect.ui.goToTab(nav, "appointments", "home") }) {
                Text("Being planned: ${waitingScans.joinToString { it.type.label }}", fontWeight = FontWeight.SemiBold)
                Muted("We're finding the best date for you and will let you know here.")
            }
        }

        // A gentle message for anything that had to be cancelled.
        items(toRebook, key = { "rebook" + it.id }) { a ->
            InfoCard {
                Row(verticalAlignment = Alignment.Top) {
                    SoftIcon(Icons.Filled.Favorite, Warm.Rose, Warm.RoseLight)
                    Spacer(Modifier.width(14.dp))
                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Text(
                            if (a.status == AppointmentStatus.NO_SHOW) "Missed visit"
                            else "${a.type.label} cancelled",
                            style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold,
                        )
                        Text(
                            if (a.status == AppointmentStatus.NO_SHOW)
                                "We hope all is well. Book a new time whenever you're ready."
                            else
                                "We're sorry, ${Dates.date(a.dateTime)} had to be cancelled" + (if (a.notes.isNotBlank()) " (${a.notes.replaceFirstChar { it.lowercase() }})." else ".") + " We'll help you find a new time.",
                            style = MaterialTheme.typography.bodyMedium,
                        )
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Button(onClick = { nav.navigate(if (a.type.category == ServiceCategory.THERAPY) "contact" else "book/${a.type.name}") }) { Text("Find a new time") }
                            TextButton(onClick = { nav.navigate("contact") }) { Text("Talk to us") }
                        }
                    }
                }
            }
        }

        item {
            if (next != null) {
                InfoCard(highlight = true) {
                    Muted(if (next.type.category == ServiceCategory.THERAPY) "Your next therapy" else "We'll see you on")
                    Text(Dates.date(next.dateTime), style = MaterialTheme.typography.headlineSmall)
                    Text("${Dates.time(next.dateTime)} · ${next.type.label}", style = MaterialTheme.typography.titleMedium)
                    if (next.doctorName.isNotBlank()) Muted("With ${next.doctorName}")
                    StatusChip(next.status, forPatient = true)
                    if (next.status == AppointmentStatus.CHECKED_IN && next.queueNumber > 0) {
                        Text("Token ${next.queueNumber}",
                            style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                    }
                    Text(com.nmconnect.ui.common.tr(PrepGuide.whatToExpect(next.type)), style = MaterialTheme.typography.bodyMedium)
                    Row {
                        TextButton(onClick = { nav.navigate("prep/${next.type.name}") }) { Text(com.nmconnect.ui.common.tr("How to prepare")) }
                        TextButton(onClick = { nav.navigate("change/${next.id}") }) { Text("Need to change it?") }
                    }
                }
            } else if (toRebook.isEmpty()) {
                InfoCard {
                    Text("Nothing booked right now", style = MaterialTheme.typography.titleMedium)
                                        Button(onClick = { nav.navigate("book/NONE") }) { Text("Book a visit") }
                }
            }
        }

        val fresh = reports.filter { now - it.readyAt < 14L * 86_400_000L }
        if (fresh.isNotEmpty()) item {
            InfoCard(onClick = { com.nmconnect.ui.goToTab(nav, "reports", "home") }) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    SoftIcon(Icons.AutoMirrored.Filled.Article, Warm.Honey, Warm.HoneyLight)
                    Spacer(Modifier.width(14.dp))
                    Column {
                        Text("Your report is ready", fontWeight = FontWeight.SemiBold)
                        Muted(fresh.joinToString { com.nmconnect.ui.common.tr(it.title) } + ". Tap to read it.")
                    }
                }
            }
        }


        item { SectionTitle("How can we help?") }
        item {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    HelpTile("Scan request", Icons.Filled.CalendarMonth, Modifier.weight(1f)) { nav.navigate("scan") }
                    HelpTile("OPD visit", Icons.Filled.Groups, Modifier.weight(1f)) { nav.navigate("opd") }
                }
                Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    HelpTile("Teleconsult", Icons.Filled.Call, Modifier.weight(1f)) { nav.navigate("consults") }
                    HelpTile("My therapy", Icons.Filled.Spa, Modifier.weight(1f)) { nav.navigate("therapy") }
                }
                Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    HelpTile("My reports", Icons.AutoMirrored.Filled.Article, Modifier.weight(1f)) { com.nmconnect.ui.goToTab(nav, "reports", "home") }
                    HelpTile("Send a document", Icons.Filled.UploadFile, Modifier.weight(1f)) { nav.navigate("documents") }
                }
                Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    HelpTile("Doctors & holidays", Icons.Filled.Groups, Modifier.weight(1f)) { nav.navigate("doctors") }
                    // One tile for reaching the department: call, directions, and Ask us a question.
                    HelpTile("Call, visit or ask us", Icons.Filled.Call, Modifier.weight(1f)) { nav.navigate("contact") }
                }
            }
        }
        if (nextHoliday != null) item {
            Muted("Closed on ${Dates.date(nextHoliday.date)} (${nextHoliday.name}).")
        }
    }
}

@Composable
private fun HelpTile(label: String, icon: androidx.compose.ui.graphics.vector.ImageVector, modifier: Modifier, onClick: () -> Unit) {
    // Raised, soft 3D tile shared with the staff app.
    com.nmconnect.ui.common.Tile3D(com.nmconnect.ui.common.tr(label), icon, modifier, onClick = onClick)
}

// ---------------- Appointments ----------------

private fun whenText(a: Appointment): String = if (a.isPlanned) Dates.dateTime(a.dateTime) else "Date to be planned"

@Composable
private fun AppointmentCard(a: Appointment, nav: NavHostController, pendingRequest: Boolean, vm: AppViewModel? = null) {
    val context = LocalContext.current
    InfoCard {
        Text(a.type.label, style = MaterialTheme.typography.titleMedium)
        if (a.patientName.isNotBlank()) Muted("For ${a.patientName}")
        Text(whenText(a))
        if (a.doctorName.isNotBlank()) Muted("With ${a.doctorName}")
        if (vm != null && a.isActive && a.type == ServiceType.OPD_CONSULT) {
            val doctors by vm.doctors.collectAsStateWithLifecycle()
            val doc = doctors.firstOrNull { it.id == a.doctorId || it.name == a.doctorName }
            if (doc != null && !doc.availableToday) {
                Text("${doc.name} is not available${if (doc.note.isNotBlank()) " (${doc.note})" else ""}.", color = MaterialTheme.colorScheme.error)
            }
            Row {
                TextButton(onClick = { nav.navigate("otherdoctor/${a.id}") }) { Text("See another doctor") }
                TextButton(onClick = { nav.navigate("newconsult") }) { Text("Teleconsult instead") }
            }
        }
        if (a.isScan && a.source != com.nmconnect.data.PatientSource.OPD) Muted("Patient in ${a.source.label}" + if (a.priorityReason.isNotBlank()) " · ${a.priorityReason}" else "")
        if (a.isActive && a.isPlanned && a.patientConfirmedAt > 0) Text("You've confirmed you'll come ✓", color = MaterialTheme.colorScheme.primary)
        if (a.notes.isNotBlank()) Muted(a.notes)
        if (a.isScan && !a.isPlanned && a.status == AppointmentStatus.REQUESTED) {
            Muted("Date to be planned by the department.")
        }
        StatusChip(a.status, forPatient = true)
        if (vm != null && a.requisitionUrl.isNotBlank()) {
            TextButton(onClick = { vm.openFile(context, a.requisitionUrl) }) { Text("View requisition form") }
        }
        if (a.isActive) Row {
            TextButton(onClick = { nav.navigate("prep/${a.type.name}") }) { Text(com.nmconnect.ui.common.tr("How to prepare")) }
            if (pendingRequest) TextButton(onClick = {}, enabled = false) { Text("We're looking at your request") }
            else TextButton(onClick = { nav.navigate("change/${a.id}") }) { Text(if (a.isPlanned) "Need to change it?" else "Cancel request") }
        }
        if (a.status == AppointmentStatus.CANCELLED || a.status == AppointmentStatus.NO_SHOW) {
                        TextButton(onClick = { nav.navigate(if (a.type.category == ServiceCategory.THERAPY) "contact" else "book/${a.type.name}") }) { Text("Find a new time") }
        }
    }
}

/** Freed scan times offered to a patient who is waiting for the same scan. */
@Composable
private fun SlotOffers(vm: AppViewModel) {
    val user by vm.user.collectAsStateWithLifecycle()
    val appts by vm.appointments.collectAsStateWithLifecycle()
    val slots by vm.openSlots.collectAsStateWithLifecycle()
    val busy by vm.busy.collectAsStateWithLifecycle()
    val now = System.currentTimeMillis()
    val waiting = appts.filter { it.isScan && !it.isPlanned && it.status == AppointmentStatus.REQUESTED }
    val mine = slots.filter { it.status == SlotStatus.CLAIMED && it.claimedBy == user?.uid }
    val offers = slots.filter { s -> s.status == SlotStatus.OPEN && s.dateTime > now && waiting.any { it.type == s.type } }
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        mine.forEach { s ->
            InfoCard {
                Text("We're confirming your time", fontWeight = FontWeight.SemiBold)
                Text("${s.type.label} · ${Dates.dateTime(s.dateTime)}")
                Muted("Awaiting confirmation.")
            }
        }
        offers.forEach { s ->
            val w = waiting.first { it.type == s.type }
            InfoCard(highlight = true) {
                Text("A time just opened up for you", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
                Text("${s.type.label} · ${Dates.dateTime(s.dateTime)}")
                Muted("Freed by a cancellation. Optional.")
                Button(onClick = { vm.claimSlot(s, w) }, enabled = !busy) { Text("Yes, I'd like this time") }
            }
        }
    }
}

@Composable
private fun AppointmentsScreen(vm: AppViewModel, nav: NavHostController, padding: PaddingValues) {
    val appts by vm.appointments.collectAsStateWithLifecycle()
    val requests by vm.requests.collectAsStateWithLifecycle()
    val pendingIds = requests.filter { it.status == RequestStatus.PENDING }.map { it.appointmentId }.toSet()
    val (active, past) = appts.partition { it.isActive }
    Screen(padding) {
        item { Button(onClick = { nav.navigate("book/NONE") }, modifier = Modifier.fillMaxWidth()) { Text("Book a visit") } }
        item { SlotOffers(vm) }
        item { SectionTitle("Upcoming") }
        emptyState(active.isEmpty(), "Nothing coming up. Whenever you need us, we're here.")
        items(active, key = { it.id }) { AppointmentCard(it, nav, it.id in pendingIds, vm) }
        if (requests.isNotEmpty()) {
            item { SectionTitle("Your requests") }
            items(requests, key = { it.id }) { r ->
                InfoCard {
                    Text("${r.kind.label}: ${r.appointmentLabel}", fontWeight = FontWeight.SemiBold)
                    if (r.preferredDate > 0) Muted("Preferred date: ${Dates.date(r.preferredDate)}")
                    if (r.reason.isNotBlank()) Muted("Reason: ${r.reason}")
                    Text(r.status.label, color = MaterialTheme.colorScheme.primary)
                    if (r.staffNote.isNotBlank()) Muted("From us: ${r.staffNote}")
                }
            }
        }
        if (past.isNotEmpty()) {
            item { SectionTitle("Past") }
            items(past.reversed(), key = { it.id }) { AppointmentCard(it, nav, false, vm) }
        }
    }
}

/** What the booking screen offers: everything, only scans (PET-CT / gamma), or only an OPD doctor visit. */
private enum class BookMode { ALL, SCAN, OPD }

@Composable
private fun BookScreen(vm: AppViewModel, nav: NavHostController, padding: PaddingValues, typeArg: String?, modeArg: BookMode? = null) {
    val initial = ServiceType.entries.firstOrNull { it.name == typeArg && it.category != ServiceCategory.THERAPY }
    // "Find a new time" for a scan opens scans only; for an OPD visit, doctors only.
    val mode = modeArg ?: when (initial?.category) {
        null -> BookMode.ALL
        ServiceCategory.OPD -> BookMode.OPD
        else -> BookMode.SCAN
    }
    var category by rememberSaveable { mutableStateOf(initial?.category) }
    var type by rememberSaveable { mutableStateOf(initial) }
    val people by vm.people.collectAsStateWithLifecycle()
    var personId by rememberSaveable { mutableStateOf<String?>(null) }
    val person = people.firstOrNull { it.id == personId } ?: people.firstOrNull()

    Screen(padding) {
        item {
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(com.nmconnect.ui.common.tr("How can we help?"), style = MaterialTheme.typography.headlineSmall)
                Muted("Take it one step at a time. We're here with you.")
            }
        }
        item { StepTitle(1, com.nmconnect.ui.common.tr("Who is this for?")) }
        item {
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                if (people.isNotEmpty()) com.nmconnect.ui.common.OptionList(
                    people, person,
                    label = { it.name },
                    sub = { if (it.relation != com.nmconnect.data.Relation.SELF && it.id.isNotEmpty()) it.relation.label else "Myself" },
                ) { personId = it.id }
                TextButton(onClick = { nav.navigate("person/new") }) { Text("+ Add a family member") }
            }
        }
        if (person == null) {
            item { Muted("Please add the patient's details first.") }
            return@Screen
        }
        if (mode != BookMode.OPD) item { StepTitle(2, com.nmconnect.ui.common.tr("What do you need?")) }
        if (mode != BookMode.OPD) item {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                com.nmconnect.ui.common.ChoiceCard(com.nmconnect.ui.common.tr("PET-CT scan"), "FDG, PSMA or DOTA", Icons.Filled.Spa, category == ServiceCategory.PET) {
                    if (category != ServiceCategory.PET) { category = ServiceCategory.PET; type = null }
                }
                com.nmconnect.ui.common.ChoiceCard(com.nmconnect.ui.common.tr("Gamma camera scan"), "Bone, thyroid, renal, heart and more", Icons.Filled.Favorite, category == ServiceCategory.GAMMA) {
                    if (category != ServiceCategory.GAMMA) { category = ServiceCategory.GAMMA; type = null }
                }
                if (mode == BookMode.ALL) com.nmconnect.ui.common.ChoiceCard(com.nmconnect.ui.common.tr("See a doctor (OPD)"), "Choose your doctor and day", Icons.Filled.Groups, category == ServiceCategory.OPD) {
                    category = ServiceCategory.OPD; type = ServiceType.OPD_CONSULT
                }
            }
        }
        when (if (mode == BookMode.OPD) ServiceCategory.OPD else category) {
            null -> {}
            ServiceCategory.OPD -> item { OpdBooking(vm, nav, person) }
            else -> {
                item { StepTitle(3, com.nmconnect.ui.common.tr("Which scan did your doctor ask for?")) }
                item {
                    val scans = ServiceType.entries.filter { it.category == category }
                    if (category == ServiceCategory.PET) {
                        com.nmconnect.ui.common.OptionList(scans, type, { it.label }) { type = it }
                    } else {
                        com.nmconnect.ui.common.SearchPicker(com.nmconnect.ui.common.tr("Choose a scan"), scans, type, { it.label }, { it.group }, { it.keywords }) { type = it }
                    }
                }
                item { StepTitle(4, com.nmconnect.ui.common.tr("Send the requisition form")) }
                item { ScanRequest(vm, nav, type, person) }
            }
        }
        type?.takeIf { it != ServiceType.OPD_CONSULT }?.let { t ->
            item { SectionTitle("What to expect") }
            item { Text(com.nmconnect.ui.common.tr(PrepGuide.whatToExpect(t)), style = MaterialTheme.typography.bodyMedium) }
            item { SectionTitle("How to prepare") }
            item { Bullets(PrepGuide.forType(t)) }
        }
    }
}

@Composable
private fun StepTitle(n: Int, text: String) {
    Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(top = 8.dp)) {
        androidx.compose.foundation.layout.Box(
            Modifier.size(26.dp).clip(androidx.compose.foundation.shape.CircleShape).background(MaterialTheme.colorScheme.primary),
            contentAlignment = Alignment.Center,
        ) { Text("$n", color = MaterialTheme.colorScheme.onPrimary, style = MaterialTheme.typography.labelLarge) }
        Spacer(Modifier.width(10.dp))
        Text(text, style = MaterialTheme.typography.titleMedium)
    }
}

@Composable
private fun ScanRequest(vm: AppViewModel, nav: NavHostController, type: ServiceType?, person: com.nmconnect.data.Person) {
    val context = LocalContext.current
    val busy by vm.busy.collectAsStateWithLifecycle()
    var form by remember { mutableStateOf<android.net.Uri?>(null) }
    var notes by rememberSaveable { mutableStateOf("") }
    var source by rememberSaveable { mutableStateOf(com.nmconnect.data.PatientSource.OPD) }
    var priority by rememberSaveable { mutableStateOf("") }
    val details = remember(type?.category) { com.nmconnect.ui.common.ScanForm(com.nmconnect.data.Appointment()) }
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        if (person.age <= 0) InfoCard(onClick = { nav.navigate("person/${person.id.ifEmpty { "self" }}") }) {
            Text("Please add ${person.name.substringBefore(" ")}'s details first", fontWeight = FontWeight.SemiBold)
            Muted("Age, sex and service details help us plan the scan. Tap here.")
        }
        Muted("A clear photo or PDF of your doctor's form is enough. We'll plan the date and let you know here.")
        com.nmconnect.ui.common.AttachButtons(enabled = !busy, onFile = { form = it })
        form?.let { Muted("Attached: ${displayName(context, it)} ✓") }
        Text("Where is ${person.name.substringBefore(" ")} now?", style = MaterialTheme.typography.titleSmall)
        com.nmconnect.ui.common.OptionList(
            listOf(com.nmconnect.data.PatientSource.OPD, com.nmconnect.data.PatientSource.WARD, com.nmconnect.data.PatientSource.ICU), source,
            { if (it == com.nmconnect.data.PatientSource.OPD) "At home (OPD)" else "Admitted in ${it.label}" },
        ) { source = it }
        OutlinedTextField(priority, { priority = it }, label = { Text("Any reason it is urgent? (optional)") },
            modifier = Modifier.fillMaxWidth(), minLines = 1)
        type?.let { t ->
            Text("About the scan (if you know; you can copy from the doctor's form)", style = MaterialTheme.typography.titleSmall)
            com.nmconnect.ui.common.ScanFields(details, t, askWhere = false)
        }
        OutlinedTextField(notes, { notes = it }, label = { Text("Anything else we should know? (optional)") },
            modifier = Modifier.fillMaxWidth(), minLines = 2)
        Button(
            enabled = !busy && type != null && form != null,
            onClick = {
                val t = type; val f = form
                if (t != null && f != null) vm.requestScan(context, person, t, f, notes.trim(), source, priority.trim(), details.apply(com.nmconnect.data.Appointment())) { nav.popBackStack() }
            },
            modifier = Modifier.fillMaxWidth(),
        ) { Text(com.nmconnect.ui.common.tr("Send my request")) }
        if (type == null) Muted("Choose the scan your doctor asked for.")
        else if (form == null) Muted("Please attach the requisition form to continue.")
    }
}

@Composable
private fun OpdBooking(vm: AppViewModel, nav: NavHostController, person: com.nmconnect.data.Person) {
    val doctors by vm.doctors.collectAsStateWithLifecycle()
    val holidays by vm.holidays.collectAsStateWithLifecycle()
    val busy by vm.busy.collectAsStateWithLifecycle()
    var doctorId by rememberSaveable { mutableStateOf<String?>(null) }
    var date by remember { mutableStateOf<LocalDate?>(null) }
    var slot by remember { mutableStateOf<LocalTime?>(null) }
    var notes by rememberSaveable { mutableStateOf("") }
    val doctor = doctors.firstOrNull { it.id == doctorId }
    val holidayDates = holidays.map { Dates.toLocalDate(it.date) }.toSet()
    val dayNames = listOf("Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun")

    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        SectionTitle("Which doctor would you like to see?")
        if (doctors.isEmpty()) Muted("Please call us to book.")
        doctors.forEach { d ->
            val selected = d.id == doctorId
            InfoCard(highlight = selected, onClick = { doctorId = d.id; date = null }) {
                Text(d.name, style = MaterialTheme.typography.titleMedium)
                if (d.designation.isNotBlank()) Muted(d.designation)
                Muted("OPD: ${d.opdDays.sorted().joinToString { dayNames[it - 1] }} · ${d.hours}")
                if (!d.availableToday && d.note.isNotBlank()) Muted(d.note)
            }
        }
        if (doctor != null) {
            SectionTitle("When would you like to come?")
            DateField("Pick a date", date, { date = it }, selectable = { day ->
                !day.isBefore(Dates.today()) && day.dayOfWeek.value in doctor.opdDays && day !in holidayDates
            })
            com.nmconnect.ui.common.WrapChips(Dates.slots, slot, { Dates.slotLabel(it) }) { slot = it }
            OutlinedTextField(notes, { notes = it }, label = { Text("Anything we should know? (optional)") },
                modifier = Modifier.fillMaxWidth(), minLines = 2)
            val d = date; val s = slot
            Button(
                enabled = !busy && d != null && s != null,
                onClick = { if (d != null && s != null) vm.requestOpd(person, Dates.millis(d, s), doctor, notes.trim()) { nav.popBackStack() } },
                modifier = Modifier.fillMaxWidth(),
            ) { Text("Send my request") }
        }
    }
}

@Composable
private fun ChangeScreen(vm: AppViewModel, nav: NavHostController, padding: PaddingValues, id: String, initial: RequestKind = RequestKind.RESCHEDULE) {
    val appts by vm.appointments.collectAsStateWithLifecycle()
    val doctors by vm.doctors.collectAsStateWithLifecycle()
    val a = appts.firstOrNull { it.id == id }
    var kind by rememberSaveable { mutableStateOf(initial) }
    var newDoctorId by rememberSaveable { mutableStateOf<String?>(null) }
    var date by remember { mutableStateOf<LocalDate?>(null) }
    var reason by rememberSaveable { mutableStateOf("") }
    val busy by vm.busy.collectAsStateWithLifecycle()

    Screen(padding) {
        if (a == null) { item { Text("Appointment not found.") }; return@Screen }
        item {
            InfoCard {
                Text(a.type.label, style = MaterialTheme.typography.titleMedium)
                Text(whenText(a))
            }
        }
                item { SectionTitle("What would you like to do?") }
        val isOpd = a.type == ServiceType.OPD_CONSULT
        val kinds = if (a.isPlanned) RequestKind.entries.filter { it != RequestKind.CHANGE_DOCTOR || isOpd } else listOf(RequestKind.CANCEL)
        val k = if (kind in kinds) kind else kinds.first()
        item { ChoiceChips(kinds, k, { it.label }) { kind = it } }
        if (k == RequestKind.RESCHEDULE && !a.isScan) item { DateField("Preferred new date", date, { date = it }) }
        if (k == RequestKind.RESCHEDULE && a.isScan) item { Muted("The department will plan a new date.") }
        val others = doctors.filter { it.id != a.doctorId && it.name != a.doctorName }
        if (k == RequestKind.CHANGE_DOCTOR) {
            item { Muted("Same day and time.") }
            items(others, key = { "d" + it.id }) { d ->
                InfoCard(highlight = d.id == newDoctorId, onClick = { newDoctorId = d.id }) {
                    Text(d.name, style = MaterialTheme.typography.titleMedium)
                    Muted(listOf(d.designation, if (d.availableToday) "" else d.note).filter { it.isNotBlank() }.joinToString(" · "))
                }
            }
        }
        if (k == RequestKind.UNABLE_TO_COME) item { Muted("We'll offer the slot to someone else.") }
        item {
            OutlinedTextField(reason, { reason = it }, label = { Text("Would you like to tell us why? (optional)") }, modifier = Modifier.fillMaxWidth(), minLines = 2)
        }
        item {
            Button(
                enabled = !busy && (k != RequestKind.RESCHEDULE || a.isScan || date != null) && (k != RequestKind.CHANGE_DOCTOR || newDoctorId != null),
                onClick = {
                    vm.submitChange(a, k, date?.let { Dates.millis(it) } ?: 0L, reason.trim(), others.firstOrNull { it.id == newDoctorId }) { nav.popBackStack() }
                },
                modifier = Modifier.fillMaxWidth(),
            ) { Text(if (k == RequestKind.CHANGE_DOCTOR) "Ask to see this doctor" else "Send ${k.label.lowercase()} request") }
        }
            }
}

// ---------------- Reports ----------------

/** An archived report: gentle words, and a way to ask for it back. */
@Composable
private fun ArchivedReportNote(r: com.nmconnect.data.Report, onAsk: () -> Unit) {
    androidx.compose.material3.Surface(
        color = MaterialTheme.colorScheme.secondaryContainer, shape = MaterialTheme.shapes.medium,
        modifier = Modifier.fillMaxWidth(),
    ) {
        Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Text("To keep the app light, the file of this report is now kept safely in the department's archive. Nothing is lost.")
            if (r.reRequestedAt > 0) {
                Text("We've got your request. The report will be back here soon, and we'll let you know.", color = MaterialTheme.colorScheme.primary, fontWeight = FontWeight.SemiBold)
            } else {
                Muted("If you'd like it in the app again, just ask. We'll gladly put it back.")
                OutlinedButton(onClick = onAsk) { Text("Ask for it again") }
            }
        }
    }
}

@Composable
private fun ReportsScreen(vm: AppViewModel, padding: PaddingValues) {
    val reports by vm.reports.collectAsStateWithLifecycle()
    val appts by vm.appointments.collectAsStateWithLifecycle()
    val context = LocalContext.current
    val inProgress = appts.filter { it.status == AppointmentStatus.COMPLETED }
    Screen(padding) {
        if (inProgress.isNotEmpty()) {
            item { SectionTitle("Being reported") }
            items(inProgress, key = { "p" + it.id }) { a ->
                InfoCard { Text(a.type.label); Muted("Scanned ${Dates.date(a.dateTime)}. Report pending.") }
            }
        }
        item { SectionTitle("Ready") }
        emptyState(reports.isEmpty(), "No reports yet. We'll let you know the moment one is ready.")
        if (reports.isEmpty()) item { Muted(com.nmconnect.ui.common.tr("Had a scan with us before you installed the app? Show this app at reception and we'll add your earlier visits and reports to it.")) }
        items(reports, key = { it.id }) { r ->
            InfoCard(highlight = r.collectedAt == 0L) {
                Text(r.title, style = MaterialTheme.typography.titleMedium)
                if (r.patientName.isNotBlank()) Muted("For ${r.patientName}")
                Muted("Ready on ${Dates.date(r.readyAt)}")
                if (r.summary.isNotBlank()) Text(r.summary, style = MaterialTheme.typography.bodyMedium)
                if (r.fileUrl.isNotBlank()) Button(onClick = { vm.openReport(context, r) }) { Text("Open report") }
                if (r.isArchived) ArchivedReportNote(r) { vm.askReportAgain(r) }
                if (r.collectedAt == 0L) {
                    Text(
                        "Please collect the ink-signed hard copy of this report" + (if (r.isGamma) ", with the scan images," else "") +
                            " from the department. The copy in the app is for your convenience.",
                        style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.SemiBold,
                    )
                } else {
                    Text(
                        "Hard copy collected on ${Dates.date(r.collectedAt)}" + if (r.collectedBy.isNotBlank() && r.collectedBy != "Self") " by ${r.collectedBy}" else "",
                        color = MaterialTheme.colorScheme.primary,
                    )
                }
            }
        }
            }
}

// ---------------- More ----------------

@Composable
private fun MoreScreen(nav: NavHostController, padding: PaddingValues) {
    val entries = listOf(
        "family" to ("Patients on this account" to "Yourself, spouse, parents or children"),
        "consults" to ("Teleconsultation" to "Ask a doctor from home with your latest reports"),
        "therapy" to ("My therapy" to "Cycle dates, what to send, how you're feeling"),
        "documents" to ("Send documents" to "Therapy documents, follow-up reports, old scans"),
        "doctors" to ("Doctors & holidays" to "OPD days, availability, department holidays"),
        "prep/ALL" to ("Scan preparation" to "Fasting, hydration and medicines before your scan"),
        "safety" to ("Radiation safety" to "Precautions after a scan or therapy"),
        "contact" to ("Contact & directions" to "Phone, email, timings, map"),
        "notifications" to ("Notifications" to "Messages from the department"),
        "followups" to ("Follow-up" to "Questions from your doctors after a scan"),
        "language" to ("Settings: language" to "English and Indian languages"),
        "appearance" to ("Settings: appearance" to "Light or dark, colour theme"),
        "privacy" to ("Settings: privacy" to "What we keep, who sees it, your rights"),
    )
    Screen(padding) {
        items(entries) { (route, text) ->
            ListItem(
                headlineContent = { Text(com.nmconnect.ui.common.tr(text.first)) },
                supportingContent = { Text(text.second) },
                modifier = Modifier.clickable { nav.navigate(route) },
            )
            HorizontalDivider()
        }
        item {
            TextButton(onClick = { nav.navigate("closeaccount") }, modifier = Modifier.fillMaxWidth().padding(top = 8.dp)) {
                Text(com.nmconnect.ui.common.tr("Delete my app account"), color = MaterialTheme.colorScheme.error)
            }
        }
        item { com.nmconnect.ui.common.AppVersionLine() }
    }
}

@Composable
private fun TherapyScreen(vm: AppViewModel, nav: NavHostController, padding: PaddingValues) {
    val appts by vm.appointments.collectAsStateWithLifecycle()
    val therapy = appts.filter { it.type.category == ServiceCategory.THERAPY }
    val (active, past) = therapy.partition { it.isActive }
    Screen(padding) {
        item { SectionTitle("Scheduled") }
        emptyState(active.isEmpty(), "No therapy planned yet. Your doctor will plan it with you after your consultation, and we'll walk you through every step.")
        items(active, key = { it.id }) { a ->
            AppointmentCard(a, nav, false)
        }
        active.firstOrNull()?.let { a ->
            item { SectionTitle("Before your ${a.type.label}") }
            item { Bullets(PrepGuide.forType(a.type)) }
        }
        item { SectionTitle("Documents for therapy") }
        item {
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Muted("Consent forms, blood tests, treatment summaries.")
                OutlinedButton(onClick = { nav.navigate("documents") }) { Text("Send therapy documents") }
            }
        }
        item { SectionTitle("After therapy") }
        item { Bullets(RadiationSafety.afterTherapy) }
        if (past.isNotEmpty()) {
            item { SectionTitle("Completed cycles") }
            items(past, key = { "past" + it.id }) { a -> InfoCard { Text(a.type.label); Muted(Dates.date(a.dateTime)) } }
        }
    }
}

@Composable
private fun DocumentsScreen(vm: AppViewModel, padding: PaddingValues) {
    val docs by vm.documents.collectAsStateWithLifecycle()
    val busy by vm.busy.collectAsStateWithLifecycle()
    val context = LocalContext.current
    var kind by rememberSaveable { mutableStateOf(DocKind.FOLLOW_UP_REPORT) }
    var note by rememberSaveable { mutableStateOf("") }
    Screen(padding) {
        item { Muted("PDF or photo, up to 5 MB.") }
        item { com.nmconnect.ui.common.OptionList(DocKind.entries, kind, { it.label }) { kind = it } }
        item { OutlinedTextField(note, { note = it }, label = { Text("Note (optional)") }, modifier = Modifier.fillMaxWidth()) }
        item {
            com.nmconnect.ui.common.AttachButtons(enabled = !busy) { uri -> vm.upload(context, kind, uri, note.trim()) { note = "" } }
        }
        item { SectionTitle("Sent") }
        emptyState(docs.isEmpty(), "You haven't sent anything yet.")
        items(docs, key = { it.id }) { d ->
            InfoCard {
                Text(d.fileName, fontWeight = FontWeight.SemiBold)
                Muted("${d.kind.label} · ${Dates.dateTime(d.uploadedAt)}")
                if (d.note.isNotBlank()) Muted(d.note)
                Text(if (d.reviewed) "We have it, thank you" else "We'll look at it soon", color = MaterialTheme.colorScheme.primary)
            }
        }
    }
}

@Composable
private fun DoctorsScreen(vm: AppViewModel, padding: PaddingValues) {
    val doctors by vm.doctors.collectAsStateWithLifecycle()
    val holidays by vm.holidays.collectAsStateWithLifecycle()
    val dayNames = listOf("Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun")
    val today = Dates.today().dayOfWeek.value
    Screen(padding) {
        item { SectionTitle("Doctors") }
        items(doctors, key = { it.id }) { d ->
            InfoCard(highlight = d.availableToday && today in d.opdDays) {
                Text(d.name, style = MaterialTheme.typography.titleMedium)
                Muted(d.designation)
                Text("OPD: ${d.opdDays.sorted().joinToString { dayNames[it - 1] }} · ${d.hours}")
                Text(
                    when {
                        !d.availableToday -> "Not available today"
                        today in d.opdDays -> "In OPD today"
                        else -> "No OPD today"
                    },
                    color = MaterialTheme.colorScheme.primary,
                )
                if (d.note.isNotBlank()) Muted(d.note)
                if (d.canTeleconsult) Text(
                    "Teleconsultation: " + if (d.teleAvailable) "replies on ${d.replyDays.sorted().joinToString { dayNames[it - 1] }}"
                    else "not right now" + if (d.teleNote.isNotBlank()) " (${d.teleNote})" else ""
                )
            }
        }
        item { SectionTitle("Department holidays") }
        val upcoming = holidays.filter { it.date >= Dates.startOfDay(System.currentTimeMillis()) }
        emptyState(upcoming.isEmpty(), "No upcoming holidays listed.")
        items(upcoming, key = { it.id }) { h -> InfoCard { Text(h.name); Muted(Dates.date(h.date)) } }
        if (DepartmentInfo.hours.isNotBlank()) item { Muted(DepartmentInfo.hours) }
    }
}

@Composable
private fun PrepScreen(padding: PaddingValues, typeArg: String?) {
    var type by rememberSaveable { mutableStateOf(ServiceType.entries.firstOrNull { it.name == typeArg } ?: ServiceType.PET_CT_FDG) }
    Screen(padding) {
        item { com.nmconnect.ui.common.SearchPicker(com.nmconnect.ui.common.tr("Choose a scan or therapy"), ServiceType.entries.filter { it != ServiceType.OPD_CONSULT }, type, { it.label }, { it.group.ifEmpty { it.category.label } }, { it.keywords }) { type = it } }
        item { SectionTitle(type.label) }
        item { Bullets(PrepGuide.forType(type)) }
        item { Muted("General guidance. Always follow the specific instructions given by your department.") }
    }
}

@Composable
private fun SafetyScreen(padding: PaddingValues) {
    Screen(padding) {
        item { SectionTitle("After a diagnostic scan") }
        item { Bullets(RadiationSafety.afterScan) }
        item { SectionTitle("After radionuclide therapy") }
        item { Bullets(RadiationSafety.afterTherapy) }
        item { Muted("Your discharge sheet has the exact precautions for your dose. Contact the department if you are unsure.") }
    }
}

@Composable
private fun ContactScreen(padding: PaddingValues, onAsk: () -> Unit) {
    val context = LocalContext.current
    Screen(padding) {
        item {
            InfoCard {
                Text(com.nmconnect.ui.common.tr("Ask us a question"), style = MaterialTheme.typography.titleMedium)
                Muted("Write to us here and any of our staff can reply in the app. For anything urgent, please call.")
                Button(onClick = onAsk, modifier = Modifier.fillMaxWidth().padding(top = 8.dp)) { Text(com.nmconnect.ui.common.tr("Ask us a question")) }
            }
        }
        item {
            InfoCard {
                Text(DepartmentInfo.name, style = MaterialTheme.typography.titleMedium)
                Text(DepartmentInfo.hospital)
                if (DepartmentInfo.address.isNotBlank()) Muted(DepartmentInfo.address)
                if (DepartmentInfo.hours.isNotBlank()) Muted(DepartmentInfo.hours)
                if (DepartmentInfo.phone.isNotBlank()) Muted(com.nmconnect.data.Mobile.show(DepartmentInfo.phone))
            }
        }
        item {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                // Empty values in config/department.json are hidden, so a patient is never sent to a wrong number.
                if (DepartmentInfo.phone.isNotBlank()) {
                    Button(onClick = { openUrl(context, com.nmconnect.data.Mobile.callLink(DepartmentInfo.phone)) }, modifier = Modifier.fillMaxWidth()) { Text("Call the department") }
                } else Muted(DepartmentInfo.phoneMissing)
                if (DepartmentInfo.email.isNotBlank()) {
                    OutlinedButton(onClick = { openUrl(context, "mailto:${DepartmentInfo.email}") }, modifier = Modifier.fillMaxWidth()) { Text("Email") }
                }
                OutlinedButton(
                    onClick = { openUrl(context, DepartmentInfo.mapsUrl.ifBlank { "https://www.google.com/maps/search/?api=1&query=" + android.net.Uri.encode(DepartmentInfo.mapsQuery) }) },
                    modifier = Modifier.fillMaxWidth(),
                ) { Text("Directions") }
            }
        }
        item { Muted(DepartmentInfo.emergency) }
    }
}

// ---------------- Privacy ----------------

/** More > Settings: privacy. The same note patients agreed to at sign-up. */
@Composable
private fun PrivacyScreen(padding: PaddingValues) {
    Screen(padding) {
        item { InfoCard { com.nmconnect.ui.common.PrivacyNoteBody() } }
        item { Muted("To ask for a correction or deletion, speak to the department staff or use Contact & directions. ${DepartmentInfo.fullName}.") }
    }
}

/**
 * Patients who had an account before the privacy note existed (or before its wording changed) see it once
 * and agree before carrying on. New patients agreed when they created their account.
 */
@Composable
private fun PrivacyGate(vm: AppViewModel) {
    val user by vm.user.collectAsStateWithLifecycle()
    val uid = user?.uid ?: return
    if (com.nmconnect.ui.common.PrivacySettings.hasAccepted(uid)) return
    if (vm.agreedAtSignUp) {
        androidx.compose.runtime.LaunchedEffect(uid) { vm.acceptPrivacyNote() }
        return
    }
    com.nmconnect.ui.common.PrivacyNoteDialog(onDismiss = {}, onAccept = { vm.acceptPrivacyNote() })
}

// ---------------- Confirm visit, family ----------------

/** Visits in the next 2 days the patient hasn't confirmed yet: ask "will you come?" */
@Composable
private fun ConfirmCards(vm: AppViewModel, nav: NavHostController) {
    val appts by vm.appointments.collectAsStateWithLifecycle()
    val busy by vm.busy.collectAsStateWithLifecycle()
    val today = Dates.today()
    val due = appts.filter {
        it.isActive && it.isPlanned && it.patientConfirmedAt == 0L &&
            Dates.toLocalDate(it.dateTime).let { d -> !d.isBefore(today) && !d.isAfter(today.plusDays(2)) }
    }
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        due.forEach { a ->
            InfoCard(highlight = true) {
                Text(com.nmconnect.ui.common.tr("Please confirm your visit"), style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
                Text("${a.type.label}${if (a.patientName.isNotBlank()) " for " + a.patientName else ""} · ${Dates.dateTime(a.dateTime)}")
                Muted("A quick yes helps us get everything ready for you.")
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Button(onClick = { vm.confirmAttendance(a) }, enabled = !busy) { Text(com.nmconnect.ui.common.tr("Yes, I'll come")) }
                    OutlinedButton(onClick = { nav.navigate("change/${a.id}") }) { Text(com.nmconnect.ui.common.tr("Reschedule")) }
                }
            }
        }
    }
}

/** Older accounts made before patient profiles existed are asked to fill in the details once. */
@Composable
private fun CompleteDetailsCard(vm: AppViewModel, nav: NavHostController) {
    val people by vm.people.collectAsStateWithLifecycle()
    val incomplete = people.firstOrNull { it.id.isEmpty() || it.age <= 0 }
    if (incomplete != null) {
        InfoCard(onClick = { nav.navigate("person/${incomplete.id.ifEmpty { "self" }}") }) {
            Text("Please complete ${if (people.size > 1) incomplete.name.substringBefore(" ") + "'s" else "your"} details", fontWeight = FontWeight.SemiBold)
            Muted("Age, service details and where you're staying, so we can plan your visit well.")
        }
    }
}

@Composable
private fun FamilyScreen(vm: AppViewModel, nav: NavHostController, padding: PaddingValues) {
    val people by vm.people.collectAsStateWithLifecycle()
    val user by vm.user.collectAsStateWithLifecycle()
    Screen(padding) {
        // Reception may ask to see this when they add your earlier scans and reports to the app.
        user?.email?.takeIf { it.isNotBlank() }?.let { item { Muted("Signed in as $it") } }
        item { Muted("Family members under this login.") }
        items(people, key = { it.id.ifEmpty { "self" } }) { p ->
            InfoCard(onClick = { nav.navigate("person/${p.id.ifEmpty { "self" }}") }) {
                Text(p.name, style = MaterialTheme.typography.titleMedium)
                Muted(if (p.id.isEmpty()) "Tap to add age, condition and service details" else p.summary)
                if (p.mobile.isNotBlank()) Muted(p.mobile)
            }
        }
        item { Button(onClick = { nav.navigate("person/new") }, modifier = Modifier.fillMaxWidth()) { Text("Add another patient") } }
    }
}

@Composable
private fun PersonScreen(vm: AppViewModel, nav: NavHostController, padding: PaddingValues, id: String) {
    val people by vm.people.collectAsStateWithLifecycle()
    val user by vm.user.collectAsStateWithLifecycle()
    val busy by vm.busy.collectAsStateWithLifecycle()
    val existing = when (id) {
        "new" -> null
        "self" -> people.firstOrNull { it.id.isEmpty() }
        else -> people.firstOrNull { it.id == id }
    }
    val self = people.firstOrNull { it.relation == com.nmconnect.data.Relation.SELF }
    val initial = existing ?: com.nmconnect.data.Person(
        category = self?.category ?: com.nmconnect.data.PersonCategory.SERVICE,
        servingName = self?.servingName.orEmpty(), servingRank = self?.servingRank.orEmpty(),
        relation = com.nmconnect.data.Relation.SPOUSE, mobile = user?.phone.orEmpty(),
        sex = com.nmconnect.data.Names.sexFor(com.nmconnect.data.Relation.SPOUSE, self?.category ?: com.nmconnect.data.PersonCategory.SERVICE)
            ?: com.nmconnect.data.Sex.MALE,
    )
    val form = com.nmconnect.ui.common.rememberPersonForm(initial, id + (existing != null))
    Screen(padding) {
        item { com.nmconnect.ui.common.PersonFields(form) }
        item {
            Button(
                enabled = !busy,
                onClick = { if (form.check()) vm.savePerson(form.build()) { nav.popBackStack() } },
                modifier = Modifier.fillMaxWidth(),
            ) { Text(if (id == "new") "Add patient" else "Save") }
        }
        if (form.showMissing && !form.isValid) item {
            Text(com.nmconnect.ui.common.FILL_RED_BOXES, color = MaterialTheme.colorScheme.error)
        }
    }
}

@Composable
private fun ConsultReplies(vm: AppViewModel, nav: NavHostController) {
    val consults by vm.consults.collectAsStateWithLifecycle()
    val user by vm.user.collectAsStateWithLifecycle()
    val replies = consults.filter { it.isOpen && it.lastMessageBy.isNotBlank() && it.lastMessageBy != user?.uid }
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        replies.forEach { c ->
            InfoCard(highlight = true, onClick = { nav.navigate("consult/${c.id}") }) {
                Text("${c.doctorName} replied", fontWeight = FontWeight.SemiBold)
                Muted(c.lastMessagePreview + " · tap to read")
            }
        }
    }
}

/** A gentle card on Home for each follow-up question the department is waiting on. */
@Composable
private fun FollowUpCards(vm: AppViewModel, nav: NavHostController) {
    val requests by vm.followUpRequests.collectAsStateWithLifecycle()
    val open = requests.filter { it.status == com.nmconnect.data.FollowUpRequestStatus.OPEN }
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        open.forEach { r ->
            InfoCard(highlight = true, onClick = { nav.navigate("followup/${r.id}") }) {
                Text("A quick follow-up from us", fontWeight = FontWeight.SemiBold)
                Text(r.message, maxLines = 3, style = MaterialTheme.typography.bodyMedium)
                Muted((if (r.patientName.isNotBlank()) "For ${r.patientName} · " else "") + "Tap to reply or send a report")
            }
        }
    }
}

@Composable
private fun FollowUpsListScreen(vm: AppViewModel, nav: NavHostController, padding: PaddingValues) {
    val requests by vm.followUpRequests.collectAsStateWithLifecycle()
    Screen(padding) {
        emptyState(requests.isEmpty(), "Nothing here yet. If your doctor would like to hear how you are after a scan, it will appear here.")
        items(requests, key = { it.id }) { r ->
            com.nmconnect.ui.common.FollowUpListItem(r, forStaff = false) { nav.navigate("followup/${r.id}") }
        }
    }
}

/** Patient app only: choose the language for the main screens. */
@Composable
private fun LanguageScreen(padding: PaddingValues) {
    val current = com.nmconnect.ui.common.LangSettings.current
    Screen(padding) {
        item { Muted("The main screens and buttons change to your language. Some details stay in English for now.") }
        item {
            com.nmconnect.ui.common.OptionList(
                com.nmconnect.ui.common.Language.entries, current,
                label = { it.nativeName },
                sub = { if (it == com.nmconnect.ui.common.Language.EN) null else it.englishName },
            ) { com.nmconnect.ui.common.LangSettings.set(it) }
        }
    }
}
