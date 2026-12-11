package com.nmconnect.ui.common

import android.net.Uri
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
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
import com.nmconnect.data.Dates
import com.nmconnect.data.FollowUpRequest
import com.nmconnect.data.FollowUpRequestStatus
import com.nmconnect.ui.AppViewModel

/** One follow-up request with its replies, for the patient (reply / send documents) and for staff. */
@Composable
fun FollowUpThread(vm: AppViewModel, padding: PaddingValues, id: String, asStaff: Boolean) {
    val context = LocalContext.current
    val requests by vm.followUpRequests.collectAsStateWithLifecycle()
    val busy by vm.busy.collectAsStateWithLifecycle()
    val r = requests.firstOrNull { it.id == id }
    val replies by remember(id) { vm.followUpReplies(id) }.collectAsState(initial = emptyList())
    var text by rememberSaveable { mutableStateOf("") }
    var file by remember { mutableStateOf<Uri?>(null) }

    LazyColumn(
        modifier = Modifier.padding(padding),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        if (r == null) { item { Muted("Loading…") }; return@LazyColumn }
        item {
            InfoCard(highlight = true) {
                Muted(if (asStaff) "${r.patientName} · ${r.type.label}" else "From the department · ${r.type.label}")
                Text(r.message, style = MaterialTheme.typography.bodyLarge)
                Muted("${r.createdBy.ifBlank { "Department" }} · ${Dates.dateTime(r.createdAt)}")
            }
        }
        if (replies.isEmpty()) item {
            Muted(if (asStaff) "No reply yet." else "Take your time. A short note, a photo of a report or a PDF is all we need.")
        }
        items(replies, key = { it.id }) { m ->
            val mine = if (asStaff) m.fromStaff else !m.fromStaff
            InfoCard(highlight = !mine) {
                Muted("${if (m.fromStaff) m.fromName.ifBlank { "Department" } else m.fromName} · ${Dates.dateTime(m.createdAt)}")
                if (m.text.isNotBlank()) Text(m.text)
                if (m.fileUrl.isNotBlank()) TextButton(onClick = { vm.openFile(context, m.fileUrl) }) { Text("📎 ${m.fileName.ifBlank { "Open file" }}") }
            }
        }
        if (r.status == FollowUpRequestStatus.CLOSED && !asStaff) {
            item { Muted("This follow-up is closed. Thank you for keeping us updated.") }
        } else item {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.padding(top = 8.dp)) {
                Text(if (asStaff) "Reply" else tr("Your reply"), style = MaterialTheme.typography.titleMedium)
                OutlinedTextField(text, { text = it }, label = { Text(if (asStaff) "Message to the patient" else "How are you? Anything we should know?") },
                    modifier = Modifier.fillMaxWidth(), minLines = 2)
                AttachButtons(enabled = !busy) { file = it }
                file?.let {
                    Row {
                        Text("📎 ${displayName(context, it)}", modifier = Modifier.weight(1f).padding(top = 12.dp))
                        TextButton(onClick = { file = null }) { Text("Remove") }
                    }
                }
                Button(
                    enabled = !busy && (text.isNotBlank() || file != null),
                    onClick = { vm.replyFollowUp(context, r, text, file) { text = ""; file = null } },
                    modifier = Modifier.fillMaxWidth(),
                ) { Text(tr("Send")) }
            }
        }
        if (asStaff) item {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.padding(top = 8.dp)) {
                if (r.status != FollowUpRequestStatus.CLOSED)
                    OutlinedButton(onClick = { vm.setFollowUpStatus(r, FollowUpRequestStatus.CLOSED) }, enabled = !busy) { Text("Close follow-up") }
                else OutlinedButton(onClick = { vm.setFollowUpStatus(r, FollowUpRequestStatus.OPEN) }, enabled = !busy) { Text("Reopen") }
            }
        }
    }
}

/** Short status text for a request. */
fun followUpState(r: FollowUpRequest, forStaff: Boolean): String = when (r.status) {
    FollowUpRequestStatus.OPEN -> if (forStaff) "Waiting for the patient" else "Waiting for your reply"
    FollowUpRequestStatus.ANSWERED -> if (forStaff) "Patient replied" else "Thank you, sent"
    FollowUpRequestStatus.CLOSED -> "Closed"
}

@Composable
fun FollowUpListItem(r: FollowUpRequest, forStaff: Boolean, onClick: () -> Unit) {
    InfoCard(highlight = !forStaff && r.status == FollowUpRequestStatus.OPEN, onClick = onClick) {
        Text(if (forStaff) "${r.patientName} · ${r.type.label}" else r.type.label, fontWeight = FontWeight.SemiBold)
        Text(r.message, maxLines = 2, style = MaterialTheme.typography.bodyMedium)
        Muted("${followUpState(r, forStaff)} · ${Dates.date(maxOf(r.createdAt, r.lastReplyAt))}")
    }
}
