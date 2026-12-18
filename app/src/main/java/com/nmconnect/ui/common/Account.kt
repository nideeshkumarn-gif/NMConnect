package com.nmconnect.ui.common

import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.nmconnect.data.ClosedAccount
import com.nmconnect.data.Dates
import com.nmconnect.data.Person
import com.nmconnect.ui.AppViewModel

/** "No thanks" to bringing back a closed account, remembered on this phone (per old login). */
object RestoreChoice {
    private const val PREFS = "restore"
    fun saidNo(context: Context, c: ClosedAccount) = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getBoolean(c.uid, false)
    fun sayNo(context: Context, c: ClosedAccount) {
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putBoolean(c.uid, true).apply()
    }
}

private val dmy = java.time.format.DateTimeFormatter.ofPattern("dd/MM/yyyy")
/** "18/12/2026": day first, as the department writes dates. */
fun dayText(millis: Long): String = Dates.toLocalDate(millis).format(dmy)

/** More → Delete my app account (patient app). */
@Composable
fun CloseAccountContent(vm: AppViewModel) {
    val busy by vm.busy.collectAsStateWithLifecycle()
    val people by vm.people.collectAsStateWithLifecycle()
    var sure by rememberSaveable { mutableStateOf(false) }
    val login = remember { vm.repo.loginEmail() }
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        InfoCard {
            Text("Delete my app account", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
            Text("Your NMConnect login will be removed from this app and every phone you used it on.")
            Text(
                "The department keeps your details" + (if (people.size > 1) " and your family members' details" else "") +
                    ", visits and reports, because they are hospital records. Your care doesn't change."
            )
            Text(
                if (login != null) "If you come back later and sign in with ${login.first} again, the app will offer to bring back your earlier details. It's your choice."
                else "You signed in with your mobile number, so the app can't bring your earlier details back by itself later. The department can still help."
            )
            Text("If you'd like to use the app again, ask the department to reactivate your account, or just sign up again.")
        }
        if (!sure) {
            OutlinedButton(onClick = { sure = true }, modifier = Modifier.fillMaxWidth()) { Text("Continue") }
        } else {
            InfoCard {
                Text("Are you sure?", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
                Muted("This signs you out and removes your login. It can't be undone from the app.")
                Button(
                    onClick = { vm.closeMyAccount() }, enabled = !busy, modifier = Modifier.fillMaxWidth().height(52.dp),
                    colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.error, contentColor = MaterialTheme.colorScheme.onError),
                ) { Text(if (busy) "Deleting…" else "Delete my app account") }
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.Center) {
                    TextButton(onClick = { sure = false }, enabled = !busy) { Text("Keep my account") }
                }
            }
        }
    }
}

/** Home: "Bring back your earlier details?" when this email closed an older account. Optional, with "No thanks". */
@Composable
fun RestoreCard(vm: AppViewModel) {
    val context = LocalContext.current
    val closed by vm.closedAccount.collectAsStateWithLifecycle()
    val needsEmail by vm.restoreNeedsEmail.collectAsStateWithLifecycle()
    val busy by vm.busy.collectAsStateWithLifecycle()
    LaunchedEffect(Unit) { vm.checkClosedAccount(context) }
    val c = closed ?: return
    InfoCard(highlight = true) {
        Text("Bring back your earlier details?", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
        Muted("You used NMConnect before with ${c.email} and closed that account on ${dayText(c.closedAt)}. You can bring its visits, reports and messages to this login. It's up to you.")
        if (needsEmail) Muted("First, please confirm that ${c.email} is yours. Tap Email me the link, open it, then come back and tap Bring them back.")
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            if (needsEmail) OutlinedButton(onClick = { vm.sendEmailCheck() }, enabled = !busy) { Text("Email me the link") }
            Button(onClick = { vm.restoreAccount(c) }, enabled = !busy) { Text(if (busy) "Bringing them back…" else "Bring them back") }
        }
        TextButton(onClick = { vm.restoreNoThanks(context, c) }, enabled = !busy) { Text("No thanks") }
    }
}

/**
 * First Google sign-in with an email that closed an older account. Bringing the details back makes the profile
 * from the old one (no "Almost there"); Start fresh goes on to "Almost there".
 */
@Composable
fun WelcomeBackStep(vm: AppViewModel, busy: Boolean, closed: ClosedAccount) {
    val context = LocalContext.current
    var consent by rememberSaveable { mutableStateOf(false) }
    Text("Welcome back", style = MaterialTheme.typography.titleLarge, textAlign = TextAlign.Center)
    Muted("You used NMConnect before with ${closed.email} and closed that account on ${dayText(closed.closedAt)}. Would you like your earlier visits, reports and messages back? It's your choice.")
    PrivacyConsentRow(consent) { consent = it }
    Button(onClick = { vm.restoreGoogle(closed) }, enabled = !busy && consent, modifier = Modifier.fillMaxWidth().height(52.dp)) {
        Text("Bring back my earlier details")
    }
    OutlinedButton(onClick = { vm.googleStartFresh(context, closed) }, enabled = !busy, modifier = Modifier.fillMaxWidth().height(52.dp)) {
        Text("Start fresh")
    }
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.Center) {
        TextButton(onClick = { vm.cancelGoogleSignUp() }, enabled = !busy) { Text("Not now") }
    }
}

/** The email staff send after Reactivate, from their own mail app (same words as reactivationMail on the web). */
object Reactivation {
    fun subject() = "NMConnect: your app account can be used again"
    fun body(name: String, email: String) = """
        Dear ${name.trim().ifBlank { "patient" }},

        As you asked, you can use the NMConnect app from the Department of Nuclear Medicine, Command Hospital (Eastern Command), Kolkata again.

        Android phone: ${ShareApp.PATIENT_ANDROID}
        (open the file to install; allow "install from this source" if asked)

        iPhone: ${ShareApp.PATIENT_IPHONE}
        (open in Safari, tap Share, then "Add to Home Screen")

        Sign in with the same email or Google account as before${if (email.isNotBlank()) " ($email)" else ""}. The app will then offer to bring back your earlier details. It's your choice: you can also start fresh.

        Department of Nuclear Medicine
    """.trimIndent()

    /** Opens a ready email in the staff member's own mail app. Nothing is sent until they press Send there. */
    fun openDraft(context: Context, name: String, email: String): Boolean {
        val i = Intent(Intent.ACTION_SENDTO, Uri.parse("mailto:")).apply {
            putExtra(Intent.EXTRA_EMAIL, arrayOf(email))
            putExtra(Intent.EXTRA_SUBJECT, subject())
            putExtra(Intent.EXTRA_TEXT, body(name, email))
        }
        return runCatching { context.startActivity(Intent.createChooser(i, "Email ${name.trim()}")) }.isSuccess
    }
}

/** Staff: reactivate a closed app account, then open the email to the patient (sent by the staff member). */
@Composable
fun ReactivateDialog(vm: AppViewModel, person: Person, onDismiss: () -> Unit) {
    val context = LocalContext.current
    val busy by vm.busy.collectAsStateWithLifecycle()
    val email = person.accountEmail.trim()
    var done by rememberSaveable { mutableStateOf(false) }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Reactivate ${person.name}'s app account") },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(
                    "${person.name} closed their app account on ${dayText(person.accountClosedAt)}. Their details and records are all still here. " +
                        "Reactivating notes who agreed to it, then opens an email to ${email.ifBlank { "the patient" }} in your own mail app, with the app links. " +
                        "Check it and press Send there: NMConnect doesn't send anything itself."
                )
                if (email.isBlank()) Text(
                    "This account signed in with a mobile number, so there is no email address. Please share the app with them by phone or WhatsApp (Share app).",
                    color = MaterialTheme.colorScheme.error,
                )
                if (done) Muted("Marked reactivated.")
            }
        },
        confirmButton = {
            if (done && email.isNotBlank()) TextButton(onClick = { Reactivation.openDraft(context, person.name, email) }) { Text("Open the email again") }
            else TextButton(enabled = !busy && !done, onClick = {
                vm.reactivateAccount(person) {
                    done = true
                    if (email.isNotBlank()) Reactivation.openDraft(context, person.name, email)
                }
            }) { Text(if (email.isNotBlank()) "Reactivate and write email" else "Reactivate") }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text(if (done) "Close" else "Cancel") } },
    )
}
