package com.nmconnect.ui.common

import android.content.Context
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.remember
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Checkbox
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.DialogProperties
import com.nmconnect.data.PrivacyNote

/**
 * Remembers on this phone which version of the privacy note each signed-in patient accepted, so the
 * note is shown once to patients who had an account before it existed, and again whenever
 * [PrivacyNote.VERSION] is raised. The acceptance is also saved on the patient's own profile.
 */
object PrivacySettings {
    private const val PREFS = "privacy"
    private var appContext: Context? = null
    var acceptedVersion by mutableStateOf<Map<String, String>>(emptyMap())
        private set

    fun init(context: Context) {
        appContext = context.applicationContext
        @Suppress("UNCHECKED_CAST")
        acceptedVersion = (context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).all as Map<String, Any?>)
            .mapValues { it.value?.toString().orEmpty() }
    }

    fun hasAccepted(uid: String) = acceptedVersion[uid] == PrivacyNote.VERSION

    fun markAccepted(uid: String) {
        if (uid.isBlank()) return
        acceptedVersion = acceptedVersion + (uid to PrivacyNote.VERSION)
        appContext?.getSharedPreferences(PREFS, Context.MODE_PRIVATE)?.edit()?.putString(uid, PrivacyNote.VERSION)?.apply()
    }
}

/** The note itself: a short intro, then a few headed paragraphs. Translated through tr(). */
@Composable
fun PrivacyNoteBody() {
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text(tr(PrivacyNote.intro), style = MaterialTheme.typography.bodyMedium)
        PrivacyNote.sections.forEach { (heading, body) ->
            Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(tr(heading), style = MaterialTheme.typography.titleSmall, color = MaterialTheme.colorScheme.primary)
                Text(tr(body), style = MaterialTheme.typography.bodyMedium)
            }
        }
    }
}

/**
 * The note in a scrollable dialog. With [onAccept] it asks for agreement, and the agree button only works once the
 * note has been scrolled to the end ([onReadToEnd] is told then). Without [onAccept] it just closes. [canClose]
 * lets a sign-up screen close it without agreeing; the once-only note for older accounts can't be closed.
 */
@Composable
fun PrivacyNoteDialog(
    onDismiss: () -> Unit,
    onAccept: (() -> Unit)? = null,
    canClose: Boolean = onAccept == null,
    onReadToEnd: () -> Unit = {},
) {
    val scroll = rememberScrollState()
    // maxValue is Int.MAX_VALUE until the note is laid out; a note that fits without scrolling counts as read.
    val atEnd by remember { derivedStateOf { scroll.maxValue != Int.MAX_VALUE && scroll.value >= scroll.maxValue - 24 } }
    var readToEnd by rememberSaveable { mutableStateOf(false) }
    LaunchedEffect(atEnd) { if (atEnd && !readToEnd) { readToEnd = true; onReadToEnd() } }
    AlertDialog(
        onDismissRequest = { if (canClose) onDismiss() },
        properties = DialogProperties(dismissOnBackPress = canClose, dismissOnClickOutside = canClose),
        title = { Text(tr(PrivacyNote.title)) },
        text = {
            Column(Modifier.heightIn(max = 460.dp).verticalScroll(scroll)) {
                PrivacyNoteBody()
                Spacer(Modifier.height(4.dp))
            }
        },
        confirmButton = {
            if (onAccept != null) {
                Column(horizontalAlignment = Alignment.End) {
                    if (!readToEnd) Text(tr(PrivacyNote.scrollToEnd), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    Button(onClick = onAccept, enabled = readToEnd) { Text(tr(PrivacyNote.acceptButton)) }
                }
            } else TextButton(onClick = onDismiss) { Text(tr("Close")) }
        },
        dismissButton = if (onAccept != null && canClose) { { TextButton(onClick = onDismiss) { Text(tr("Close")) } } } else null,
    )
}

/**
 * Sign-up privacy box: a short panel with a button that opens the note, and the tick box "I have read the privacy
 * note and I agree". The box can only be ticked once the note has been opened and read to the end.
 */
@Composable
fun PrivacyConsentRow(checked: Boolean, onChecked: (Boolean) -> Unit) {
    var show by rememberSaveable { mutableStateOf(false) }
    var read by rememberSaveable { mutableStateOf(checked) }
    Surface(
        shape = RoundedCornerShape(12.dp),
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
        color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.35f),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Column(Modifier.padding(horizontal = 12.dp, vertical = 10.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Text(tr(PrivacyNote.title), style = MaterialTheme.typography.titleSmall)
            if (!read) Text(tr(PrivacyNote.readFirst), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            OutlinedButton(onClick = { show = true }, modifier = Modifier.fillMaxWidth()) { Text(tr(PrivacyNote.readLink)) }
            Row(
                verticalAlignment = Alignment.CenterVertically,
                modifier = Modifier.fillMaxWidth().clickable(enabled = read) { onChecked(!checked) },
            ) {
                Checkbox(checked = checked, onCheckedChange = { onChecked(it) }, enabled = read)
                Text(
                    tr(PrivacyNote.agree), style = MaterialTheme.typography.bodyMedium,
                    color = if (read) MaterialTheme.colorScheme.onSurface else MaterialTheme.colorScheme.onSurface.copy(alpha = 0.45f),
                )
            }
        }
    }
    if (show) PrivacyNoteDialog(
        onDismiss = { show = false },
        onAccept = { read = true; onChecked(true); show = false },
        canClose = true,
        onReadToEnd = { read = true },
    )
}
