package com.nmconnect.data

import com.google.firebase.firestore.DocumentSnapshot
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.tasks.await

/*
 * Staff-only teamwork: notes on a patient's appointment (planned or still waiting), and a team board
 * of announcements and questions with comments under each. Staff can tag colleagues with @Name;
 * each tagged colleague gets a notification. Patients never see any of this (see firestore.rules).
 *
 * Firestore: staffNotes/{id}, teamPosts/{id}, teamPosts/{id}/comments/{id}.
 * Schema: /mnt/project-files/schema/firestore-schema-round7.md
 */

/**
 * A staff login. [staffRole] is the job title key (StaffRoles); [role] is "STAFF", or "FORMER_STAFF" when an Admin
 * removed the access (only in [TeamStore.allStaff]).
 */
data class StaffMember(
    val uid: String,
    val name: String,
    val staffRole: String = "",
    val email: String = "",
    val role: String = "STAFF",
    val admin: Boolean = false,
    val updatedBy: String = "",
    /** Still has the starting password, i.e. has never signed in (users/{uid}.mustChangePassword). */
    val neverSignedIn: Boolean = false,
) {
    val first: String get() = name.trim().ifBlank { "Colleague" }
    val title: String get() = StaffRoles.label(staffRole)

    /**
     * Why an Admin can't delete this entry, or "" when they can. Delete is only for entries made by mistake (usually a
     * wrong email): never signed in, not an Admin, not yourself. The database rules check the same.
     */
    fun deleteBlock(myUid: String): String = when {
        uid == myUid -> "You can't delete your own staff entry."
        role != "STAFF" && role != "FORMER_STAFF" -> "Only staff entries can be deleted here."
        admin -> "Take away their Admin rights first."
        !neverSignedIn -> "They have already signed in, so their entry is kept. Use Remove access instead."
        else -> ""
    }
}

/** A staff note on one appointment. */
data class StaffNote(
    val id: String = "",
    val appointmentId: String = "",
    val personId: String = "",
    val patientName: String = "",
    /** e.g. "Bone scan (whole body) · not planned yet". */
    val about: String = "",
    val text: String = "",
    val authorUid: String = "",
    val authorName: String = "",
    val mentions: List<String> = emptyList(),
    val createdAt: Long = 0L,
)

enum class PostKind(val label: String, val verb: String) {
    ANNOUNCEMENT("Announcement", "announced"),
    QUESTION("Question", "asked"),
}

data class TeamPost(
    val id: String = "",
    val kind: PostKind = PostKind.ANNOUNCEMENT,
    val text: String = "",
    val authorUid: String = "",
    val authorName: String = "",
    val mentions: List<String> = emptyList(),
    val createdAt: Long = 0L,
    val lastActivityAt: Long = 0L,
    val commentCount: Int = 0,
    /** Questions only: the person who asked marks it answered. */
    val answered: Boolean = false,
)

data class TeamComment(
    val id: String = "",
    val text: String = "",
    val authorUid: String = "",
    val authorName: String = "",
    val mentions: List<String> = emptyList(),
    val createdAt: Long = 0L,
)

/** Keeps only the tagged colleagues whose "@Name" is still in the text. */
fun keptMentions(text: String, tagged: List<StaffMember>): List<StaffMember> =
    tagged.distinctBy { it.uid }.filter { "@${it.name}" in text }

interface TeamStore {
    /** Everyone with a staff login, for @tagging. */
    fun staff(): Flow<List<StaffMember>>
    /** All staff notes, newest first (for counts and the "Patient notes" list). */
    fun notes(): Flow<List<StaffNote>>
    suspend fun addNote(me: UserProfile, appointment: Appointment, text: String, tagged: List<StaffMember>): Result<Unit>
    suspend fun deleteNote(note: StaffNote): Result<Unit>

    fun posts(): Flow<List<TeamPost>>
    fun comments(postId: String): Flow<List<TeamComment>>
    suspend fun addPost(me: UserProfile, kind: PostKind, text: String, tagged: List<StaffMember>): Result<Unit>
    suspend fun addComment(me: UserProfile, post: TeamPost, text: String, tagged: List<StaffMember>): Result<Unit>
    suspend fun setAnswered(post: TeamPost, answered: Boolean): Result<Unit>
    suspend fun deletePost(post: TeamPost): Result<Unit>

    // Staff management (Admin only; the database rules refuse anyone else).
    /** Staff and former staff (access removed), for the Admin's Staff & roles screen. */
    fun allStaff(): Flow<List<StaffMember>>
    /** Changes role ("STAFF" / "FORMER_STAFF"), job title or admin rights, and writes it in the access log. */
    suspend fun changeStaff(me: UserProfile, target: StaffMember, role: String? = null, staffRole: String? = null, admin: Boolean? = null, detail: String): Result<Unit>
    /**
     * Adds a new colleague in one step: makes their login with the starting [password] (without signing the Admin
     * out) and gives staff access with the job title. They must change the password at first sign-in.
     * Fails with [EmailInUse] when the email already has a login.
     */
    suspend fun createStaff(me: UserProfile, name: String, email: String, staffRole: String, password: String): Result<StaffMember>

    /**
     * Emails a current staff member (role STAFF, never a patient) a Firebase link to choose a new password, for when they
     * forgot it, and writes it in the access log. Their old password keeps working until they use the link.
     */
    suspend fun resetStaffPassword(me: UserProfile, target: StaffMember): Result<Unit>

    /**
     * Permanently deletes a staff entry made by mistake (see [StaffMember.deleteBlock]) and writes DELETE_STAFF in the
     * access log. Their unused Firebase login stays (an app can't delete another person's login) with no access.
     */
    suspend fun deleteStaff(me: UserProfile, target: StaffMember): Result<Unit>

    /** The email is already used by another NMConnect account (patient or staff): a different work email is needed. */
    class EmailInUse(val email: String) : Exception("$email already has an NMConnect login.")

    companion object {
        val instance: TeamStore by lazy {
            if (com.nmconnect.BuildConfig.USE_FIREBASE) FirebaseTeamStore() else DemoTeamStore()
        }

        /** Where a tag notification opens in the staff app. */
        fun noteLink(appointmentId: String) = "notes/$appointmentId"
        fun postLink(postId: String) = "post/$postId"

        fun mentionTitle(by: String, where: String) = "$by tagged you $where"
    }
}

private fun preview(text: String) = text.trim().replace(Regex("\\s+"), " ").let { if (it.length > 140) it.take(137) + "…" else it }

// ---------------- Firebase ----------------

class FirebaseTeamStore : TeamStore {
    private val db = FirebaseFirestore.getInstance()
    private fun col(name: String) = db.collection(name)
    private fun now() = System.currentTimeMillis()

    private fun <T : Any> listen(query: com.google.firebase.firestore.Query, mapper: (DocumentSnapshot) -> T): Flow<List<T>> = callbackFlow {
        val reg = query.addSnapshotListener { snap, err ->
            if (err != null) { trySend(emptyList()); return@addSnapshotListener }
            trySend(snap?.documents?.mapNotNull { runCatching { mapper(it) }.getOrNull() } ?: emptyList())
        }
        awaitClose { reg.remove() }
    }

    private fun DocumentSnapshot.toMember() = StaffMember(
        id, getString("name").orEmpty().ifBlank { getString("email").orEmpty().substringBefore("@") }, getString("staffRole").orEmpty(),
        getString("email").orEmpty(), getString("role").orEmpty(), getBoolean("admin") == true, getString("staffUpdatedBy").orEmpty(),
        getBoolean("mustChangePassword") == true,
    )

    override fun staff() = listen(col("users").whereEqualTo("role", Role.STAFF.name)) { it.toMember() }
        .map { l -> l.sortedBy { it.name.lowercase() } }

    override fun allStaff() = listen(col("users").whereIn("role", listOf("STAFF", "FORMER_STAFF"))) { it.toMember() }
        .map { l -> l.sortedBy { it.name.lowercase() } }

    override suspend fun changeStaff(me: UserProfile, target: StaffMember, role: String?, staffRole: String?, admin: Boolean?, detail: String) = runCatching {
        val data = mutableMapOf<String, Any>("staffUpdatedAt" to now(), "staffUpdatedBy" to me.name)
        role?.let { data["role"] = it }
        staffRole?.let { data["staffRole"] = it }
        admin?.let { data["admin"] = it }
        if (role == "FORMER_STAFF") data["admin"] = false
        col("users").document(target.uid).update(data).await()
        runCatching {
            col("auditLog").add(
                mapOf("action" to "STAFF_CHANGE", "byUid" to me.uid, "byName" to me.name, "at" to FieldValue.serverTimestamp(), "detail" to "${target.name}: $detail")
            ).await()
        }
        Unit
    }

    override suspend fun createStaff(me: UserProfile, name: String, email: String, staffRole: String, password: String) = runCatching {
        val e = email.trim().lowercase()
        // A second, throw-away Firebase app makes the new login, so this phone stays signed in as the Admin.
        val main = com.google.firebase.FirebaseApp.getInstance()
        val helper = com.google.firebase.FirebaseApp.initializeApp(main.applicationContext, main.options, "add-staff-${now()}")
        try {
            val helperAuth = com.google.firebase.auth.FirebaseAuth.getInstance(helper)
            val user = try {
                helperAuth.createUserWithEmailAndPassword(e, password).await().user!!
            } catch (x: com.google.firebase.auth.FirebaseAuthUserCollisionException) {
                throw TeamStore.EmailInUse(e)
            }
            val t = now()
            val record = mapOf(
                "uid" to user.uid, "name" to name.trim(), "email" to e, "phone" to "", "role" to "STAFF", "hospitalId" to "",
                "staffRole" to staffRole, "admin" to false, "mustChangePassword" to true,
                "createdAt" to t, "createdBy" to me.name, "staffUpdatedAt" to t, "staffUpdatedBy" to me.name,
            )
            try {
                // Written as the Admin (main app); the database rules allow this only for an Admin.
                col("users").document(user.uid).set(record).await()
            } catch (x: Exception) {
                runCatching { user.delete().await() } // don't leave a login without staff access behind
                throw x
            }
            helperAuth.signOut()
            runCatching {
                col("auditLog").add(
                    mapOf("action" to "STAFF_CHANGE", "byUid" to me.uid, "byName" to me.name, "at" to FieldValue.serverTimestamp(),
                        "detail" to "${name.trim()}: new staff account made ($e) as ${StaffRoles.label(staffRole)}")
                ).await()
            }
            StaffMember(user.uid, name.trim(), staffRole, e)
        } finally {
            runCatching { helper.delete() }
        }
    }

    override suspend fun resetStaffPassword(me: UserProfile, target: StaffMember) = runCatching {
        val e = target.email.trim().lowercase()
        require(target.role == "STAFF" && e.isNotBlank()) { "A reset email can only be sent to a current staff login." }
        com.google.firebase.auth.FirebaseAuth.getInstance().sendPasswordResetEmail(e).await()
        runCatching {
            col("auditLog").add(
                mapOf("action" to "STAFF_CHANGE", "byUid" to me.uid, "byName" to me.name, "at" to FieldValue.serverTimestamp(),
                    "detail" to "${target.name}: password reset email sent ($e)")
            ).await()
        }
        Unit
    }

    override suspend fun deleteStaff(me: UserProfile, target: StaffMember) = runCatching {
        target.deleteBlock(me.uid).takeIf { it.isNotEmpty() }?.let { throw IllegalStateException(it) }
        col("users").document(target.uid).delete().await()
        runCatching {
            col("auditLog").add(
                mapOf("action" to "DELETE_STAFF", "byUid" to me.uid, "byName" to me.name, "at" to FieldValue.serverTimestamp(),
                    "detail" to "${target.name}: staff entry deleted (${target.email.trim().lowercase()}), never signed in")
            ).await()
        }
        Unit
    }

    override fun notes() = listen(col("staffNotes")) { it.toNote() }.map { l -> l.sortedByDescending { it.createdAt } }

    /** Tells each tagged colleague (not yourself) through the notifications collection. */
    private suspend fun tell(me: UserProfile, tagged: List<StaffMember>, title: String, body: String, link: String) {
        tagged.filter { it.uid != me.uid }.forEach { m ->
            val ref = col("notifications").document()
            ref.set(mapOf("userId" to m.uid, "title" to title, "body" to body, "createdAt" to now(), "read" to false, "link" to link)).await()
        }
    }

    override suspend fun addNote(me: UserProfile, appointment: Appointment, text: String, tagged: List<StaffMember>) = runCatching {
        val keep = keptMentions(text, tagged)
        val ref = col("staffNotes").document()
        val about = appointment.type.label + " · " + if (appointment.isPlanned) Dates.dateTime(appointment.dateTime) else "not planned yet"
        ref.set(
            mapOf(
                "appointmentId" to appointment.id, "personId" to appointment.personId, "patientName" to appointment.patientName,
                "about" to about, "text" to text.trim(), "authorUid" to me.uid, "authorName" to me.name,
                "mentions" to keep.map { it.uid }, "createdAt" to now(),
            )
        ).await()
        tell(me, keep, TeamStore.mentionTitle(me.name, "on ${appointment.patientName}"), preview(text), TeamStore.noteLink(appointment.id))
    }

    override suspend fun deleteNote(note: StaffNote) = runCatching { col("staffNotes").document(note.id).delete().await(); Unit }

    override fun posts() = listen(col("teamPosts")) { it.toPost() }.map { l -> l.sortedByDescending { maxOf(it.lastActivityAt, it.createdAt) } }

    override fun comments(postId: String) =
        listen(col("teamPosts").document(postId).collection("comments")) { it.toComment() }.map { l -> l.sortedBy { it.createdAt } }

    override suspend fun addPost(me: UserProfile, kind: PostKind, text: String, tagged: List<StaffMember>) = runCatching {
        val keep = keptMentions(text, tagged)
        val ref = col("teamPosts").document()
        val t = now()
        ref.set(
            mapOf(
                "kind" to kind.name, "text" to text.trim(), "authorUid" to me.uid, "authorName" to me.name,
                "mentions" to keep.map { it.uid }, "createdAt" to t, "lastActivityAt" to t, "commentCount" to 0, "answered" to false,
            )
        ).await()
        tell(me, keep, TeamStore.mentionTitle(me.name, "in a ${kind.label.lowercase()}"), preview(text), TeamStore.postLink(ref.id))
    }

    override suspend fun addComment(me: UserProfile, post: TeamPost, text: String, tagged: List<StaffMember>) = runCatching {
        val keep = keptMentions(text, tagged)
        val postRef = col("teamPosts").document(post.id)
        val t = now()
        postRef.collection("comments").document().set(
            mapOf("text" to text.trim(), "authorUid" to me.uid, "authorName" to me.name, "mentions" to keep.map { it.uid }, "createdAt" to t)
        ).await()
        postRef.update(mapOf("commentCount" to FieldValue.increment(1), "lastActivityAt" to t)).await()
        tell(me, keep, TeamStore.mentionTitle(me.name, "in a comment"), preview(text), TeamStore.postLink(post.id))
        // The person who posted hears about new comments, unless they were tagged already or wrote it.
        if (post.authorUid != me.uid && keep.none { it.uid == post.authorUid }) {
            tell(me, listOf(StaffMember(post.authorUid, post.authorName)), "${me.name} commented on your ${post.kind.label.lowercase()}", preview(text), TeamStore.postLink(post.id))
        }
    }

    override suspend fun setAnswered(post: TeamPost, answered: Boolean) = runCatching {
        col("teamPosts").document(post.id).update("answered", answered).await(); Unit
    }

    override suspend fun deletePost(post: TeamPost) = runCatching { col("teamPosts").document(post.id).delete().await(); Unit }
}

@Suppress("UNCHECKED_CAST")
private fun DocumentSnapshot.strings(key: String): List<String> = (get(key) as? List<Any?>)?.mapNotNull { it as? String } ?: emptyList()
private fun DocumentSnapshot.s(key: String) = getString(key).orEmpty()
private fun DocumentSnapshot.l(key: String) = getLong(key) ?: 0L

private fun DocumentSnapshot.toNote() = StaffNote(
    id, s("appointmentId"), s("personId"), s("patientName"), s("about"), s("text"), s("authorUid"), s("authorName"), strings("mentions"), l("createdAt"),
)
private fun DocumentSnapshot.toPost() = TeamPost(
    id, runCatching { PostKind.valueOf(s("kind")) }.getOrDefault(PostKind.ANNOUNCEMENT), s("text"), s("authorUid"), s("authorName"),
    strings("mentions"), l("createdAt"), l("lastActivityAt"), l("commentCount").toInt(), getBoolean("answered") ?: false,
)
private fun DocumentSnapshot.toComment() = TeamComment(id, s("text"), s("authorUid"), s("authorName"), strings("mentions"), l("createdAt"))

// ---------------- Demo (sample data in memory) ----------------

class DemoTeamStore : TeamStore {
    private val now = System.currentTimeMillis()
    private val hour = 3_600_000L
    private val staffList = MutableStateFlow(
        listOf(
            StaffMember("s1", "Dr. K. Rao", "DOCTOR", "staff@demo", admin = true), StaffMember("s2", "Dr. S. Iyer", "DOCTOR", "iyer@demo"),
            StaffMember("s3", "Sr. Mary Thomas", "NURSING_OFFICER", "mary@demo"), StaffMember("s4", "Arun Kumar", "TECHNOLOGIST", "arun@demo"),
            StaffMember("s5", "Priya", "RECEPTION", "priya@demo"), StaffMember("s6", "Ravi Menon", "TECHNOLOGIST", "ravi@demo", role = "FORMER_STAFF"),
            // Made with a mistyped email and never signed in, so the Admin can delete it.
            StaffMember("s8", "Anil Joseph", "TECHNOLOGIST", "anil.joseph@gmial.com", neverSignedIn = true),
        )
    )
    private val noteList = MutableStateFlow(
        listOf(
            StaffNote("n1", "a10", "pp2", "Rahul Menon", "Bone scan (whole body) · not planned yet",
                "Surgery is on Monday. @Arun Kumar can we fit him in on Friday morning?", "s2", "Dr. S. Iyer", listOf("s4"), now - 3 * hour),
        )
    )
    private val postList = MutableStateFlow(
        listOf(
            TeamPost("t1", PostKind.ANNOUNCEMENT, "Gamma camera service visit on Thursday, 9 to 11 AM. Please don't plan gamma scans in that window.",
                "s1", "Dr. K. Rao", emptyList(), now - 26 * hour, now - 20 * hour, 1),
            TeamPost("t2", PostKind.QUESTION, "Has the new batch of Tc-99m generator arrived? @Sr. Mary Thomas",
                "s4", "Arun Kumar", listOf("s3"), now - 5 * hour, now - 5 * hour, 0),
        )
    )
    private val commentMap = MutableStateFlow(
        mapOf("t1" to listOf(TeamComment("c1", "Noted. I'll move Thursday's thyroid scans to Friday.", "s5", "Priya", emptyList(), now - 20 * hour)))
    )
    private var seq = 0
    private fun id() = "demo${++seq}"

    override fun staff(): Flow<List<StaffMember>> = staffList.map { l -> l.filter { it.role == "STAFF" } }
    override fun allStaff(): Flow<List<StaffMember>> = staffList

    override suspend fun changeStaff(me: UserProfile, target: StaffMember, role: String?, staffRole: String?, admin: Boolean?, detail: String) = runCatching {
        val known = staffList.value.any { it.uid == target.uid }
        val base = if (known) staffList.value else staffList.value + target
        staffList.value = base.map {
            if (it.uid != target.uid) it else it.copy(
                role = role ?: it.role, staffRole = staffRole ?: it.staffRole,
                admin = if (role == "FORMER_STAFF") false else admin ?: it.admin, updatedBy = me.name,
            )
        }.sortedBy { it.name.lowercase() }
    }
    override suspend fun createStaff(me: UserProfile, name: String, email: String, staffRole: String, password: String) = runCatching {
        val e = email.trim().lowercase()
        if (staffList.value.any { it.email.equals(e, ignoreCase = true) } || e == "patient@demo") throw TeamStore.EmailInUse(e)
        val m = StaffMember(id(), name.trim(), staffRole, e, updatedBy = me.name)
        staffList.value = (staffList.value + m).sortedBy { it.name.lowercase() }
        m
    }

    override suspend fun resetStaffPassword(me: UserProfile, target: StaffMember) = runCatching {
        require(target.role == "STAFF" && target.email.isNotBlank()) { "A reset email can only be sent to a current staff login." }
    }

    override suspend fun deleteStaff(me: UserProfile, target: StaffMember) = runCatching {
        target.deleteBlock(me.uid).takeIf { it.isNotEmpty() }?.let { throw IllegalStateException(it) }
        staffList.value = staffList.value.filter { it.uid != target.uid }
    }

    override fun notes(): Flow<List<StaffNote>> = noteList.map { l -> l.sortedByDescending { it.createdAt } }

    override suspend fun addNote(me: UserProfile, appointment: Appointment, text: String, tagged: List<StaffMember>) = runCatching {
        val about = appointment.type.label + " · " + if (appointment.isPlanned) Dates.dateTime(appointment.dateTime) else "not planned yet"
        noteList.value = noteList.value + StaffNote(id(), appointment.id, appointment.personId, appointment.patientName, about, text.trim(),
            me.uid, me.name, keptMentions(text, tagged).map { it.uid }, System.currentTimeMillis())
    }

    override suspend fun deleteNote(note: StaffNote) = runCatching { noteList.value = noteList.value.filter { it.id != note.id } }

    override fun posts(): Flow<List<TeamPost>> = postList.map { l -> l.sortedByDescending { maxOf(it.lastActivityAt, it.createdAt) } }
    override fun comments(postId: String): Flow<List<TeamComment>> = commentMap.map { it[postId].orEmpty().sortedBy { c -> c.createdAt } }

    override suspend fun addPost(me: UserProfile, kind: PostKind, text: String, tagged: List<StaffMember>) = runCatching {
        val t = System.currentTimeMillis()
        postList.value = postList.value + TeamPost(id(), kind, text.trim(), me.uid, me.name, keptMentions(text, tagged).map { it.uid }, t, t, 0)
    }

    override suspend fun addComment(me: UserProfile, post: TeamPost, text: String, tagged: List<StaffMember>) = runCatching {
        val t = System.currentTimeMillis()
        val c = TeamComment(id(), text.trim(), me.uid, me.name, keptMentions(text, tagged).map { it.uid }, t)
        commentMap.value = commentMap.value + (post.id to (commentMap.value[post.id].orEmpty() + c))
        postList.value = postList.value.map { if (it.id == post.id) it.copy(commentCount = it.commentCount + 1, lastActivityAt = t) else it }
    }

    override suspend fun setAnswered(post: TeamPost, answered: Boolean) = runCatching {
        postList.value = postList.value.map { if (it.id == post.id) it.copy(answered = answered) else it }
    }

    override suspend fun deletePost(post: TeamPost) = runCatching { postList.value = postList.value.filter { it.id != post.id } }
}
