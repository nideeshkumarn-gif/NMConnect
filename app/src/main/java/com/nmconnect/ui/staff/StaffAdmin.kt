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
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Shield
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
 * admin rights, remove or restore access. The database rules allow these changes only for an Admin.
 */

/**
 * Job title chips. "Other" opens a box to type their own title (e.g. Medical physicist); left empty it stays plain
 * "Other". With [live] (the add form) each key press is handed over; otherwise a Save button hands it over, so a saved
 * colleague isn't rewritten on every key.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun TitleChips(value: String, live: Boolean = false, onPick: (String) -> Unit) {
    val custom = value.isNotBlank() && !StaffRoles.isListed(value)
    val other = custom || value == "OTHER"
    var draft by remember { mutableStateOf(if (custom) value else "") }
    val typed = { t: String -> StaffRoles.cleanCustom(t).ifBlank { "OTHER" } }
    FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        StaffRoles.all.forEach { (key, label) ->
            val selected = if (key == "OTHER") other else value == key
            FilterChip(selected = selected, onClick = { if (key == "OTHER") onPick(typed(draft)) else onPick(key) },
                label = { Text(if (key == "OTHER") "Other (type a title)" else label) })
        }
    }
    if (other) {
        OutlinedTextField(
            value = draft, singleLine = true, modifier = Modifier.fillMaxWidth(),
            label = { Text("Their job title") }, placeholder = { Text("e.g. Medical physicist") },
            onValueChange = { t -> draft = t.take(StaffRoles.CUSTOM_MAX); if (live) onPick(typed(draft)) },
        )
        if (!live) TextButton(enabled = typed(draft) != value, onClick = { onPick(typed(draft)) }) { Text("Save title") }
    }
}

@Composable
fun StaffAdminScreen(team: TeamViewModel, padding: PaddingValues) {
    val me by team.user.collectAsStateWithLifecycle()
    val all by team.allStaff.collectAsStateWithLifecycle()
    val busy by team.busy.collectAsStateWithLifecycle()
    var editing by remember { mutableStateOf<StaffMember?>(null) }
    var deleting by remember { mutableStateOf<StaffMember?>(null) }
    var deletedNote by remember { mutableStateOf("") }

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
        itemsIndexed(active, key = { _, m -> m.uid }) { i, m ->
            ListLine(index = i, open = false, selected = false, onToggle = { editing = m }, trailing = { Text(" ▸", color = MaterialTheme.colorScheme.onSurfaceVariant) }) {
                Column(Modifier.weight(1f)) {
                    Hint(m.email) {
                        Text(m.name + if (m.uid == me?.uid) " (you)" else "", fontWeight = FontWeight.SemiBold, maxLines = 1,
                            overflow = androidx.compose.ui.text.style.TextOverflow.Ellipsis)
                    }
                    Muted(m.title.ifBlank { "No job title yet" })
                }
                if (m.admin) SymBadge(Icons.Filled.Shield, SymTone.INFO, "Admin: can manage staff and see the access log")
            }
        }
        item { Muted("Tap a name to change the job title or admin rights, or to email a password reset link. Admins can manage staff and see the access log; everyone keeps every other ability. Made an entry with a wrong email? Tap it and choose Delete entry (only for someone who has never signed in).") }
        if (deletedNote.isNotBlank()) item { InfoCard { Muted(deletedNote) } }
        if (former.isNotEmpty()) {
            item { SectionTitle("Access removed (${former.size})") }
            items(former, key = { it.uid }) { m ->
                InfoCard {
                    Text(m.name, fontWeight = FontWeight.SemiBold)
                    Muted(listOf(m.title, m.email, if (m.updatedBy.isNotBlank()) "removed by ${m.updatedBy}" else "").filter { it.isNotBlank() }.joinToString(" · "))
                    OutlinedButton(enabled = !busy, onClick = { team.changeStaff(m, role = "STAFF", detail = "staff access restored") }) { Text("Restore access") }
                    if (m.deleteBlock(me?.uid.orEmpty()).isEmpty()) TextButton(enabled = !busy, onClick = { deleting = m }) {
                        Text("Delete entry", color = MaterialTheme.colorScheme.error)
                    }
                }
            }
        }
        item { ErrorLine(team) }
    }

    editing?.let { m0 ->
        val m = all.firstOrNull { it.uid == m0.uid } ?: m0
        val self = m.uid == me?.uid
        var confirmRemove by remember(m.uid) { mutableStateOf(false) }
        var confirmReset by remember(m.uid) { mutableStateOf(false) }
        var resetSent by remember(m.uid) { mutableStateOf(false) }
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
                    if (m.email.isNotBlank()) {
                        when {
                            resetSent -> Muted("Password reset email sent to ${m.email}. Their current password keeps working until they use the link.")
                            !confirmReset -> TextButton(onClick = { confirmReset = true }) { Text("Reset password") }
                            else -> {
                                Muted("We'll email ${m.email} a link to choose a new password. If it doesn't arrive, ask them to check spam.")
                                Button(enabled = !busy, onClick = {
                                    team.resetStaffPassword(m) { resetSent = true; confirmReset = false }
                                }) { Text("Send reset email") }
                            }
                        }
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
                    if (m.deleteBlock(me?.uid.orEmpty()).isEmpty()) {
                        TextButton(onClick = { editing = null; deleting = m }) { Text("Delete entry (wrong email)", color = MaterialTheme.colorScheme.error) }
                    }
                }
            },
            confirmButton = { TextButton(onClick = { editing = null }) { Text("Done") } },
        )
    }

    deleting?.let { m ->
        AlertDialog(
            onDismissRequest = { deleting = null },
            title = { Text("Delete ${m.name}?") },
            text = {
                Muted("${m.email} has never signed in. The entry is removed from every staff list for good. To add this colleague again, use Add new staff with the right email.")
            },
            confirmButton = {
                Button(
                    enabled = !busy,
                    colors = androidx.compose.material3.ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.error),
                    onClick = {
                        team.deleteStaff(m) {
                            deleting = null
                            deletedNote = "${m.name} was deleted. The unused login for ${m.email} stays in Firebase Authentication with no access; delete it there only if you need to reuse that email."
                        }
                    },
                ) { Text("Delete entry") }
            },
            dismissButton = { TextButton(onClick = { deleting = null }) { Text("Cancel") } },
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
    var added by remember { mutableStateOf(0) } // starts the title picker afresh after each add
    var password by remember { mutableStateOf(Passwords.starting()) }
    var inUse by remember { mutableStateOf("") }
    var made by remember { mutableStateOf<Triple<StaffMember, String, String>?>(null) }
    var tried by remember { mutableStateOf(false) }
    val clipboard = LocalClipboardManager.current
    val hint = Passwords.hint(password, email)
    val emailOk = Regex("^[^\\s@]+@[^\\s@]+$").matches(email.trim())
    InfoCard {
        Text("Add new staff", style = MaterialTheme.typography.titleMedium)
        OutlinedTextField(name, { name = com.nmconnect.data.Names.titleCase(it); made = null }, label = { Text("Full name") }, singleLine = true, modifier = Modifier.fillMaxWidth(),
            isError = tried && name.isBlank())
        OutlinedTextField(
            email, { email = it; inUse = ""; made = null }, label = { Text("Email (they sign in with this)") },
            singleLine = true, isError = tried && !emailOk, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email), modifier = Modifier.fillMaxWidth(),
        )
        Text("Job title", style = MaterialTheme.typography.labelLarge)
        androidx.compose.runtime.key(added) { TitleChips(title, live = true) { title = it } }
        OutlinedTextField(
            password, { password = it }, label = { Text("Starting password") }, singleLine = true,
            supportingText = { Text(hint ?: "They must change it when they first sign in.") }, isError = hint != null,
            modifier = Modifier.fillMaxWidth(),
        )
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Button(enabled = !busy, onClick = {
                tried = true
                if (name.isBlank() || !emailOk || title.isBlank() || hint != null) return@Button
                tried = false
                val n = name.trim(); val e = email.trim().lowercase(); val t = title; val pw = password
                team.createStaff(n, e, t, pw, onExists = { inUse = it }) { m ->
                    made = Triple(m, e, pw)
                    name = ""; email = ""; title = ""; added++; password = Passwords.starting()
                }
            }) { Text("Add staff member") }
            OutlinedButton(onClick = { password = Passwords.starting() }) { Text("New password") }
        }
        if (tried && (name.isBlank() || !emailOk || title.isBlank())) Text(
            if (name.isBlank() || !emailOk) "Please fill in the boxes marked in red" + (if (title.isBlank()) " and choose a job title." else ".")
            else "Please choose a job title.",
            color = MaterialTheme.colorScheme.error,
        )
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
        if (inUse.isNotBlank()) {
            Text("$inUse is already in use by another NMConnect account, so it can't be used for a staff login. Please use a different work email for this colleague.",
                color = MaterialTheme.colorScheme.error)
        }
    }
}
