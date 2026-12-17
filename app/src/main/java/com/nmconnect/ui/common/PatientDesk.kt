package com.nmconnect.ui.common

import android.app.Application
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.filled.QuestionAnswer
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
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
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import androidx.navigation.NavHostController
import com.nmconnect.NMConnectApp
import com.nmconnect.data.DESK_TEXT_MAX
import com.nmconnect.data.DESK_TITLE_MAX
import com.nmconnect.data.Dates
import com.nmconnect.data.Desk
import com.nmconnect.data.DeskStore
import com.nmconnect.data.Enquiry
import com.nmconnect.data.EnquiryMessage
import com.nmconnect.data.EnquiryStatus
import com.nmconnect.data.PatientNotice
import com.nmconnect.data.Person
import com.nmconnect.data.Role
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch

/*
 * Notices to patients and patients' general questions (round 21), for both apps.
 * Patient app: notices at the top of Home, "Ask us a question", and each question's replies.
 * Staff app: "Patient questions & notices" (answer any question, post or end a notice). Data: data/PatientDesk.kt.
 */

@OptIn(ExperimentalCoroutinesApi::class)
class DeskViewModel(app: Application) : AndroidViewModel(app) {
    private val store = DeskStore.instance
    val user = NMConnectApp.repository.currentUser

    private fun <T> signedIn(source: (com.nmconnect.data.UserProfile) -> Flow<List<T>>): StateFlow<List<T>> =
        user.flatMapLatest { u -> if (u != null) source(u) else flowOf(emptyList()) }
            .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), emptyList())

    val notices = signedIn { store.notices() }
    /** Staff: every question. Patients: their own. */
    val enquiries = signedIn { u -> if (u.role == Role.STAFF) store.allEnquiries() else store.myEnquiries(u.uid) }
    fun messages(id: String) = store.messages(id)

    private val _busy = MutableStateFlow(false)
    val busy = _busy.asStateFlow()
    private val _error = MutableStateFlow<String?>(null)
    val error = _error.asStateFlow()

    private fun act(onDone: () -> Unit = {}, block: suspend () -> Result<*>) {
        viewModelScope.launch {
            _busy.value = true
            _error.value = null
            val r = block()
            _busy.value = false
            r.onSuccess { onDone() }.onFailure {
                _error.value = if ("PERMISSION_DENIED" in it.message.orEmpty())
                    "This needs the updated database rules. Please ask the administrator to publish firestore.rules."
                else it.message ?: "Something went wrong"
            }
        }
    }

    private fun me() = user.value
    fun postNotice(title: String, text: String, onDone: () -> Unit) = me()?.let { u -> act(onDone) { store.postNotice(u, title, text) } }
    fun endNotice(n: PatientNotice, update: String, onDone: () -> Unit) = me()?.let { u -> act(onDone) { store.endNotice(u, n, update) } }
    fun deleteNotice(n: PatientNotice) = act { store.deleteNotice(n) }
    fun ask(person: Person?, topic: String, text: String, onDone: (String) -> Unit) = me()?.let { u ->
        act { store.ask(u, person, topic, text).onSuccess(onDone) }
    }
    fun write(e: Enquiry, text: String, onDone: () -> Unit) = me()?.let { u ->
        act(onDone) { if (u.role == Role.STAFF) store.staffReply(u, e, text) else store.patientWrite(u, e, text) }
    }
    fun close(e: Enquiry) = me()?.let { u ->
        act { store.close(if (u.role == Role.STAFF) Desk.staffName(u) else e.patientName.ifBlank { u.name }, e) }
    }
    fun reopen(e: Enquiry) = act { store.reopen(e) }
}

@Composable
private fun DeskError(desk: DeskViewModel) {
    val error by desk.error.collectAsStateWithLifecycle()
    error?.let { Text(it, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodyMedium) }
}

// ---------------- Patient app ----------------

/** Notices from the department at the top of the patient's Home, until staff end them. */
@Composable
fun PatientNoticeCards(desk: DeskViewModel) {
    val notices by desk.notices.collectAsStateWithLifecycle()
    val live = Desk.live(notices)
    if (live.isEmpty()) return
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        live.forEach { n ->
            InfoCard(highlight = true) {
                Text(n.title, fontWeight = FontWeight.SemiBold)
                if (n.text.isNotBlank()) Text(n.text, style = MaterialTheme.typography.bodyMedium)
                Muted("${tr("From the department")} · ${Dates.date(n.createdAt)}")
            }
        }
    }
}

/** "The department answered your question" cards on the patient's Home. */
@Composable
fun EnquiryReplyCards(desk: DeskViewModel, nav: NavHostController) {
    val enquiries by desk.enquiries.collectAsStateWithLifecycle()
    val answered = enquiries.filter { it.status == EnquiryStatus.ANSWERED }
    if (answered.isEmpty()) return
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        answered.forEach { e ->
            InfoCard(highlight = true, onClick = { nav.navigate("enquiry/${e.id}") }) {
                Text("${e.lastByName.ifBlank { tr("The department") }} ${tr("answered your question")}", fontWeight = FontWeight.SemiBold)
                Muted("${e.lastPreview} · ${tr("tap to read")}")
            }
        }
    }
}

/** The patient's questions, and a form to ask a new one. */
@Composable
fun AskUsScreen(desk: DeskViewModel, nav: NavHostController, padding: PaddingValues, people: List<Person>) {
    val enquiries by desk.enquiries.collectAsStateWithLifecycle()
    val busy by desk.busy.collectAsStateWithLifecycle()
    var personId by rememberSaveable { mutableStateOf<String?>(null) }
    var topic by rememberSaveable { mutableStateOf<String?>(null) }
    var text by rememberSaveable { mutableStateOf("") }
    val person = people.firstOrNull { it.id == personId } ?: people.firstOrNull()
    val (closed, active) = enquiries.partition { it.status == EnquiryStatus.CLOSED }

    LazyColumn(Modifier.padding(padding), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        item {
            InfoCard(highlight = true) {
                Text(tr("Ask us a question"), fontWeight = FontWeight.SemiBold)
                Muted("For general questions: scan availability, preparing for a visit, reports or anything else. Anyone in our team can answer. For a doctor's advice on your health, please use Teleconsult. For an emergency, go to the nearest hospital.")
            }
        }
        if (people.size > 1) {
            item { SectionTitle("Who is this about?") }
            item { ChoiceChips(people, person, { it.name }) { personId = it.id } }
        }
        item { SectionTitle("Topic (optional)") }
        item { ChoiceChips(Desk.TOPICS, topic, { tr(it) }) { topic = if (topic == it) null else it } }
        item {
            OutlinedTextField(
                value = text, onValueChange = { text = it.take(DESK_TEXT_MAX) }, label = { Text(tr("Your question")) },
                minLines = 3, modifier = Modifier.fillMaxWidth(),
            )
        }
        item { DeskError(desk) }
        item {
            Button(
                onClick = { desk.ask(person, topic.orEmpty(), text) { id -> text = ""; topic = null; nav.navigate("enquiry/$id") } },
                enabled = !busy && text.isNotBlank(), modifier = Modifier.fillMaxWidth(),
            ) { Text(tr(if (busy) "Sending…" else "Send question")) }
        }
        item { SectionTitle("Your questions") }
        emptyState(active.isEmpty(), tr("You haven't asked anything yet."))
        items(active, key = { it.id }) { e ->
            InfoCard(highlight = e.status == EnquiryStatus.ANSWERED, onClick = { nav.navigate("enquiry/${e.id}") }) {
                Text(e.topic.ifBlank { tr("Question") }, fontWeight = FontWeight.SemiBold)
                Muted("${tr(e.status.forPatient)} · ${Dates.date(e.lastMessageAt)}")
                Text(e.lastPreview.ifBlank { e.text }, style = MaterialTheme.typography.bodyMedium)
            }
        }
        if (closed.isNotEmpty()) {
            item { SectionTitle("Earlier") }
            items(closed, key = { it.id }) { e ->
                InfoCard(onClick = { nav.navigate("enquiry/${e.id}") }) {
                    Text(e.topic.ifBlank { tr("Question") }, fontWeight = FontWeight.SemiBold)
                    Muted("${tr("Closed")} · ${Dates.date(e.lastMessageAt)}")
                }
            }
        }
    }
}

// ---------------- One question (both apps) ----------------

@Composable
fun EnquiryThreadScreen(desk: DeskViewModel, padding: PaddingValues, id: String, asStaff: Boolean) {
    val enquiries by desk.enquiries.collectAsStateWithLifecycle()
    val busy by desk.busy.collectAsStateWithLifecycle()
    val messages by remember(id) { desk.messages(id) }.collectAsStateWithLifecycle(emptyList())
    val e = enquiries.firstOrNull { it.id == id }
    var text by rememberSaveable(id) { mutableStateOf("") }
    var confirmClose by remember { mutableStateOf(false) }

    LazyColumn(Modifier.padding(padding), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        if (e == null) { item { Muted("Loading…") }; return@LazyColumn }
        item {
            InfoCard(highlight = true) {
                if (asStaff) {
                    Text(e.patientName.ifBlank { "Patient" }, fontWeight = FontWeight.SemiBold)
                    Muted(listOf(e.mobile, e.topic, "Asked ${Dates.dateTime(e.createdAt)}").filter { it.isNotBlank() }.joinToString(" · "))
                    Muted(when (e.status) {
                        EnquiryStatus.OPEN -> "Waiting for a reply. Any staff member can answer; the patient gets a notification."
                        EnquiryStatus.ANSWERED -> "Answered by ${e.lastByName}."
                        EnquiryStatus.CLOSED -> "Closed${if (e.closedBy.isNotBlank()) " by ${e.closedBy}" else ""}."
                    })
                } else {
                    Text(e.topic.ifBlank { tr("Your question") }, fontWeight = FontWeight.SemiBold)
                    Muted("${tr("For")} ${e.patientName} · ${Dates.date(e.createdAt)}")
                    Text(tr(e.status.forPatient), style = MaterialTheme.typography.bodyMedium)
                }
            }
        }
        items(messages, key = { it.id }) { m -> DeskBubble(m, mine = m.fromStaff == asStaff) }
        if (e.status == EnquiryStatus.CLOSED) {
            item {
                if (asStaff) OutlinedButton(onClick = { desk.reopen(e) }, enabled = !busy) { Text("Open again") }
                else Muted("This question is closed. You can ask a new one anytime.")
            }
        } else {
            item {
                OutlinedTextField(
                    value = text, onValueChange = { text = it.take(DESK_TEXT_MAX) },
                    label = { Text(if (asStaff) "Your reply" else tr("Type a message")) }, minLines = 2, modifier = Modifier.fillMaxWidth(),
                )
            }
            item { DeskError(desk) }
            item {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                    Button(onClick = { desk.write(e, text) { text = "" } }, enabled = !busy && text.isNotBlank()) {
                        Text(if (asStaff) "Send reply" else tr("Send"))
                    }
                    TextButton(onClick = { confirmClose = true }) { Text(if (asStaff) "Close question" else tr("I have my answer, close this")) }
                }
            }
        }
    }
    if (confirmClose && e != null) AlertDialog(
        onDismissRequest = { confirmClose = false },
        title = { Text(if (asStaff) "Close this question?" else tr("Close this question?")) },
        text = { Text(if (asStaff) "The patient can still read it, and can ask a new question." else tr("You can always ask a new question.")) },
        confirmButton = { TextButton(onClick = { confirmClose = false; desk.close(e) }) { Text("Close") } },
        dismissButton = { TextButton(onClick = { confirmClose = false }) { Text(tr("Keep open")) } },
    )
}

@Composable
private fun DeskBubble(m: EnquiryMessage, mine: Boolean) {
    val scheme = MaterialTheme.colorScheme
    Box(Modifier.fillMaxWidth(), contentAlignment = if (mine) Alignment.CenterEnd else Alignment.CenterStart) {
        Surface(
            color = if (mine) androidx.compose.ui.graphics.lerp(scheme.surfaceContainerLowest, scheme.primaryContainer, 0.8f) else scheme.surfaceContainerLowest,
            shape = RoundedCornerShape(16.dp),
            border = androidx.compose.foundation.BorderStroke(1.dp, scheme.outlineVariant),
            modifier = Modifier.widthIn(max = 340.dp),
        ) {
            Column(Modifier.padding(horizontal = 14.dp, vertical = 10.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(if (mine) tr("You") else m.fromName, style = MaterialTheme.typography.labelLarge, color = scheme.primary, fontWeight = FontWeight.SemiBold)
                Text(m.text, style = MaterialTheme.typography.bodyMedium)
                Muted(Dates.dateTime(m.createdAt))
            }
        }
    }
}

// ---------------- Staff app ----------------

/** Card at the top of Requests: questions from patients waiting for a reply, and notices showing now. */
@Composable
fun StaffDeskCard(desk: DeskViewModel, nav: NavHostController) {
    val enquiries by desk.enquiries.collectAsStateWithLifecycle()
    val notices by desk.notices.collectAsStateWithLifecycle()
    val waiting = Desk.waiting(enquiries)
    val live = Desk.live(notices).size
    InfoCard(highlight = waiting > 0, onClick = { nav.navigate("desk") }) {
        Text("Patient questions & notices", fontWeight = FontWeight.SemiBold)
        Muted(
            listOf(
                if (waiting == 0) "No questions waiting" else if (waiting == 1) "1 question waiting for a reply" else "$waiting questions waiting for a reply",
                if (live == 0) "no notice showing to patients" else if (live == 1) "1 notice showing to patients" else "$live notices showing to patients",
            ).joinToString(" · ") + ". Tap to open."
        )
    }
}

@Composable
fun StaffDeskScreen(desk: DeskViewModel, nav: NavHostController, padding: PaddingValues, startOnNotices: Boolean = false) {
    val enquiries by desk.enquiries.collectAsStateWithLifecycle()
    val notices by desk.notices.collectAsStateWithLifecycle()
    val busy by desk.busy.collectAsStateWithLifecycle()
    var tab by rememberSaveable { mutableStateOf(if (startOnNotices) "notices" else "questions") }
    var showClosed by rememberSaveable { mutableStateOf(false) }
    var title by rememberSaveable { mutableStateOf("") }
    var text by rememberSaveable { mutableStateOf("") }
    var confirmPost by remember { mutableStateOf(false) }
    var ending by remember { mutableStateOf<PatientNotice?>(null) }
    var deleting by remember { mutableStateOf<PatientNotice?>(null) }
    val live = Desk.live(notices)
    val past = notices.filter { it.endedAt > 0 }.sortedByDescending { it.endedAt }.take(20)

    LazyColumn(Modifier.padding(padding), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        item {
            ChoiceChips(listOf("questions", "notices"), tab, {
                if (it == "questions") "Questions (${Desk.waiting(enquiries)} waiting)" else "Notices to patients (${live.size})"
            }) { tab = it }
        }
        item { DeskError(desk) }
        if (tab == "questions") {
            item { Muted("Patients ask these from the app. Any staff member can answer; the patient gets a notification with your reply.") }
            item { ChoiceChips(listOf(false, true), showClosed, { if (it) "Closed" else "Open" }) { showClosed = it } }
            val list = enquiries.filter { (it.status == EnquiryStatus.CLOSED) == showClosed }
            emptyState(list.isEmpty(), if (showClosed) "None closed yet." else "No questions from patients right now.")
            items(list, key = { it.id }) { e ->
                InfoCard(highlight = e.status == EnquiryStatus.OPEN, onClick = { nav.navigate("enquiry/${e.id}") }) {
                    Text(e.patientName.ifBlank { "Patient" }, fontWeight = FontWeight.SemiBold)
                    Muted(listOf(
                        when (e.status) { EnquiryStatus.OPEN -> "Waiting for a reply"; EnquiryStatus.ANSWERED -> "Answered by ${e.lastByName}"; EnquiryStatus.CLOSED -> "Closed" },
                        e.topic, Dates.dateTime(e.lastMessageAt),
                    ).filter { it.isNotBlank() }.joinToString(" · "))
                    Text(e.lastPreview.ifBlank { e.text }, style = MaterialTheme.typography.bodyMedium)
                }
            }
        } else {
            item {
                InfoCard {
                    Text("New notice to all patients", fontWeight = FontWeight.SemiBold)
                    Muted("For news every patient should know, for example a scan that is paused for a while. It stays at the top of the patient app until you end it.")
                    OutlinedTextField(title, { title = it.take(DESK_TITLE_MAX) }, label = { Text("Title") }, placeholder = { Text("FDG PET-CT scans paused for now") },
                        singleLine = true, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(text, { text = it.take(DESK_TEXT_MAX) }, label = { Text("Message") }, minLines = 3, modifier = Modifier.fillMaxWidth(),
                        placeholder = { Text("The isotope for FDG scans isn't available at the moment. We will let you know as soon as scans restart.") })
                    Button(onClick = { confirmPost = true }, enabled = !busy && title.isNotBlank()) { Text("Send to all patients") }
                }
            }
            item { SectionTitle("Showing to patients now") }
            emptyState(live.isEmpty(), "No notices are showing.")
            items(live, key = { it.id }) { n ->
                InfoCard(highlight = true) {
                    Text(n.title, fontWeight = FontWeight.SemiBold)
                    if (n.text.isNotBlank()) Text(n.text, style = MaterialTheme.typography.bodyMedium)
                    Muted("By ${n.authorName} · ${Dates.dateTime(n.createdAt)}")
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedButton(onClick = { ending = n }, enabled = !busy) { Text("End notice") }
                        TextButton(onClick = { deleting = n }, enabled = !busy) { Text("Delete") }
                    }
                }
            }
            if (past.isNotEmpty()) {
                item { SectionTitle("Ended") }
                items(past, key = { "p" + it.id }) { n ->
                    InfoCard {
                        Text(n.title, fontWeight = FontWeight.SemiBold)
                        Muted("Ended ${Dates.dateTime(n.endedAt)}${if (n.endedBy.isNotBlank()) " by ${n.endedBy}" else ""}")
                    }
                }
            }
        }
    }

    if (confirmPost) AlertDialog(
        onDismissRequest = { confirmPost = false },
        title = { Text("Send this notice to every patient?") },
        text = { Text("It shows at the top of the patient app and every patient gets a notification.") },
        confirmButton = { TextButton(onClick = { confirmPost = false; desk.postNotice(title, text) { title = ""; text = "" } }) { Text("Send to all patients") } },
        dismissButton = { TextButton(onClick = { confirmPost = false }) { Text("Cancel") } },
    )
    ending?.let { n ->
        var update by remember(n.id) { mutableStateOf("") }
        AlertDialog(
            onDismissRequest = { ending = null },
            title = { Text("End \"${n.title}\"") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("The notice stops showing in the patient app. You can also tell every patient what changed.")
                    OutlinedTextField(update, { update = it.take(DESK_TEXT_MAX) }, label = { Text("Update for patients (optional)") },
                        placeholder = { Text("FDG PET-CT scans have restarted. Please book as usual.") }, minLines = 2, modifier = Modifier.fillMaxWidth())
                }
            },
            confirmButton = { TextButton(onClick = { desk.endNotice(n, update) { ending = null } }) { Text(if (update.isBlank()) "End notice" else "End and send update") } },
            dismissButton = { TextButton(onClick = { ending = null }) { Text("Cancel") } },
        )
    }
    deleting?.let { n ->
        AlertDialog(
            onDismissRequest = { deleting = null },
            title = { Text("Delete this notice?") },
            text = { Text("Use this only if it was sent by mistake. It disappears for every patient, with its notification.") },
            confirmButton = { TextButton(onClick = { deleting = null; desk.deleteNotice(n) }) { Text("Delete") } },
            dismissButton = { TextButton(onClick = { deleting = null }) { Text("Cancel") } },
        )
    }
}

/** "Ask us a question" tile for the patient's Home. */
@Composable
fun AskUsTile(modifier: Modifier, onClick: () -> Unit) {
    Tile3D(tr("Ask us a question"), androidx.compose.material.icons.Icons.Filled.QuestionAnswer, modifier, onClick = onClick)
}
