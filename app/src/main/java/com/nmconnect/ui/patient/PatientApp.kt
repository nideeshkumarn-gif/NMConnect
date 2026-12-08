package com.nmconnect.ui.patient

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.clickable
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
    Tab("appointments", "Appointments", Icons.Filled.CalendarMonth),
    Tab("reports", "Reports", Icons.AutoMirrored.Filled.Article),
    Tab("more", "More", Icons.Filled.Menu),
)

private val titles = mapOf(
    "home" to "NMConnect", "appointments" to "My appointments", "reports" to "My reports", "more" to "More",
    "book" to "Book appointment", "change" to "Change appointment", "therapy" to "My therapy",
    "documents" to "Send documents", "doctors" to "Doctors & holidays", "prep" to "Scan preparation",
    "safety" to "Radiation safety", "contact" to "Contact & directions", "notifications" to "Notifications",
)

@Composable
fun PatientApp(vm: AppViewModel) {
    val nav = rememberNavController()
    val notifications by vm.notifications.collectAsStateWithLifecycle()
    AppFrame(vm, nav, tabs, titles, notifications.count { !it.read }, onNotifications = { nav.navigate("notifications") }) { padding ->
        NavHost(nav, startDestination = "home") {
            composable("home") { HomeScreen(vm, nav, padding) }
            composable("appointments") { AppointmentsScreen(vm, nav, padding) }
            composable("reports") { ReportsScreen(vm, padding) }
            composable("more") { MoreScreen(nav, padding) }
            composable("book") { BookScreen(vm, nav, padding) }
            composable("change/{id}") { e -> ChangeScreen(vm, nav, padding, e.arguments?.getString("id").orEmpty()) }
            composable("therapy") { TherapyScreen(vm, nav, padding) }
            composable("documents") { DocumentsScreen(vm, padding) }
            composable("doctors") { DoctorsScreen(vm, padding) }
            composable("prep/{type}") { e -> PrepScreen(padding, e.arguments?.getString("type")) }
            composable("safety") { SafetyScreen(padding) }
            composable("contact") { ContactScreen(padding) }
            composable("notifications") { NotificationsScreen(vm, padding) }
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

@Composable
private fun HomeScreen(vm: AppViewModel, nav: NavHostController, padding: PaddingValues) {
    val user by vm.user.collectAsStateWithLifecycle()
    val appts by vm.appointments.collectAsStateWithLifecycle()
    val reports by vm.reports.collectAsStateWithLifecycle()
    val holidays by vm.holidays.collectAsStateWithLifecycle()
    val now = System.currentTimeMillis()
    val upcoming = appts.filter { it.isActive && it.dateTime >= Dates.startOfDay(now) }
    val next = upcoming.firstOrNull()
    val nextHoliday = holidays.firstOrNull { it.date >= Dates.startOfDay(now) }

    Screen(padding) {
        item {
            Column {
                Text("Hello, ${user?.name?.substringBefore(" ") ?: ""}", style = MaterialTheme.typography.headlineSmall)
                user?.hospitalId?.takeIf { it.isNotBlank() }?.let { Muted("Hospital ID: $it") }
            }
        }
        item {
            if (next != null) {
                InfoCard(highlight = true) {
                    Muted(if (next.type.category == ServiceCategory.THERAPY) "Next therapy" else "Next appointment")
                    Text(next.type.label, style = MaterialTheme.typography.titleLarge)
                    Text(Dates.dateTime(next.dateTime))
                    if (next.doctorName.isNotBlank()) Muted(next.doctorName)
                    StatusChip(next.status)
                    if (next.status == AppointmentStatus.CHECKED_IN && next.queueNumber > 0) {
                        Text("Your token: ${next.queueNumber}", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                    }
                    Row {
                        TextButton(onClick = { nav.navigate("prep/${next.type.name}") }) { Text("How to prepare") }
                        TextButton(onClick = { nav.navigate("change/${next.id}") }) { Text("Reschedule / cancel") }
                    }
                }
            } else {
                InfoCard {
                    Text("No upcoming appointments")
                    TextButton(onClick = { nav.navigate("book") }) { Text("Book an appointment") }
                }
            }
        }
        val fresh = reports.filter { now - it.readyAt < 14L * 86_400_000L }
        if (fresh.isNotEmpty()) item {
            InfoCard(onClick = { nav.navigate("reports") }) {
                Text("Report ready", fontWeight = FontWeight.SemiBold, color = MaterialTheme.colorScheme.primary)
                Text(fresh.joinToString { it.title })
                Muted("Tap to view or download")
            }
        }
        item { SectionTitle("Quick actions") }
        item {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Button(onClick = { nav.navigate("book") }, modifier = Modifier.weight(1f)) { Text("Book") }
                    OutlinedButton(onClick = { nav.navigate("documents") }, modifier = Modifier.weight(1f)) { Text("Send document") }
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedButton(onClick = { nav.navigate("doctors") }, modifier = Modifier.weight(1f)) { Text("Doctors") }
                    OutlinedButton(onClick = { nav.navigate("contact") }, modifier = Modifier.weight(1f)) { Text("Contact") }
                }
            }
        }
        if (nextHoliday != null) item {
            InfoCard {
                Muted("Next department holiday")
                Text("${nextHoliday.name} · ${Dates.date(nextHoliday.date)}")
            }
        }
    }
}

// ---------------- Appointments ----------------

@Composable
private fun AppointmentCard(a: Appointment, nav: NavHostController, pendingRequest: Boolean) {
    InfoCard {
        Text(a.type.label, style = MaterialTheme.typography.titleMedium)
        Text(Dates.dateTime(a.dateTime))
        if (a.doctorName.isNotBlank()) Muted(a.doctorName)
        if (a.notes.isNotBlank()) Muted(a.notes)
        StatusChip(a.status)
        if (a.isActive) Row {
            TextButton(onClick = { nav.navigate("prep/${a.type.name}") }) { Text("Preparation") }
            if (pendingRequest) TextButton(onClick = {}, enabled = false) { Text("Change requested") }
            else TextButton(onClick = { nav.navigate("change/${a.id}") }) { Text("Reschedule / cancel") }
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
        item { Button(onClick = { nav.navigate("book") }, modifier = Modifier.fillMaxWidth()) { Text("Book a new appointment") } }
        item { SectionTitle("Upcoming") }
        emptyState(active.isEmpty(), "No upcoming appointments.")
        items(active, key = { it.id }) { AppointmentCard(it, nav, it.id in pendingIds) }
        if (requests.isNotEmpty()) {
            item { SectionTitle("My requests") }
            items(requests, key = { it.id }) { r ->
                InfoCard {
                    Text("${r.kind.label}: ${r.appointmentLabel}", fontWeight = FontWeight.SemiBold)
                    if (r.preferredDate > 0) Muted("Preferred date: ${Dates.date(r.preferredDate)}")
                    if (r.reason.isNotBlank()) Muted("Reason: ${r.reason}")
                    Text(r.status.label, color = MaterialTheme.colorScheme.primary)
                    if (r.staffNote.isNotBlank()) Muted("Department: ${r.staffNote}")
                }
            }
        }
        if (past.isNotEmpty()) {
            item { SectionTitle("Past") }
            items(past.reversed(), key = { it.id }) { AppointmentCard(it, nav, false) }
        }
    }
}

@Composable
private fun BookScreen(vm: AppViewModel, nav: NavHostController, padding: PaddingValues) {
    var category by rememberSaveable { mutableStateOf(ServiceCategory.PET) }
    var type by rememberSaveable { mutableStateOf<ServiceType?>(null) }
    var date by remember { mutableStateOf<LocalDate?>(null) }
    var slot by remember { mutableStateOf<LocalTime?>(null) }
    var notes by rememberSaveable { mutableStateOf("") }
    val doctors by vm.doctors.collectAsStateWithLifecycle()
    val busy by vm.busy.collectAsStateWithLifecycle()
    val bookable = listOf(ServiceCategory.PET, ServiceCategory.GAMMA, ServiceCategory.OPD)

    Screen(padding) {
        item { Muted("Choose a service and preferred date. The department will confirm the exact time. Therapy is scheduled by the department after your consultation.") }
        item { SectionTitle("Service") }
        item { ChoiceChips(bookable, category, { it.label }) { category = it; type = null } }
        item { ChoiceChips(ServiceType.entries.filter { it.category == category }, type, { it.label }) { type = it } }
        item { SectionTitle("Preferred date and time") }
        item { DateField("Pick a date", date, { date = it }) }
        item { ChoiceChips(Dates.slots, slot, { Dates.slotLabel(it) }) { slot = it } }
        val d = date
        if (d != null) item {
            val available = doctors.filter { d.dayOfWeek.value in it.opdDays }
            Muted(
                if (available.isEmpty()) "No OPD doctors listed for ${d.dayOfWeek.name.lowercase().replaceFirstChar { it.uppercase() }}."
                else "Doctors in OPD that day: " + available.joinToString { it.name }
            )
        }
        item {
            OutlinedTextField(notes, { notes = it }, label = { Text("Notes for the department (optional)") },
                modifier = Modifier.fillMaxWidth(), minLines = 2)
        }
        item {
            val t = type
            val s = slot
            Button(
                enabled = !busy && t != null && d != null && s != null,
                onClick = { if (t != null && d != null && s != null) vm.requestAppointment(t, Dates.millis(d, s), notes.trim()) { nav.popBackStack() } },
                modifier = Modifier.fillMaxWidth(),
            ) { Text("Send request") }
        }
        type?.let { t ->
            item { SectionTitle("How to prepare for ${t.label}") }
            item { Bullets(PrepGuide.forType(t)) }
        }
    }
}

@Composable
private fun ChangeScreen(vm: AppViewModel, nav: NavHostController, padding: PaddingValues, id: String) {
    val appts by vm.appointments.collectAsStateWithLifecycle()
    val a = appts.firstOrNull { it.id == id }
    var kind by rememberSaveable { mutableStateOf(RequestKind.RESCHEDULE) }
    var date by remember { mutableStateOf<LocalDate?>(null) }
    var reason by rememberSaveable { mutableStateOf("") }
    val busy by vm.busy.collectAsStateWithLifecycle()

    Screen(padding) {
        if (a == null) { item { Text("Appointment not found.") }; return@Screen }
        item {
            InfoCard {
                Text(a.type.label, style = MaterialTheme.typography.titleMedium)
                Text(Dates.dateTime(a.dateTime))
            }
        }
        item { SectionTitle("What would you like to do?") }
        item { ChoiceChips(RequestKind.entries, kind, { it.label }) { kind = it } }
        if (kind == RequestKind.RESCHEDULE) item { DateField("Preferred new date", date, { date = it }) }
        if (kind == RequestKind.UNABLE_TO_COME) item { Muted("Let us know so your slot (and any radiopharmaceutical ordered for you) can be given to another patient.") }
        item {
            OutlinedTextField(reason, { reason = it }, label = { Text("Reason") }, modifier = Modifier.fillMaxWidth(), minLines = 2)
        }
        item {
            Button(
                enabled = !busy && (kind != RequestKind.RESCHEDULE || date != null),
                onClick = { vm.submitChange(a, kind, date?.let { Dates.millis(it) } ?: 0L, reason.trim()) { nav.popBackStack() } },
                modifier = Modifier.fillMaxWidth(),
            ) { Text("Send ${kind.label.lowercase()} request") }
        }
        item { Muted("The department will review your request and notify you in the app.") }
    }
}

// ---------------- Reports ----------------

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
                InfoCard { Text(a.type.label); Muted("Scanned on ${Dates.date(a.dateTime)}. You will be notified when the report is ready.") }
            }
        }
        item { SectionTitle("Ready") }
        emptyState(reports.isEmpty(), "No reports yet.")
        items(reports, key = { it.id }) { r ->
            InfoCard {
                Text(r.title, style = MaterialTheme.typography.titleMedium)
                Muted("Ready on ${Dates.date(r.readyAt)}")
                if (r.summary.isNotBlank()) Text(r.summary, style = MaterialTheme.typography.bodyMedium)
                if (r.fileUrl.isNotBlank()) Button(onClick = { openUrl(context, r.fileUrl) }) { Text("Download PDF") }
                else Muted("Collect the signed copy from the department, or wait for the PDF to be uploaded.")
            }
        }
        item { Muted("Please discuss your report with your referring doctor or at the Nuclear Medicine OPD.") }
    }
}

// ---------------- More ----------------

@Composable
private fun MoreScreen(nav: NavHostController, padding: PaddingValues) {
    val entries = listOf(
        "therapy" to ("My therapy" to "Schedule, preparation and documents"),
        "documents" to ("Send documents" to "Therapy documents, follow-up reports, old scans"),
        "doctors" to ("Doctors & holidays" to "OPD days, availability, department holidays"),
        "prep/ALL" to ("Scan preparation" to "Fasting, hydration and medicines before your scan"),
        "safety" to ("Radiation safety" to "Precautions after a scan or therapy"),
        "contact" to ("Contact & directions" to "Phone, email, timings, map"),
        "notifications" to ("Notifications" to "Messages from the department"),
    )
    Screen(padding) {
        items(entries) { (route, text) ->
            ListItem(
                headlineContent = { Text(text.first) },
                supportingContent = { Text(text.second) },
                modifier = Modifier.clickable { nav.navigate(route) },
            )
            HorizontalDivider()
        }
    }
}

@Composable
private fun TherapyScreen(vm: AppViewModel, nav: NavHostController, padding: PaddingValues) {
    val appts by vm.appointments.collectAsStateWithLifecycle()
    val therapy = appts.filter { it.type.category == ServiceCategory.THERAPY }
    val (active, past) = therapy.partition { it.isActive }
    Screen(padding) {
        item { SectionTitle("Scheduled") }
        emptyState(active.isEmpty(), "No therapy scheduled. Your doctor will schedule therapy after your consultation.")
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
                Muted("Send consent forms, blood test results, previous treatment summaries and anything your doctor asked for.")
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
    val picker = rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { uri ->
        if (uri != null) vm.upload(kind, uri, displayName(context, uri), note.trim()) { note = "" }
    }
    Screen(padding) {
        item { Muted("Send PDFs or photos of documents to the department. Only department staff can see them.") }
        item { ChoiceChips(DocKind.entries, kind, { it.label }) { kind = it } }
        item { OutlinedTextField(note, { note = it }, label = { Text("Note (optional)") }, modifier = Modifier.fillMaxWidth()) }
        item {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Button(enabled = !busy, onClick = { picker.launch("application/pdf") }) { Text("Choose PDF") }
                OutlinedButton(enabled = !busy, onClick = { picker.launch("image/*") }) { Text("Choose photo") }
            }
        }
        item { SectionTitle("Sent") }
        emptyState(docs.isEmpty(), "Nothing sent yet.")
        items(docs, key = { it.id }) { d ->
            InfoCard {
                Text(d.fileName, fontWeight = FontWeight.SemiBold)
                Muted("${d.kind.label} · ${Dates.dateTime(d.uploadedAt)}")
                if (d.note.isNotBlank()) Muted(d.note)
                Text(if (d.reviewed) "Reviewed by department" else "Awaiting review", color = MaterialTheme.colorScheme.primary)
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
            }
        }
        item { SectionTitle("Department holidays") }
        val upcoming = holidays.filter { it.date >= Dates.startOfDay(System.currentTimeMillis()) }
        emptyState(upcoming.isEmpty(), "No upcoming holidays listed.")
        items(upcoming, key = { it.id }) { h -> InfoCard { Text(h.name); Muted(Dates.date(h.date)) } }
        item { Muted(DepartmentInfo.hours) }
    }
}

@Composable
private fun PrepScreen(padding: PaddingValues, typeArg: String?) {
    var type by rememberSaveable { mutableStateOf(ServiceType.entries.firstOrNull { it.name == typeArg } ?: ServiceType.PET_CT_FDG) }
    Screen(padding) {
        item { ChoiceChips(ServiceType.entries, type, { it.label }) { type = it } }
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
private fun ContactScreen(padding: PaddingValues) {
    val context = LocalContext.current
    Screen(padding) {
        item {
            InfoCard {
                Text(DepartmentInfo.name, style = MaterialTheme.typography.titleMedium)
                Text(DepartmentInfo.hospital)
                Muted(DepartmentInfo.address)
                Muted(DepartmentInfo.hours)
            }
        }
        item {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Button(onClick = { openUrl(context, "tel:${DepartmentInfo.phone}") }, modifier = Modifier.fillMaxWidth()) { Text("Call the department") }
                OutlinedButton(onClick = { openUrl(context, "mailto:${DepartmentInfo.email}") }, modifier = Modifier.fillMaxWidth()) { Text("Email") }
                OutlinedButton(
                    onClick = { openUrl(context, "https://www.google.com/maps/search/?api=1&query=" + android.net.Uri.encode(DepartmentInfo.mapsQuery)) },
                    modifier = Modifier.fillMaxWidth(),
                ) { Text("Directions") }
            }
        }
        item { Muted(DepartmentInfo.emergency) }
    }
}
