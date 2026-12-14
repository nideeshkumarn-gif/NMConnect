package com.nmconnect.ui.common

import android.content.Context
import android.content.Intent
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Share
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.nmconnect.BuildConfig

/**
 * "Share app": opens the phone's share sheet (WhatsApp, SMS, email…) with the download links.
 * Patient app: shares the patient app. Staff app: asks whether to share the patient app
 * (for a patient or family) or the staff app (for a colleague).
 */
object ShareApp {
    private const val DEPT = "Department of Nuclear Medicine, Command Hospital (Eastern Command), Kolkata"
    const val PATIENT_ANDROID = "https://github.com/nideeshkumarn-gif/NMConnect/releases/latest/download/NMConnect.apk"
    const val PATIENT_IPHONE = "https://nmconnect-a2726.web.app/patient/"
    /** Always the newest staff build (publish.yml keeps the "staff-latest" pre-release up to date). */
    const val STAFF_ANDROID = "https://github.com/nideeshkumarn-gif/NMConnect/releases/download/staff-latest/NMConnect-Staff.apk"
    const val STAFF_WEB = "https://nmconnect-a2726.web.app/"

    val patientText = """
        NMConnect, from the $DEPT.
        Ask for scans, see your visit dates, get gentle reminders and your reports, all on your phone.

        Android phone: $PATIENT_ANDROID
        (open the file to install; allow "install from this source" if asked)

        iPhone: $PATIENT_IPHONE
        (open in Safari, tap Share, then "Add to Home Screen")
    """.trimIndent()

    val staffText = """
        NMConnect Staff, for the team at the $DEPT.

        Android app: $STAFF_ANDROID
        On a computer: $STAFF_WEB

        Sign in with the staff login the department administrator gives you.
    """.trimIndent()

    fun share(context: Context, text: String, title: String) {
        val send = Intent(Intent.ACTION_SEND).apply {
            type = "text/plain"
            putExtra(Intent.EXTRA_SUBJECT, title)
            putExtra(Intent.EXTRA_TEXT, text)
        }
        runCatching { context.startActivity(Intent.createChooser(send, title).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
    }

    fun sharePatientApp(context: Context) = share(context, patientText, "Share NMConnect")
    fun shareStaffApp(context: Context) = share(context, staffText, "Share NMConnect Staff")
}

/** Top-bar share button for both apps. */
@Composable
fun ShareAppButton() {
    val context = LocalContext.current
    val staffApp = BuildConfig.AUDIENCE == "STAFF"
    var choosing by rememberSaveable { mutableStateOf(false) }
    IconButton(onClick = { if (staffApp) choosing = true else ShareApp.sharePatientApp(context) }) {
        Icon(Icons.Filled.Share, tr("Share app"))
    }
    if (choosing) ShareChoiceDialog { choosing = false }
}

/** Staff app: share the patient app (for a patient or family) or the staff app (for a colleague). */
@Composable
fun ShareChoiceDialog(onDismiss: () -> Unit) {
    val context = LocalContext.current
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Share the app") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text("Who is it for?")
                InfoCard(onClick = { onDismiss(); ShareApp.sharePatientApp(context) }) {
                    Text("A patient or family member", fontWeight = FontWeight.SemiBold)
                    Muted("The patient app, for Android and iPhone.")
                }
                InfoCard(onClick = { onDismiss(); ShareApp.shareStaffApp(context) }) {
                    Text("A colleague", fontWeight = FontWeight.SemiBold)
                    Muted("The staff app and the web dashboard. They still need a staff login to sign in.")
                }
            }
        },
        confirmButton = {},
        dismissButton = { TextButton(onClick = onDismiss) { Text("Close") } },
    )
}
