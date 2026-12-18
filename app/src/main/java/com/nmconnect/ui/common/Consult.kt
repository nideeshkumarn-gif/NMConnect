package com.nmconnect.ui.common

import android.Manifest
import android.content.pm.PackageManager
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Send
import androidx.compose.material.icons.filled.AttachFile
import androidx.compose.material.icons.filled.Mic
import androidx.compose.material.icons.filled.PhotoCamera
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Stop
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.NavHostController
import com.nmconnect.data.Advice
import com.nmconnect.data.ConsultMessage
import com.nmconnect.data.Dates
import com.nmconnect.data.Medicine
import com.nmconnect.data.MessageKind
import com.nmconnect.ui.AppViewModel
import kotlinx.coroutines.delay

private fun mmss(sec: Int) = "%d:%02d".format(sec / 60, sec % 60)

/** The chat between a patient and their doctor, used by both apps. */
@Composable
fun ConsultChat(vm: AppViewModel, nav: NavHostController, padding: PaddingValues, id: String, asDoctor: Boolean) {
    val context = LocalContext.current
    val consults by vm.consults.collectAsStateWithLifecycle()
    val user by vm.user.collectAsStateWithLifecycle()
    val busy by vm.busy.collectAsStateWithLifecycle()
    val playing by vm.playing.collectAsStateWithLifecycle()
    val doctors by vm.doctors.collectAsStateWithLifecycle()
    val messages by remember(id) { vm.messages(id) }.collectAsStateWithLifecycle(emptyList())
    val c = consults.firstOrNull { it.id == id }
    var text by rememberSaveable { mutableStateOf("") }
    var confirmClose by remember { mutableStateOf(false) }
    var chooseDoctor by remember { mutableStateOf(false) }
    val recorder = remember { VoiceRecorder(context.applicationContext) }
    var recording by remember { mutableStateOf(false) }
    var seconds by remember { mutableStateOf(0) }
    val list = rememberLazyListState()

    DisposableEffect(Unit) { onDispose { recorder.cancel(); VoicePlayer.stop() } }
    LaunchedEffect(messages.size) { if (messages.isNotEmpty()) list.animateScrollToItem(messages.size) }
    LaunchedEffect(recording) { seconds = 0; while (recording) { delay(1000); seconds++ } }

    fun stopAndSend() {
        val consult = c ?: return
        recording = false
        recorder.stop()?.let { (file, sec) -> vm.sendVoice(consult, file, sec) }
    }
    val micPermission = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { ok ->
        if (ok) runCatching { recorder.start { stopAndSend() }; recording = true }
    }
    val edit = rememberImageEditor { uri -> c?.let { vm.sendFile(context, it, uri) } }
    val picker = rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { uri ->
        val consult = c
        if (uri != null && consult != null) {
            if (context.contentResolver.getType(uri).orEmpty().startsWith("image/")) edit(uri) else vm.sendFile(context, consult, uri)
        }
    }

    val camera = rememberCamera { uri -> edit(uri) }
    if (c == null) {
        Box(Modifier.padding(padding).fillMaxSize(), contentAlignment = Alignment.Center) { Muted("Loading…") }
        return
    }
    val me = user?.uid.orEmpty()

    Column(Modifier.padding(padding).fillMaxSize().imePadding()) {
        LazyColumn(
            state = list,
            modifier = Modifier.weight(1f).fillMaxWidth(),
            contentPadding = PaddingValues(12.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            item {
                InfoCard {
                    if (asDoctor) {
                        Text(c.patientName, style = MaterialTheme.typography.titleMedium)
                        if (c.patientSummary.isNotBlank()) Muted(c.patientSummary)
                    } else {
                        Text(c.doctorName, style = MaterialTheme.typography.titleMedium)
                        Muted("For ${c.patientName}")
                    }
                    if (c.preferredDate > 0) Muted("Asked for ${Dates.date(c.preferredDate)}")
                    if (!c.isOpen) Text(
                        if (c.movedToDoctorName.isNotBlank()) "Moved to ${c.movedToDoctorName}" else "Closed on ${Dates.date(c.closedAt)}",
                        color = MaterialTheme.colorScheme.error,
                    )
                    else if (!asDoctor) Muted("Your doctor will reply here, usually on the day you chose. For an emergency, please go to the nearest hospital.")
                }
            }
            items(messages, key = { it.id }) { m ->
                Bubble(m, mine = m.fromUid == me, playing = playing == m.fileUrl,
                    onOpen = { vm.openFile(context, m.fileUrl) }, onPlay = { vm.playVoice(context, m.fileUrl) })
            }
        }
        HorizontalDivider()
        if (c.isOpen) {
            Column(Modifier.padding(horizontal = 8.dp, vertical = 6.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                    if (asDoctor) TextButton(onClick = { nav.navigate("advice/${c.id}") }) { Text("Write advice / Rx") }
                    if (!asDoctor) TextButton(onClick = { chooseDoctor = true }) { Text("Another doctor") }
                    TextButton(onClick = { confirmClose = true }) { Text("Close session") }
                }
                if (recording) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text("● Recording ${mmss(seconds)}", color = MaterialTheme.colorScheme.error, modifier = Modifier.weight(1f).padding(start = 8.dp))
                        TextButton(onClick = { recorder.cancel(); recording = false }) { Text("Cancel") }
                        Button(onClick = { stopAndSend() }) { Text("Send") }
                    }
                } else Row(verticalAlignment = Alignment.CenterVertically) {
                    IconButton(onClick = { picker.launch("*/*") }, enabled = !busy) { Icon(Icons.Filled.AttachFile, "Attach a report or photo") }
                    IconButton(onClick = camera, enabled = !busy) { Icon(Icons.Filled.PhotoCamera, "Take a photo") }
                    OutlinedTextField(text, { text = it }, placeholder = { Text("Type a message") }, modifier = Modifier.weight(1f), maxLines = 4)
                    if (text.isBlank()) IconButton(onClick = {
                        if (ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
                            runCatching { recorder.start { stopAndSend() }; recording = true }
                        } else micPermission.launch(Manifest.permission.RECORD_AUDIO)
                    }, enabled = !busy) { Icon(Icons.Filled.Mic, "Record a voice note") }
                    else IconButton(onClick = { vm.sendText(c, text.trim()) { text = "" } }, enabled = !busy) {
                        Icon(Icons.AutoMirrored.Filled.Send, "Send")
                    }
                }
            }
        } else {
            Column(Modifier.padding(12.dp)) {
                Muted("This teleconsultation is closed.")
                if (!asDoctor) Button(onClick = { nav.navigate("newconsult") }, modifier = Modifier.fillMaxWidth()) { Text("Book a new teleconsultation") }
            }
        }
    }

    if (confirmClose) AlertDialog(
        onDismissRequest = { confirmClose = false },
        title = { Text("Close this teleconsultation?") },
        text = { Text(if (asDoctor) "The patient will be told it is complete. For fresh advice they will book a new one." else "You won't be able to send more messages here. For fresh advice you can book a new teleconsultation.") },
        confirmButton = { TextButton(onClick = { vm.closeConsult(c); confirmClose = false }) { Text("Close") } },
        dismissButton = { TextButton(onClick = { confirmClose = false }) { Text("Keep open") } },
    )
    if (chooseDoctor) {
        val others = doctors.filter { it.canTeleconsult && it.id != c.doctorId }
        AlertDialog(
            onDismissRequest = { chooseDoctor = false },
            title = { Text("Consult another doctor") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Muted("If ${c.doctorName} can't reply, another doctor can help. Your question and reports go with it; this chat will be closed.")
                    if (others.isEmpty()) Muted("No other doctor is taking teleconsultations right now.")
                    others.forEach { d ->
                        OutlinedButton(onClick = {
                            chooseDoctor = false
                            vm.switchDoctor(c, d) { newId -> nav.navigate("consult/$newId") { popUpTo("consults") } }
                        }, modifier = Modifier.fillMaxWidth()) { Text(d.name + if (d.teleAvailable) "" else " (not taking teleconsultations now)") }
                    }
                }
            },
            confirmButton = { TextButton(onClick = { chooseDoctor = false }) { Text("Cancel") } },
        )
    }
}

@Composable
private fun Bubble(m: ConsultMessage, mine: Boolean, playing: Boolean, onOpen: () -> Unit, onPlay: () -> Unit) {
    Row(Modifier.fillMaxWidth(), horizontalArrangement = if (mine) Arrangement.End else Arrangement.Start) {
        Surface(
            shape = RoundedCornerShape(16.dp),
            color = when {
                m.kind == MessageKind.ADVICE -> MaterialTheme.colorScheme.tertiaryContainer
                mine -> MaterialTheme.colorScheme.primaryContainer
                else -> MaterialTheme.colorScheme.surfaceContainerHigh
            },
            modifier = Modifier.widthIn(max = if (m.kind == MessageKind.ADVICE) 360.dp else 300.dp),
        ) {
            Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                if (!mine) Text(m.fromName, style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.primary)
                when (m.kind) {
                    MessageKind.TEXT -> Text(m.text)
                    MessageKind.FILE -> {
                        Text("📎 ${m.fileName}", fontWeight = FontWeight.SemiBold)
                        if (m.text.isNotBlank()) Text(m.text)
                        TextButton(onClick = onOpen) { Text("Open") }
                    }
                    MessageKind.VOICE -> Row(verticalAlignment = Alignment.CenterVertically) {
                        IconButton(onClick = onPlay) { Icon(if (playing) Icons.Filled.Stop else Icons.Filled.PlayArrow, if (playing) "Stop" else "Play") }
                        Text("Voice note · ${mmss(m.durationSec)}")
                    }
                    MessageKind.ADVICE -> m.advice?.let { AdviceView(it) }
                }
                Text(Dates.dateTime(m.createdAt), style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
    }
}

/** A prescription-style layout of the doctor's advice. */
@Composable
fun AdviceView(a: Advice) {
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Text("Advice & prescription", style = MaterialTheme.typography.titleMedium)
        if (a.investigations.isNotBlank()) {
            Text("Investigations advised", fontWeight = FontWeight.SemiBold)
            a.investigations.lines().filter { it.isNotBlank() }.forEach { Text("• ${it.trim()}") }
        }
        if (a.medicines.isNotEmpty()) {
            Text("℞ Medicines", fontWeight = FontWeight.SemiBold)
            a.medicines.forEachIndexed { i, med ->
                Column {
                    Text("${i + 1}. ${med.name}" + if (med.dose.isNotBlank()) "  ${med.dose}" else "", fontWeight = FontWeight.Medium)
                    val how = listOf(med.frequency, med.duration).filter { it.isNotBlank() }.joinToString(" · ")
                    if (how.isNotBlank()) Text("    $how", style = MaterialTheme.typography.bodySmall)
                }
            }
        }
        if (a.advice.isNotBlank()) { Text("Advice", fontWeight = FontWeight.SemiBold); Text(a.advice) }
        if (a.followUp.isNotBlank()) { Text("Follow-up", fontWeight = FontWeight.SemiBold); Text(a.followUp) }
    }
}

private val commonTests = listOf("CBC", "KFT", "LFT", "PSA", "S. Calcium", "TSH", "Thyroglobulin", "Anti-Tg", "Chromogranin A", "CEA", "CA 19-9", "CT scan", "MRI", "Ultrasound")
private val frequencies = listOf("Once daily", "Twice daily", "Thrice daily", "At night", "Before food", "After food", "SOS")

/** Doctor writes investigations, medicines and advice; sent as one message. */
@Composable
fun AdviceScreen(vm: AppViewModel, nav: NavHostController, padding: PaddingValues, id: String) {
    val consults by vm.consults.collectAsStateWithLifecycle()
    val busy by vm.busy.collectAsStateWithLifecycle()
    val c = consults.firstOrNull { it.id == id }
    var tests by rememberSaveable { mutableStateOf("") }
    var advice by rememberSaveable { mutableStateOf("") }
    var followUp by rememberSaveable { mutableStateOf("") }
    val meds = remember { mutableStateListOf(Medicine()) }
    LazyColumn(Modifier.padding(padding).imePadding(), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        if (c == null) { item { Text("Teleconsultation not found.") }; return@LazyColumn }
        item { Column { Text(c.patientName, style = MaterialTheme.typography.titleLarge); if (c.patientSummary.isNotBlank()) Muted(c.patientSummary) } }
        item { SectionTitle("Investigations") }
        item {
            ChipFlow(commonTests) { t -> tests = (tests.lines().filter { it.isNotBlank() } + t).distinct().joinToString("\n") }
        }
        item { OutlinedTextField(tests, { tests = it }, label = { Text("One per line") }, modifier = Modifier.fillMaxWidth(), minLines = 2) }
        item { SectionTitle("Prescription") }
        items(meds.size) { i ->
            val m = meds[i]
            InfoCard {
                OutlinedTextField(m.name, { meds[i] = m.copy(name = it) }, label = { Text("Medicine ${i + 1}") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(m.dose, { meds[i] = m.copy(dose = it) }, label = { Text("Dose") }, modifier = Modifier.weight(1f), singleLine = true)
                    OutlinedTextField(m.duration, { meds[i] = m.copy(duration = it) }, label = { Text("Duration") }, modifier = Modifier.weight(1f), singleLine = true)
                }
                ChoiceChips(frequencies, m.frequency.takeIf { it in frequencies }, { it }) { meds[i] = m.copy(frequency = it) }
                OutlinedTextField(m.frequency, { meds[i] = m.copy(frequency = it) }, label = { Text("How often") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
                if (meds.size > 1) TextButton(onClick = { meds.removeAt(i) }) { Text("Remove") }
            }
        }
        item { TextButton(onClick = { meds.add(Medicine()) }) { Text("+ Add medicine") } }
        item { SectionTitle("Advice") }
        item { OutlinedTextField(advice, { advice = it }, label = { Text("Advice to the patient") }, modifier = Modifier.fillMaxWidth(), minLines = 3) }
        item { OutlinedTextField(followUp, { followUp = it }, label = { Text("Follow-up (e.g. review after 2 weeks with reports)") }, modifier = Modifier.fillMaxWidth()) }
        item {
            val a = Advice(tests.trim(), meds.filter { it.name.isNotBlank() }.map { it.copy(name = it.name.trim()) }, advice.trim(), followUp.trim())
            Button(
                enabled = !busy && (a.investigations.isNotBlank() || a.medicines.isNotEmpty() || a.advice.isNotBlank() || a.followUp.isNotBlank()),
                onClick = { vm.sendAdvice(c, a) { nav.popBackStack() } },
                modifier = Modifier.fillMaxWidth(),
            ) { Text("Send to patient") }
        }
    }
}

/** Wrapping chips that add a value when tapped. */
@OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class)
@Composable
private fun ChipFlow(options: List<String>, onTap: (String) -> Unit) {
    androidx.compose.foundation.layout.FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        options.forEach { o -> FilterChip(selected = false, onClick = { onTap(o) }, label = { Text(o) }) }
    }
}
