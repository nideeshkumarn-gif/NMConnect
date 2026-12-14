package com.nmconnect.ui.common

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.Checkbox
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.nmconnect.ui.AppViewModel

/*
 * Change your own password. Shown on its own, before anything else, when an Admin made the account with a starting
 * password (users/{uid}.mustChangePassword), and from Manage & settings for everyone. Same as the web dashboard.
 */

@Composable
fun ChangePasswordForm(vm: AppViewModel, email: String, forced: Boolean, onDone: () -> Unit = {}) {
    val busy by vm.busy.collectAsStateWithLifecycle()
    var current by rememberSaveable { mutableStateOf("") }
    var next by rememberSaveable { mutableStateOf("") }
    var again by rememberSaveable { mutableStateOf("") }
    var show by rememberSaveable { mutableStateOf(false) }
    val hint = if (next.isEmpty()) null else Passwords.hint(next, email)
        ?: if (next == current) "Please choose a password different from the current one." else null
    val mismatch = again.isNotEmpty() && again != next
    val vt = if (show) VisualTransformation.None else PasswordVisualTransformation()
    val kb = KeyboardOptions(keyboardType = KeyboardType.Password)
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        OutlinedTextField(current, { current = it }, label = { Text(if (forced) "Starting password (from your Admin)" else "Current password") },
            singleLine = true, visualTransformation = vt, keyboardOptions = kb, modifier = Modifier.fillMaxWidth())
        OutlinedTextField(next, { next = it }, label = { Text("New password") }, singleLine = true, visualTransformation = vt, keyboardOptions = kb,
            isError = hint != null, supportingText = { Text(hint ?: "At least 8 characters, with letters and at least one number.") },
            modifier = Modifier.fillMaxWidth())
        OutlinedTextField(again, { again = it }, label = { Text("New password again") }, singleLine = true, visualTransformation = vt, keyboardOptions = kb,
            isError = mismatch, supportingText = { if (mismatch) Text("The two new passwords don't match.") }, modifier = Modifier.fillMaxWidth())
        Row(verticalAlignment = Alignment.CenterVertically) {
            Checkbox(show, { show = it })
            Text("Show passwords")
        }
        Button(
            enabled = !busy && current.isNotEmpty() && next.isNotEmpty() && hint == null && again == next,
            onClick = { vm.changePassword(current, next) { current = ""; next = ""; again = ""; onDone() } },
        ) { Text(if (forced) "Save my new password" else "Change password") }
    }
}

/** Full-screen step after the first sign-in with a starting password. Nothing else opens until it is done. */
@Composable
fun FirstPasswordScreen(vm: AppViewModel, name: String, email: String) {
    Column(
        Modifier.fillMaxSize().safeDrawingPadding().verticalScroll(rememberScrollState()).padding(24.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        Text("Welcome${name.trim().substringBefore(" ").let { if (it.isBlank()) "" else ", $it" }}", style = MaterialTheme.typography.headlineSmall)
        Muted("Your Admin gave you a starting password. Please choose your own now, one only you know. You will use it to sign in to this app and the staff dashboard.")
        ChangePasswordForm(vm, email, forced = true)
        TextButton(onClick = { vm.signOut() }) { Text("Sign out") }
    }
}

/** Manage & settings > Change password. */
@Composable
fun ChangePasswordScreen(vm: AppViewModel, email: String, padding: PaddingValues) {
    Column(Modifier.padding(padding).verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Muted("Choose a password only you know. You'll use it next time you sign in, here and on the staff dashboard.")
        ChangePasswordForm(vm, email, forced = false)
    }
}
