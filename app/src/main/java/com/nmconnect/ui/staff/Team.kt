package com.nmconnect.ui.staff

import android.app.Application
import android.content.Context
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
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AlternateEmail
import androidx.compose.material3.Button
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextRange
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.TextFieldValue
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.NavHostController
import com.nmconnect.NMConnectApp
import com.nmconnect.data.Appointment
import com.nmconnect.data.Dates
import com.nmconnect.data.PostKind
import com.nmconnect.data.Role
import com.nmconnect.data.StaffMember
import com.nmconnect.data.StaffNote
import com.nmconnect.data.StaffRoles
import com.nmconnect.data.TeamPost
import com.nmconnect.data.TeamStore
import com.nmconnect.data.keptMentions
import com.nmconnect.ui.AppViewModel
import com.nmconnect.ui.common.InfoCard
import com.nmconnect.ui.common.Muted
import com.nmconnect.ui.common.SectionTitle
import com.nmconnect.ui.common.StatusChip
import com.nmconnect.ui.common.emptyState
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
 * Staff teamwork screens: notes on a patient's appointment with @tags, and the team board
 * (announcements and questions, with comments under each). Staff only.
 */

@OptIn(ExperimentalCoroutinesApi::class)
class TeamViewModel(app: Application) : AndroidViewModel(app) {
    private val store = TeamStore.instance
    val user = NMConnectApp.repository.currentUser

    private fun <T> staffOnly(source: () -> Flow<List<T>>): StateFlow<List<T>> =
        user.flatMapLatest { u -> if (u?.role == Role.STAFF) source() else flowOf(emptyList()) }
            .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), emptyList())

    val staff = staffOnly { store.staff() }
    val notes = staffOnly { store.notes() }
    val posts = staffOnly { store.posts() }
    fun comments(postId: String) = store.comments(postId)

    private val prefs = app.getSharedPreferences("team_seen", Context.MODE_PRIVATE)
    private val _boardSeen = MutableStateFlow(prefs.getLong("board", 0L))
    val boardSeen = _boardSeen.asStateFlow()
    private val _notesSeen = MutableStateFlow(prefs.getLong("notes", 0L))
    val notesSeen = _notesSeen.asStateFlow()
    fun markBoardSeen() { val t = System.currentTimeMillis(); _boardSeen.value = t; prefs.edit().putLong("board", t).apply() }
    fun markNotesSeen() { val t = System.currentTimeMillis(); _notesSeen.value = t; prefs.edit().putLong("notes", t).apply() }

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
    fun addNote(a: Appointment, text: String, tagged: List<StaffMember>, onDone: () -> Unit) =
        me()?.let { u -> act(onDone) { store.addNote(u, a, text, tagged) } }
    fun deleteNote(n: StaffNote) = act { store.deleteNote(n) }
    fun addPost(kind: PostKind, text: String, tagged: List<StaffMember>, onDone: () -> Unit) =
        me()?.let { u -> act(onDone) { store.addPost(u, kind, text, tagged) } }
    fun addComment(p: TeamPost, text: String, tagged: List<StaffMember>, onDone: () -> Unit) =
        me()?.let { u -> act(onDone) { store.addComment(u, p, text, tagged) } }
    fun setAnswered(p: TeamPost, answered: Boolean) = act { store.setAnswered(p, answered) }
    fun deletePost(p: TeamPost, onDone: () -> Unit) = act(onDone) { store.deletePost(p) }

    // Staff & roles (Admin only).
    val allStaff = staffOnly { store.allStaff() }
    fun changeStaff(target: StaffMember, role: String? = null, staffRole: String? = null, admin: Boolean? = null, detail: String, onDone: () -> Unit = {}) =
        me()?.let { u -> act(onDone) { store.changeStaff(u, target, role, staffRole, admin, detail) } }
    fun resetStaffPassword(target: StaffMember, onDone: () -> Unit) =
        me()?.let { u -> act(onDone) { store.resetStaffPassword(u, target) } }
    fun deleteStaff(target: StaffMember, onDone: () -> Unit) =
        me()?.let { u -> act(onDone) { store.deleteStaff(u, target) } }
    /** [onDone] gets the new colleague; when the email is already used by any account, [onExists] runs instead. */
    fun createStaff(name: String, email: String, staffRole: String, password: String, onExists: (String) -> Unit, onDone: (StaffMember) -> Unit) =
        me()?.let { u ->
            act {
                store.createStaff(u, name, email, staffRole, password)
                    .onSuccess(onDone)
                    .recoverCatching { if (it is TeamStore.EmailInUse) { onExists(it.email); null } else throw it }
            }
        }
}

/** Provided by StaffApp, so any staff card can show a "Staff notes" button. */
val LocalTeam = staticCompositionLocalOf<TeamViewModel?> { null }
val LocalStaffNav = staticCompositionLocalOf<NavHostController?> { null }

/** "Staff notes (2)" button for any appointment card (planned or still waiting). */
@Composable
fun NotesButton(a: Appointment, icon: Boolean = false, hideIfNone: Boolean = false) {
    val team = LocalTeam.current ?: return
    val nav = LocalStaffNav.current ?: return
    val notes by team.notes.collectAsStateWithLifecycle()
    val n = notes.count { it.appointmentId == a.id }
    if (hideIfNone && n == 0) return
    if (icon) {
        val last = notes.filter { it.appointmentId == a.id }.maxByOrNull { it.createdAt }
        SymButton(Syms.note, if (last == null) "Add a staff note" else "$n staff note${if (n == 1) "" else "s"}. Last: ${last.authorName}: ${last.text}", n) {
            nav.navigate("notes/${a.id}")
        }
        return
    }
    RowAction(if (n == 0) "Add staff note" else "Staff notes ($n)") { nav.navigate("notes/${a.id}") }
}

/** Shows "@Name" tags in bold, in the theme colour. */
@Composable
fun MentionText(text: String, staff: List<StaffMember>, modifier: Modifier = Modifier) {
    val names = staff.map { "@" + it.name }.filter { it.length > 1 }.sortedByDescending { it.length }
    val color = MaterialTheme.colorScheme.primary
    val annotated = buildAnnotatedString {
        var i = 0
        while (i < text.length) {
            val hit = if (text[i] == '@') names.firstOrNull { text.startsWith(it, i) } else null
            if (hit != null) {
                withStyle(SpanStyle(color = color, fontWeight = FontWeight.SemiBold)) { append(hit) }
                i += hit.length
            } else { append(text[i]); i++ }
        }
    }
    Text(annotated, style = MaterialTheme.typography.bodyLarge, modifier = modifier)
}

/**
 * A text box where typing "@" suggests colleagues to tag. Tapping a name puts "@Name" in the text;
 * removing it from the text removes the tag.
 */
@OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class)
@Composable
fun MentionComposer(
    team: TeamViewModel,
    label: String,
    button: String,
    busy: Boolean,
    onSend: (String, List<StaffMember>, () -> Unit) -> Unit,
) {
    val staff by team.staff.collectAsStateWithLifecycle()
    val me by team.user.collectAsStateWithLifecycle()
    var value by remember { mutableStateOf(TextFieldValue("")) }
    var tagged by remember { mutableStateOf(listOf<StaffMember>()) }
    val others = staff.filter { it.uid != me?.uid }

    // The "@query" just before the cursor, if any.
    val beforeCursor = value.text.take(value.selection.start)
    val at = beforeCursor.lastIndexOf('@')
    val query = if (at >= 0 && (at == 0 || beforeCursor[at - 1].isWhitespace())) beforeCursor.substring(at + 1) else null
    val suggestions = if (query == null || '\n' in query || query.length > 30) emptyList()
    else others.filter { it.name.contains(query.trim(), ignoreCase = true) && "@${it.name}" != beforeCursor.substring(at).trimEnd() }.take(6)

    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        OutlinedTextField(
            value, { value = it }, label = { Text(label) }, modifier = Modifier.fillMaxWidth(), minLines = 2,
            trailingIcon = {
                androidx.compose.material3.IconButton(onClick = {
                    val t = value.text
                    val pos = value.selection.start
                    val insert = if (pos > 0 && !t[pos - 1].isWhitespace()) " @" else "@"
                    value = TextFieldValue(t.substring(0, pos) + insert + t.substring(pos), TextRange(pos + insert.length))
                }) { Icon(Icons.Filled.AlternateEmail, "Tag a colleague") }
            },
        )
        if (suggestions.isNotEmpty()) {
            Muted("Tag a colleague:")
            androidx.compose.foundation.layout.FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                suggestions.forEach { m ->
                    FilterChip(selected = false, onClick = {
                        val t = value.text
                        val end = value.selection.start
                        val inserted = "@${m.name} "
                        value = TextFieldValue(t.substring(0, at) + inserted + t.substring(end), TextRange(at + inserted.length))
                        tagged = tagged + m
                    }, label = { Text(StaffRoles.withTitle(m.name, m.staffRole)) })
                }
            }
        } else if (query != null && others.isEmpty()) Muted("No other staff logins found yet.")
        val kept = keptMentions(value.text, tagged)
        if (kept.isNotEmpty()) Muted("We'll let ${kept.joinToString { it.name }} know.")
        Button(
            enabled = !busy && value.text.isNotBlank(),
            onClick = { onSend(value.text, kept) { value = TextFieldValue(""); tagged = emptyList() } },
            modifier = Modifier.fillMaxWidth(),
        ) { Text(button) }
    }
}

@Composable
internal fun ErrorLine(team: TeamViewModel) {
    val error by team.error.collectAsStateWithLifecycle()
    error?.let { Text(it, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodyMedium) }
}

/** A note or comment as a chat-style bubble: yours on the right, tinted. */
@Composable
private fun Bubble(mine: Boolean, author: String, authorUid: String, at: Long, text: String, staff: List<StaffMember>, onDelete: (() -> Unit)?) {
    val scheme = MaterialTheme.colorScheme
    Box(Modifier.fillMaxWidth(), contentAlignment = if (mine) Alignment.CenterEnd else Alignment.CenterStart) {
        Surface(
            color = if (mine) androidx.compose.ui.graphics.lerp(scheme.surfaceContainerLowest, scheme.primaryContainer, 0.8f) else scheme.surfaceContainerLowest,
            shape = RoundedCornerShape(16.dp),
            border = androidx.compose.foundation.BorderStroke(1.dp, scheme.outlineVariant),
            modifier = Modifier.widthIn(max = 340.dp),
        ) {
            Column(Modifier.padding(horizontal = 14.dp, vertical = 10.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(if (mine) "You" else listOf(author, StaffRoles.titleOf(staff, authorUid)).filter { it.isNotBlank() }.joinToString(" · "), style = MaterialTheme.typography.labelLarge, color = scheme.primary, fontWeight = FontWeight.SemiBold)
                MentionText(text, staff)
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Muted(Dates.dateTime(at))
                    if (onDelete != null) TextButton(onClick = onDelete) { Text("Delete") }
                }
            }
        }
    }
}

// ---------------- Notes on one appointment ----------------

@Composable
fun PatientNotesScreen(vm: AppViewModel, team: TeamViewModel, padding: PaddingValues, appointmentId: String) {
    val appts by vm.appointments.collectAsStateWithLifecycle()
    val notes by team.notes.collectAsStateWithLifecycle()
    val staff by team.staff.collectAsStateWithLifecycle()
    val me by team.user.collectAsStateWithLifecycle()
    val busy by team.busy.collectAsStateWithLifecycle()
    val a = appts.firstOrNull { it.id == appointmentId }
    val list = notes.filter { it.appointmentId == appointmentId }.sortedBy { it.createdAt }
    var confirmDelete by remember { mutableStateOf<StaffNote?>(null) }

    LazyColumn(Modifier.padding(padding), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        item {
            InfoCard(highlight = true) {
                if (a == null) Text(list.firstOrNull()?.patientName ?: "Loading…", fontWeight = FontWeight.SemiBold)
                else {
                    Text(a.patientName, style = MaterialTheme.typography.titleMedium)
                    Text(a.type.label + " · " + if (a.isPlanned) Dates.dateTime(a.dateTime) else "waiting to be planned")
                    StatusChip(a.status)
                }
                Muted("Only staff can see these notes. Type @ to tag a colleague; they'll get a notification.")
            }
        }
        emptyState(list.isEmpty(), "No notes yet. Add the first one below.")
        items(list, key = { it.id }) { n ->
            Bubble(n.authorUid == me?.uid, n.authorName, n.authorUid, n.createdAt, n.text, staff, if (n.authorUid == me?.uid) ({ confirmDelete = n }) else null)
        }
        if (a != null) item {
            InfoCard {
                MentionComposer(team, "Write a note", "Add note", busy) { text, tagged, clear -> team.addNote(a, text, tagged, clear) }
                ErrorLine(team)
            }
        }
    }
    confirmDelete?.let { n ->
        androidx.compose.material3.AlertDialog(
            onDismissRequest = { confirmDelete = null },
            title = { Text("Delete this note?") },
            confirmButton = { TextButton(onClick = { team.deleteNote(n); confirmDelete = null }) { Text("Delete") } },
            dismissButton = { TextButton(onClick = { confirmDelete = null }) { Text("Keep") } },
        )
    }
}

/** All staff notes, newest first; "Tagging me" shows only notes where you were tagged. */
@Composable
fun AllNotesScreen(team: TeamViewModel, nav: NavHostController, padding: PaddingValues) {
    val notes by team.notes.collectAsStateWithLifecycle()
    val staff by team.staff.collectAsStateWithLifecycle()
    val me by team.user.collectAsStateWithLifecycle()
    var onlyMine by rememberSaveable { mutableStateOf(false) }
    LaunchedEffect(Unit) { team.markNotesSeen() }
    val shown = notes.filter { !onlyMine || (me?.uid ?: "") in it.mentions }
    LazyColumn(Modifier.padding(padding), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        item { Muted("Notes staff have added on patients. Add one from any patient card (\"Add staff note\").") }
        item {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                FilterChip(selected = !onlyMine, onClick = { onlyMine = false }, label = { Text("All notes") })
                FilterChip(selected = onlyMine, onClick = { onlyMine = true }, label = { Text("Tagging me") })
            }
        }
        emptyState(shown.isEmpty(), if (onlyMine) "Nobody has tagged you in a note." else "No staff notes yet.")
        items(shown, key = { it.id }) { n ->
            InfoCard(onClick = { nav.navigate("notes/${n.appointmentId}") }) {
                Text(n.patientName, fontWeight = FontWeight.SemiBold)
                if (n.about.isNotBlank()) Muted(n.about)
                MentionText(n.text, staff)
                Muted(listOf(n.authorName, StaffRoles.titleOf(staff, n.authorUid), Dates.dateTime(n.createdAt)).filter { it.isNotBlank() }.joinToString(" · "))
            }
        }
    }
}

// ---------------- Team board ----------------

@Composable
fun TeamBoardScreen(team: TeamViewModel, nav: NavHostController, padding: PaddingValues) {
    val posts by team.posts.collectAsStateWithLifecycle()
    val staff by team.staff.collectAsStateWithLifecycle()
    val busy by team.busy.collectAsStateWithLifecycle()
    val seenAtOpen = remember { team.boardSeen.value }
    LaunchedEffect(Unit) { team.markBoardSeen() }
    var kind by rememberSaveable { mutableStateOf(PostKind.ANNOUNCEMENT) }
    var filter by rememberSaveable { mutableStateOf<PostKind?>(null) }
    val shown = posts.filter { filter == null || it.kind == filter }

    LazyColumn(Modifier.padding(padding), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        item {
            InfoCard {
                Text("Share with the team", style = MaterialTheme.typography.titleMedium)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    PostKind.entries.forEach { k -> FilterChip(selected = kind == k, onClick = { kind = k }, label = { Text(k.label) }) }
                }
                MentionComposer(
                    team,
                    if (kind == PostKind.QUESTION) "Your question for the team" else "Your announcement",
                    if (kind == PostKind.QUESTION) "Ask the team" else "Post to everyone",
                    busy,
                ) { text, tagged, clear -> team.addPost(kind, text, tagged, clear) }
                ErrorLine(team)
                Muted("Every staff member can see this and add comments. Please keep patient details to staff notes on the patient's card.")
            }
        }
        item {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                FilterChip(selected = filter == null, onClick = { filter = null }, label = { Text("All") })
                FilterChip(selected = filter == PostKind.ANNOUNCEMENT, onClick = { filter = PostKind.ANNOUNCEMENT }, label = { Text("Announcements") })
                FilterChip(selected = filter == PostKind.QUESTION, onClick = { filter = PostKind.QUESTION }, label = { Text("Questions") })
            }
        }
        emptyState(shown.isEmpty(), "Nothing on the board yet.")
        items(shown, key = { it.id }) { p ->
            val isNew = maxOf(p.lastActivityAt, p.createdAt) > seenAtOpen && p.authorUid != team.user.value?.uid
            InfoCard(highlight = isNew, onClick = { nav.navigate("post/${p.id}") }) { PostHeader(p, staff) }
        }
    }
}

@Composable
private fun PostHeader(p: TeamPost, staff: List<StaffMember>) {
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        KindTag(p)
        Column(Modifier.weight(1f)) {
            Text(p.authorName, fontWeight = FontWeight.SemiBold)
            StaffRoles.titleOf(staff, p.authorUid).takeIf { it.isNotBlank() }?.let { Muted(it) }
        }
    }
    MentionText(p.text, staff)
    Muted(Dates.dateTime(p.createdAt) + " · " + when (p.commentCount) { 0 -> "no comments yet"; 1 -> "1 comment"; else -> "${p.commentCount} comments" })
}

@Composable
private fun KindTag(p: TeamPost) {
    val scheme = MaterialTheme.colorScheme
    val (bg, fg) = when {
        p.kind == PostKind.QUESTION && p.answered -> scheme.secondaryContainer to scheme.onSecondaryContainer
        p.kind == PostKind.QUESTION -> scheme.tertiaryContainer to scheme.onTertiaryContainer
        else -> scheme.primaryContainer to scheme.onPrimaryContainer
    }
    Surface(color = bg, contentColor = fg, shape = RoundedCornerShape(50)) {
        Text(
            if (p.kind == PostKind.QUESTION && p.answered) "Answered ✓" else p.kind.label,
            style = MaterialTheme.typography.labelMedium, modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
        )
    }
}

@Composable
fun TeamPostScreen(team: TeamViewModel, nav: NavHostController, padding: PaddingValues, postId: String) {
    val posts by team.posts.collectAsStateWithLifecycle()
    val staff by team.staff.collectAsStateWithLifecycle()
    val me by team.user.collectAsStateWithLifecycle()
    val busy by team.busy.collectAsStateWithLifecycle()
    val comments by remember(postId) { team.comments(postId) }.collectAsState(initial = emptyList())
    val p = posts.firstOrNull { it.id == postId }
    var confirmDelete by remember { mutableStateOf(false) }

    LazyColumn(Modifier.padding(padding), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        if (p == null) { item { Muted("Loading… (it may have been removed)") }; return@LazyColumn }
        item {
            InfoCard(highlight = true) {
                PostHeader(p, staff)
                if (p.authorUid == me?.uid) Row {
                    if (p.kind == PostKind.QUESTION) TextButton(onClick = { team.setAnswered(p, !p.answered) }) {
                        Text(if (p.answered) "Mark as not answered" else "Mark as answered")
                    }
                    TextButton(onClick = { confirmDelete = true }) { Text("Delete") }
                }
            }
        }
        item { SectionTitle(if (comments.isEmpty()) "Comments" else "Comments (${comments.size})") }
        emptyState(comments.isEmpty(), if (p.kind == PostKind.QUESTION) "No answers yet." else "No comments yet.")
        items(comments, key = { it.id }) { c -> Bubble(c.authorUid == me?.uid, c.authorName, c.authorUid, c.createdAt, c.text, staff, null) }
        item {
            InfoCard {
                MentionComposer(team, if (p.kind == PostKind.QUESTION) "Your answer or comment" else "Write a comment", "Send", busy) { text, tagged, clear ->
                    team.addComment(p, text, tagged, clear)
                }
                ErrorLine(team)
            }
        }
    }
    if (confirmDelete && p != null) androidx.compose.material3.AlertDialog(
        onDismissRequest = { confirmDelete = false },
        title = { Text("Delete this ${p.kind.label.lowercase()}?") },
        text = { Text("It will be removed for everyone.") },
        confirmButton = { TextButton(onClick = { confirmDelete = false; team.deletePost(p) { nav.popBackStack() } }) { Text("Delete") } },
        dismissButton = { TextButton(onClick = { confirmDelete = false }) { Text("Keep") } },
    )
}
