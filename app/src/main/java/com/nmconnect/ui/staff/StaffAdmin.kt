package com.nmconnect.ui.staff

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.FilterChip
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
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.nmconnect.data.StaffMember
import com.nmconnect.data.StaffRoles
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.text.AnnotatedString
import com.nmconnect.ui.common.InfoCard
import com.nmconnect.ui.common.Passwords
import com.nmconnect.ui.common.Muted
import com.nmconnect.ui.common.SectionTitle

/*
 * Staff & roles (Admin only), same as the web dashboard's page: add new staff with a starting password, job titles,
 * admin rights, give staff access to an existing account by email, remove or restore access. The database rules allow these changes only for an Admin.
 */

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun TitleChips(value: String, onPick: (String) -> Unit) {
    FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        StaffRoles.all.forEach { (key, label) -> FilterChip(selected = value == key, onClick = { onPick(key) }, label = { Text(label) }) }
    }
}

@Composable
fun StaffAdminScreen(team: TeamViewModel, padding: PaddingValues) {
    val me by team.user.collectAsStateWithLifecycle()
    val all by team.allStaff.collectAsStateWithLifecycle()
    val busy by team.busy.collectAsStateWithLifecycle()
    var editing by remember { mutableStateOf<StaffMember?>(null) }

    if (me?.admin != true) {
        LazyColumn(Modifier.padding(padding), contentPadding = PaddingValues(16.dp)) {
            item { InfoCard { Muted("Only an Admin can manage staff. Please ask the department's Admin to add a colleague or change a job title.") } }
        }
        return
    }
    val active = all.filter { it.role == "STAFF" }
    val former = all.filter { it.role == "FORMER_STAFF" }

    LazyColumn(Modifier.padding(padding), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        item { AddStaffCard(team, busy) }
        item { SectionTitle("Staff (${active.size})") }
        items(active, key = { it.uid }) { m ->
            InfoCard(onClick = { editing = m }) {
                Text(m.name + if (m.uid == me?.uid) " (you)" else "", fontWeight = FontWeight.SemiBold)
                Muted(listOf(m.title.ifBlank { "No job title yet" }, if (m.admin) "Admin" else "").filter { it.isNotBlank() }.joinToString(" · "))
                Muted(m.email)
            }
        }
        item { Muted("Tap a name to change the job title or admin rights. Admins can manage staff and see the access log; everyone keeps every other ability.") }
        if (former.isNotEmpty()) {
            item { SectionTitle("Access removed (${former.size})") }
            items(former, key = { it.uid }) { m ->
                InfoCard {
                    Text(m.name, fontWeight = FontWeight.SemiBold)
                    Muted(listOf(m.title, m.email, if (m.updatedBy.isNotBlank()) "removed by ${m.updatedBy}" else "").filter { it.isNotBlank() }.joinToString(" · "))
                    OutlinedButton(enabled = !busy, onClick = { team.changeStaff(m, role = "STAFF", detail = "staff access restored") }) { Text("Restore access") }
                }
            }
        }
        item { ErrorLine(team) }
    }

    editing?.let { m0 ->
        val m = all.firstOrNull { it.uid == m0.uid } ?: m0
        val self = m.uid == me?.uid
        var confirmRemove by remember(m.uid) { mutableStateOf(false) }
        AlertDialog(
            onDismissRequest = { editing = null },
            title = { Text(m.name) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text("Job title", style = MaterialTheme.typography.labelLarge)
                    TitleChips(m.staffRole) { key -> if (key != m.staffRole) team.changeStaff(m, staffRole = key, detail = "job title ${StaffRoles.label(key)}") }
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text("Admin rights")
                            Muted(if (self) "You can't remove your own admin rights." else "Can manage staff and see the access log.")
                        }
                        Switch(checked = m.admin, enabled = !self && !busy, onCheckedChange = { on ->
                            team.changeStaff(m, admin = on, detail = if (on) "admin rights given" else "admin rights removed")
                        })
                    }
                    if (!self) {
                        if (!confirmRemove) TextButton(onClick = { confirmRemove = true }) { Text("Remove staff access") }
                        else {
                            Muted("${m.name} will no longer see patients. You can restore it later.")
                            Button(enabled = !busy, onClick = {
                                team.changeStaff(m, role = "FORMER_STAFF", detail = "staff access removed") { editing = null }
                            }) { Text("Yes, remove access") }
                        }
                    }
                }
            },
            confirmButton = { TextButton(onClick = { editing = null }) { Text("Done") } },
        )
    }
}

/**
 * Add a new colleague in one step: name, email, job title and a starting password. Makes their login and gives staff
 * access together; they choose their own password the first time they sign in.
 */
@Composable
private fun AddStaffCard(team: TeamViewModel, busy: Boolean) {
    var name by remember { mutableStateOf("") }
    var email by remember { mutableStateOf("") }
    var title by remember { mutableStateOf("") }
    var password by remember { mutableStateOf(Passwords.starting()) }
    var exists by remember { mutableStateOf<Pair<String, String>?>(null) }
    var made by remember { mutableStateOf<Triple<StaffMember, String, String>?>(null) }
    val clipboard = LocalClipboardManager.current
    val hint = Passwords.hint(password, email)
    val emailOk = Regex("^[^\\s@]+@[^\\s@]+$").matches(email.trim())
    InfoCard {
        Text("Add new staff", style = MaterialTheme.typography.titleMedium)
        OutlinedTextField(name, { name = it; made = null }, label = { Text("Full name") }, singleLine = true, modifier = Modifier.fillMaxWidth())
        OutlinedTextField(
            email, { email = it; exists = null; made = null }, label = { Text("Email (they sign in with this)") },
            singleLine = true, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email), modifier = Modifier.fillMaxWidth(),
        )
        Text("Job title", style = MaterialTheme.typography.labelLarge)
        TitleChips(title) { title = it }
        OutlinedTextField(
            password, { password = it }, label = { Text("Starting password") }, singleLine = true,
            supportingText = { Text(hint ?: "They must change it when they first sign in.") }, isError = hint != null,
            modifier = Modifier.fillMaxWidth(),
        )
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Button(enabled = !busy && name.isNotBlank() && emailOk && title.isNotBlank() && hint == null, onClick = {
                val n = name.trim(); val e = email.trim().lowercase(); val t = title; val pw = password
                team.createStaff(n, e, t, pw, onExists = { exists = it to t }) { m ->
                    made = Triple(m, e, pw)
                    name = ""; email = ""; title = ""; password = Passwords.starting()
                }
            }) { Text("Add staff member") }
            OutlinedButton(onClick = { password = Passwords.starting() }) { Text("New password") }
        }
        Muted("This makes their login and gives staff access in one step. Give them the email and starting password in person.")
        made?.let { (m, e, pw) ->
            InfoCard {
                Text("${m.name} is added as ${m.title}.", fontWeight = FontWeight.SemiBold)
                Text("Email: $e")
                Text("Starting password: $pw", fontWeight = FontWeight.SemiBold)
                Muted("Write these down for them now; the password isn't shown again. They sign in to the Staff app or the dashboard.")
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedButton(onClick = {
                        clipboard.setText(AnnotatedString("NMConnect staff sign-in\nEmail: $e\nStarting password: $pw\nYou will be asked to choose your own password when you first sign in."))
                    }) { Text("Copy") }
                    TextButton(onClick = { made = null }) { Text("Done") }
                }
            }
        }
        exists?.let { (e, _) ->
            Muted("$e already has an NMConnect login (perhaps they signed up as a patient). Their password stays theirs: give it staff access below.")
        }
        ExistingAccount(team, busy, exists)
    }
}

/** Gives staff access to a login that already exists (for example someone who signed up in the patient app). */
@Composable
private fun ExistingAccount(team: TeamViewModel, busy: Boolean, preset: Pair<String, String>?) {
    var open by remember { mutableStateOf(false) }
    var email by remember { mutableStateOf("") }
    var searched by remember { mutableStateOf(false) }
    var found by remember { mutableStateOf<StaffMember?>(null) }
    var title by remember { mutableStateOf("") }
    androidx.compose.runtime.LaunchedEffect(preset) {
        preset?.let { (e, t) ->
            open = true; email = e
            team.findByEmail(e) { found = it; searched = true; title = it?.staffRole?.ifBlank { t } ?: t }
        }
    }
    if (!open) {
        TextButton(onClick = { open = true }) { Text("They already have an NMConnect login? Give it staff access") }
        return
    }
    Text("Give staff access to an existing login", fontWeight = FontWeight.SemiBold)
    OutlinedTextField(
        email, { email = it; searched = false; found = null }, label = { Text("Their email") },
        singleLine = true, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email), modifier = Modifier.fillMaxWidth(),
    )
    OutlinedButton(enabled = !busy && email.isNotBlank(), onClick = {
        team.findByEmail(email) { found = it; searched = true; title = it?.staffRole.orEmpty() }
    }) { Text("Find") }
    val f = found
    when {
        !searched -> {}
        f == null -> Muted("No login with that email. Use the Add staff member form above instead.")
        f.role == "STAFF" -> Muted("${f.name} is already on the staff${if (f.title.isNotBlank()) " (${f.title})" else ""}.")
        else -> {
            Text(f.name.ifBlank { f.email }, fontWeight = FontWeight.SemiBold)
            Muted(if (f.role == "FORMER_STAFF") "Staff access was removed earlier" else "Patient account")
            Text("Job title", style = MaterialTheme.typography.labelLarge)
            TitleChips(title) { title = it }
            Button(enabled = !busy && title.isNotBlank(), onClick = {
                team.changeStaff(f, role = "STAFF", staffRole = title, detail = "staff access given as ${StaffRoles.label(title)}") {
                    email = ""; searched = false; found = null; title = ""
                }
            }) { Text("Give staff access") }
        }
    }
}
