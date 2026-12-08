package com.nmconnect.ui.staff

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
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.ArrowForward
import androidx.compose.material.icons.filled.Groups
import androidx.compose.material.icons.filled.Inbox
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
import com.nmconnect.data.AppointmentStatus
import com.nmconnect.data.ChangeRequest
import com.nmconnect.data.Dates
import com.nmconnect.data.RequestKind
import com.nmconnect.data.RequestStatus
import com.nmconnect.data.ServiceCategory
import com.nmconnect.data.ServiceType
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
import com.nmconnect.ui.common.openUrl
import java.time.LocalDate
import java.time.LocalTime

private val tabs = listOf(
    Tab("today", "Day list", Icons.Filled.Today),
    Tab("requests", "Requests", Icons.Filled.Inbox),
    Tab("patients", "Patients", Icons.Filled.Groups),
    Tab("manage", "Manage", Icons.Filled.Settings),
)

private val titles = mapOf(
    "today" to "Day list", "requests" to "Requests", "patients" to "Patients & documents", "manage" to "Doctors & holidays",
    "report" to "Publish report", "schedule" to "Schedule for patient", "notifications" to "Notifications",
)

@Composable
fun StaffApp(vm: AppViewModel) {
    val nav = rememberNavController()
    val notifications by vm.notifications.collectAsStateWithLifecycle()
    AppFrame(vm, nav, tabs, titles, notifications.count { !it.read }, onNotifications = { nav.navigate("notifications") }) { padding ->
        NavHost(nav, startDestination = "today") {
            composable("today") { DayListScreen(vm, nav, padding) }
            composable("requests") { RequestsScreen(vm, padding) }
            composable("patients") { PatientsScreen(vm, nav, padding) }
            composable("manage") { ManageScreen(vm, padding) }
            composable("report/{id}") { e -> PublishReportScreen(vm, nav, padding, e.arguments?.getString("id").orEmpty()) }
            composable("schedule/{uid}") { e -> ScheduleScreen(vm, nav, padding, e.arguments?.getString("uid").orEmpty()) }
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

// ---------------- Day list / queue ----------------

@Composable
private fun DayListScreen(vm: AppViewModel, nav: NavHostController, padding: PaddingValues) {
    val appts by vm.appointments.collectAsStateWithLifecycle()
    var day by rememberSaveable { mutableStateOf(Dates.today().toEpochDay()) }
    val date = LocalDate.ofEpochDay(day)
    val list = appts.filter { Dates.toLocalDate(it.dateTime) == date && it.status != AppointmentStatus.CANCELLED }
    val toReport = appts.filter { it.status == AppointmentStatus.COMPLETED }
    val nextToken = (appts.filter { Dates.toLocalDate(it.dateTime) == date }.maxOfOrNull { it.queueNumber } ?: 0) + 1

    Screen(padding) {
        item {
            Row(verticalAlignment = Alignment.CenterVertically) {
                IconButton(onClick = { day -= 1 }) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Previous day") }
                Text(Dates.date(Dates.millis(date)), style = MaterialTheme.typography.titleMedium, modifier = Modifier.weight(1f))
                IconButton(onClick = { day += 1 }) { Icon(Icons.AutoMirrored.Filled.ArrowForward, "Next day") }
            }
        }
        item {
            val waiting = list.count { it.status == AppointmentStatus.CHECKED_IN }
            val done = list.count { it.status == AppointmentStatus.COMPLETED || it.status == AppointmentStatus.REPORT_READY }
            Muted("${list.size} booked · $waiting waiting · $done done")
        }
        emptyState(list.isEmpty(), "No appointments on this day.")
        items(list, key = { it.id }) { a ->
            InfoCard(highlight = a.status == AppointmentStatus.CHECKED_IN) {
                Text("${Dates.time(a.dateTime)} · ${a.patientName}", fontWeight = FontWeight.SemiBold)
                Text(a.type.label)
                if (a.notes.isNotBlank()) Muted(a.notes)
                Row(verticalAlignment = Alignment.CenterVertically) {
                    StatusChip(a.status)
                    if (a.queueNumber > 0) Text("  Token ${a.queueNumber}")
                }
                StatusActions(vm, nav, a, nextToken)
            }
        }
        if (toReport.isNotEmpty()) {
            item { SectionTitle("Awaiting report (${toReport.size})") }
            items(toReport, key = { "r" + it.id }) { a ->
                InfoCard {
                    Text("${a.patientName} · ${a.type.label}")
                    Muted(Dates.date(a.dateTime))
                    Button(onClick = { nav.navigate("report/${a.id}") }) { Text("Publish report") }
                }
            }
        }
    }
}

@Composable
private fun StatusActions(vm: AppViewModel, nav: NavHostController, a: Appointment, nextToken: Int) {
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        when (a.status) {
            AppointmentStatus.REQUESTED -> {
                Button(onClick = { vm.setStatus(a, AppointmentStatus.CONFIRMED) }) { Text("Confirm") }
                OutlinedButton(onClick = { vm.setStatus(a, AppointmentStatus.CANCELLED) }) { Text("Decline") }
            }
            AppointmentStatus.CONFIRMED -> {
                Button(onClick = { vm.setStatus(a, AppointmentStatus.CHECKED_IN, nextToken) }) { Text("Check in") }
                OutlinedButton(onClick = { vm.setStatus(a, AppointmentStatus.NO_SHOW) }) { Text("No-show") }
            }
            AppointmentStatus.CHECKED_IN -> Button(onClick = { vm.setStatus(a, AppointmentStatus.COMPLETED) }) { Text("Mark done") }
            AppointmentStatus.COMPLETED -> Button(onClick = { nav.navigate("report/${a.id}") }) { Text("Publish report") }
            else -> {}
        }
    }
}

// ---------------- Requests ----------------

@Composable
private fun RequestsScreen(vm: AppViewModel, padding: PaddingValues) {
    val appts by vm.appointments.collectAsStateWithLifecycle()
    val requests by vm.requests.collectAsStateWithLifecycle()
    val newBookings = appts.filter { it.status == AppointmentStatus.REQUESTED }
    val (pending, resolved) = requests.partition { it.status == RequestStatus.PENDING }
    Screen(padding) {
        item { SectionTitle("New appointment requests (${newBookings.size})") }
        emptyState(newBookings.isEmpty(), "None.")
        items(newBookings, key = { it.id }) { a ->
            InfoCard {
                Text("${a.patientName} · ${a.type.label}", fontWeight = FontWeight.SemiBold)
                Text("Preferred: ${Dates.dateTime(a.dateTime)}")
                if (a.notes.isNotBlank()) Muted(a.notes)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Button(onClick = { vm.setStatus(a, AppointmentStatus.CONFIRMED) }) { Text("Confirm") }
                    OutlinedButton(onClick = { vm.setStatus(a, AppointmentStatus.CANCELLED) }) { Text("Decline") }
                }
            }
        }
        item { SectionTitle("Reschedule / cancel requests (${pending.size})") }
        emptyState(pending.isEmpty(), "None.")
        items(pending, key = { it.id }) { r -> ChangeRequestCard(vm, r) }
        if (resolved.isNotEmpty()) {
            item { SectionTitle("Resolved") }
            items(resolved.take(30), key = { it.id }) { r ->
                InfoCard {
                    Text("${r.patientName}: ${r.kind.label} ${r.appointmentLabel}")
                    Muted(r.status.label + if (r.staffNote.isNotBlank()) " · ${r.staffNote}" else "")
                }
            }
        }
    }
}

@Composable
private fun ChangeRequestCard(vm: AppViewModel, r: ChangeRequest) {
    var note by rememberSaveable(r.id) { mutableStateOf("") }
    InfoCard(highlight = true) {
        Text("${r.patientName}: ${r.kind.label}", fontWeight = FontWeight.SemiBold)
        Text(r.appointmentLabel)
        if (r.kind == RequestKind.RESCHEDULE && r.preferredDate > 0) Text("Preferred new date: ${Dates.date(r.preferredDate)}")
        if (r.reason.isNotBlank()) Muted("Reason: ${r.reason}")
        Muted("Sent ${Dates.dateTime(r.createdAt)}")
        OutlinedTextField(note, { note = it }, label = { Text("Note to patient (optional)") }, modifier = Modifier.fillMaxWidth())
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Button(onClick = { vm.resolve(r, true, note.trim()) }) { Text("Approve") }
            OutlinedButton(onClick = { vm.resolve(r, false, note.trim()) }) { Text("Decline") }
        }
    }
}

// ---------------- Patients & documents ----------------

@Composable
private fun PatientsScreen(vm: AppViewModel, nav: NavHostController, padding: PaddingValues) {
    val patients by vm.patients.collectAsStateWithLifecycle()
    val docs by vm.documents.collectAsStateWithLifecycle()
    val context = LocalContext.current
    var query by rememberSaveable { mutableStateOf("") }
    val unreviewed = docs.filter { !it.reviewed }
    val shown = patients.filter {
        query.isBlank() || it.name.contains(query, true) || it.hospitalId.contains(query, true) || it.phone.contains(query)
    }
    Screen(padding) {
        item { SectionTitle("Documents from patients (${unreviewed.size} new)") }
        emptyState(docs.isEmpty(), "No documents received.")
        items(docs.take(30), key = { it.id }) { d ->
            InfoCard(highlight = !d.reviewed) {
                Text("${d.patientName} · ${d.kind.label}", fontWeight = FontWeight.SemiBold)
                Text(d.fileName)
                if (d.note.isNotBlank()) Muted(d.note)
                Muted(Dates.dateTime(d.uploadedAt))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (d.fileUrl.isNotBlank()) OutlinedButton(onClick = { openUrl(context, d.fileUrl) }) { Text("Open") }
                    if (!d.reviewed) Button(onClick = { vm.reviewed(d) }) { Text("Mark reviewed") }
                }
            }
        }
        item { SectionTitle("Patients") }
        item {
            OutlinedTextField(query, { query = it }, label = { Text("Search name, hospital ID or phone") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
        }
        items(shown, key = { it.uid }) { p ->
            InfoCard {
                Text(p.name, fontWeight = FontWeight.SemiBold)
                Muted(listOf(p.hospitalId, p.phone).filter { it.isNotBlank() }.joinToString(" · "))
                TextButton(onClick = { nav.navigate("schedule/${p.uid}") }) { Text("Schedule scan / therapy") }
            }
        }
    }
}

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
        item { ChoiceChips(Dates.slots, slot, { Dates.slotLabel(it) }) { slot = it } }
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
                if (vm.repo.isDemo) Muted("Demo mode: the PDF is not stored.")
            }
        }
        item {
            Button(
                enabled = !busy,
                onClick = { vm.publishReport(a, summary.trim(), file) { nav.popBackStack() } },
                modifier = Modifier.fillMaxWidth(),
            ) { Text("Publish and notify patient") }
        }
    }
}

// ---------------- Manage doctors & holidays ----------------

@Composable
private fun ManageScreen(vm: AppViewModel, padding: PaddingValues) {
    val doctors by vm.doctors.collectAsStateWithLifecycle()
    val holidays by vm.holidays.collectAsStateWithLifecycle()
    var holidayDate by remember { mutableStateOf<LocalDate?>(null) }
    var holidayName by rememberSaveable { mutableStateOf("") }
    val dayNames = listOf("Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun")

    Screen(padding) {
        item { SectionTitle("Doctor availability") }
        items(doctors, key = { it.id }) { d ->
            var note by rememberSaveable(d.id) { mutableStateOf(d.note) }
            InfoCard {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text(d.name, fontWeight = FontWeight.SemiBold)
                        Muted("${d.opdDays.sorted().joinToString { dayNames[it - 1] }} · ${d.hours}")
                    }
                    Switch(checked = d.availableToday, onCheckedChange = { vm.saveDoctor(d.copy(availableToday = it, note = note)) })
                }
                Muted(if (d.availableToday) "Available" else "Not available")
                OutlinedTextField(note, { note = it }, label = { Text("Note shown to patients (e.g. on leave till Monday)") }, modifier = Modifier.fillMaxWidth())
                TextButton(onClick = { vm.saveDoctor(d.copy(note = note.trim())) }) { Text("Save note") }
            }
        }
        item { AddDoctorCard(vm) }
        item { SectionTitle("Holidays") }
        items(holidays, key = { it.id }) { h ->
            InfoCard {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) { Text(h.name); Muted(Dates.date(h.date)) }
                    TextButton(onClick = { vm.removeHoliday(h.id) }) { Text("Remove") }
                }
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
    }
}

@Composable
private fun AddDoctorCard(vm: AppViewModel) {
    var name by rememberSaveable { mutableStateOf("") }
    var designation by rememberSaveable { mutableStateOf("") }
    var hours by rememberSaveable { mutableStateOf("9:00 AM – 1:00 PM") }
    var days by rememberSaveable { mutableStateOf(listOf<Int>()) }
    val dayNames = listOf("Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun")
    InfoCard {
        Text("Add a doctor", fontWeight = FontWeight.SemiBold)
        OutlinedTextField(name, { name = it }, label = { Text("Name (e.g. Dr. A. Kumar)") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
        OutlinedTextField(designation, { designation = it }, label = { Text("Designation") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
        OutlinedTextField(hours, { hours = it }, label = { Text("OPD hours") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
        Muted("OPD days")
        Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            dayNames.forEachIndexed { i, label ->
                val day = i + 1
                FilterChip(
                    selected = day in days,
                    onClick = { days = if (day in days) days - day else days + day },
                    label = { Text(label) },
                )
            }
        }
        Button(
            enabled = name.isNotBlank() && days.isNotEmpty(),
            onClick = {
                vm.saveDoctor(com.nmconnect.data.Doctor("", name.trim(), designation.trim(), days.sorted(), hours.trim(), true, ""))
                name = ""; designation = ""; days = emptyList()
            },
        ) { Text("Add doctor") }
    }
}
