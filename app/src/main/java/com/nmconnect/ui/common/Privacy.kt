package com.nmconnect.ui.common

import android.content.Context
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

/** The note in a scrollable dialog. With [onAccept] it asks for agreement; without, it just closes. */
@Composable
fun PrivacyNoteDialog(onDismiss: () -> Unit, onAccept: (() -> Unit)? = null) {
    AlertDialog(
        onDismissRequest = { if (onAccept == null) onDismiss() },
        properties = DialogProperties(dismissOnBackPress = onAccept == null, dismissOnClickOutside = onAccept == null),
        title = { Text(tr(PrivacyNote.title)) },
        text = {
            Column(Modifier.heightIn(max = 460.dp).verticalScroll(rememberScrollState())) { PrivacyNoteBody() }
        },
        confirmButton = {
            if (onAccept != null) TextButton(onClick = onAccept) { Text(tr(PrivacyNote.acceptButton)) }
            else TextButton(onClick = onDismiss) { Text(tr("Close")) }
        },
    )
}

/** Sign-up tick box: "I have read the privacy note and I agree", with a link that opens the note. */
@Composable
fun PrivacyConsentRow(checked: Boolean, onChecked: (Boolean) -> Unit) {
    var show by rememberSaveable { mutableStateOf(false) }
    Column {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Checkbox(checked, onChecked)
            Text(tr(PrivacyNote.agree), style = MaterialTheme.typography.bodySmall)
        }
        TextButton(onClick = { show = true }) { Text(tr(PrivacyNote.readLink)) }
    }
    if (show) PrivacyNoteDialog(onDismiss = { show = false }, onAccept = { onChecked(true); show = false })
}
