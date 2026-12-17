package com.nmconnect.data

import com.google.firebase.firestore.DocumentSnapshot
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.Query
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.tasks.await

/*
 * Notices to patients and patients' general questions (round 21). Same data as the web apps (web/src/desk.ts).
 *
 * patientNotices/{id}: staff post a notice every patient sees at the top of the app, e.g. "FDG PET-CT scans paused
 *   for now". Posting also sends every patient a notification (userId "", link "notice/<id>"). Staff end it later,
 *   optionally with an update ("FDG scans have restarted").
 * enquiries/{id} + enquiries/{id}/messages/{id}: a patient asks a general question; any staff member answers and the
 *   patient gets a notification (link "enquiry/<id>"). Status OPEN = waiting for the department, ANSWERED, CLOSED.
 * Who may read and write what is in firestore.rules (patientNotices, enquiries).
 */

const val DESK_TITLE_MAX = 120
const val DESK_TEXT_MAX = 2000

data class PatientNotice(
    val id: String = "",
    val title: String = "",
    val text: String = "",
    val createdAt: Long = 0L,
    val authorUid: String = "",
    val authorName: String = "",
    /** 0 while it shows to patients. */
    val endedAt: Long = 0L,
    val endedBy: String = "",
    val notificationId: String = "",
)

enum class EnquiryStatus(val forPatient: String) {
    OPEN("Waiting for the department"), ANSWERED("Answered"), CLOSED("Closed");

    companion object {
        fun of(s: String?) = entries.firstOrNull { it.name == s } ?: OPEN
    }
}

data class Enquiry(
    val id: String = "",
    /** The patient's app account. */
    val patientId: String = "",
    val personId: String = "",
    val patientName: String = "",
    val mobile: String = "",
    val topic: String = "",
    val text: String = "",
    val status: EnquiryStatus = EnquiryStatus.OPEN,
    val createdAt: Long = 0L,
    val lastMessageAt: Long = 0L,
    val lastFromStaff: Boolean = false,
    val lastPreview: String = "",
    val lastByName: String = "",
    val closedBy: String = "",
)

data class EnquiryMessage(
    val id: String = "",
    val fromUid: String = "",
    val fromStaff: Boolean = false,
    val fromName: String = "",
    val text: String = "",
    val createdAt: Long = 0L,
)

object Desk {
    /** Topics a patient can pick (optional). */
    val TOPICS = listOf("Scan availability", "Preparing for a scan", "Reports", "Appointments", "Something else")

    fun noticeLink(id: String) = "notice/$id"
    fun enquiryLink(id: String) = "enquiry/$id"

    fun preview(text: String) = text.trim().replace(Regex("\\s+"), " ").let { if (it.length > 120) it.take(117) + "…" else it }

    /** Notices patients see now, newest first. */
    fun live(all: List<PatientNotice>) = all.filter { it.endedAt == 0L }.sortedByDescending { it.createdAt }

    /** Waiting questions first (longest waiting on top), then answered, then closed (newest first). */
    fun sortForStaff(all: List<Enquiry>): List<Enquiry> = all.sortedWith(
        compareBy<Enquiry> { it.status.ordinal }
            .thenBy { if (it.status == EnquiryStatus.OPEN) it.lastMessageAt else -it.lastMessageAt }
    )

    fun waiting(all: List<Enquiry>) = all.count { it.status == EnquiryStatus.OPEN }

    fun staffName(me: UserProfile) = me.name.ifBlank { me.email.substringBefore("@") }.ifBlank { "Department" }
}

interface DeskStore {
    /** Every notice (ended ones too); [Desk.live] picks what patients see. */
    fun notices(): Flow<List<PatientNotice>>
    /** Staff: every question. */
    fun allEnquiries(): Flow<List<Enquiry>>
    /** A patient's own questions. */
    fun myEnquiries(uid: String): Flow<List<Enquiry>>
    fun messages(enquiryId: String): Flow<List<EnquiryMessage>>

    suspend fun postNotice(me: UserProfile, title: String, text: String): Result<Unit>
    suspend fun endNotice(me: UserProfile, notice: PatientNotice, update: String): Result<Unit>
    suspend fun deleteNotice(notice: PatientNotice): Result<Unit>

    /** Returns the new question's id. */
    suspend fun ask(me: UserProfile, person: Person?, topic: String, text: String): Result<String>
    suspend fun patientWrite(me: UserProfile, e: Enquiry, text: String): Result<Unit>
    suspend fun staffReply(me: UserProfile, e: Enquiry, text: String): Result<Unit>
    suspend fun close(byName: String, e: Enquiry): Result<Unit>
    suspend fun reopen(e: Enquiry): Result<Unit>

    companion object {
        val instance: DeskStore by lazy {
            if (com.nmconnect.BuildConfig.USE_FIREBASE) FirebaseDeskStore() else DemoDeskStore()
        }
    }
}

private fun String.clean(max: Int) = trim().take(max)

// ---------------- Firebase ----------------

class FirebaseDeskStore : DeskStore {
    private val db = FirebaseFirestore.getInstance()
    private fun col(name: String) = db.collection(name)
    private fun now() = System.currentTimeMillis()

    private fun <T : Any> listen(query: Query, mapper: (DocumentSnapshot) -> T): Flow<List<T>> = callbackFlow {
        val reg = query.addSnapshotListener { snap, err ->
            if (err != null) { trySend(emptyList()); return@addSnapshotListener }
            trySend(snap?.documents?.mapNotNull { runCatching { mapper(it) }.getOrNull() } ?: emptyList())
        }
        awaitClose { reg.remove() }
    }

    private fun DocumentSnapshot.toNotice() = PatientNotice(
        id, getString("title").orEmpty(), getString("text").orEmpty(), getLong("createdAt") ?: 0L, getString("authorUid").orEmpty(),
        getString("authorName").orEmpty(), getLong("endedAt") ?: 0L, getString("endedBy").orEmpty(), getString("notificationId").orEmpty(),
    )

    private fun DocumentSnapshot.toEnquiry() = Enquiry(
        id, getString("patientId").orEmpty(), getString("personId").orEmpty(), getString("patientName").orEmpty(), getString("mobile").orEmpty(),
        getString("topic").orEmpty(), getString("text").orEmpty(), EnquiryStatus.of(getString("status")), getLong("createdAt") ?: 0L,
        getLong("lastMessageAt") ?: 0L, getBoolean("lastFromStaff") == true, getString("lastPreview").orEmpty(), getString("lastByName").orEmpty(),
        getString("closedBy").orEmpty(),
    )

    private fun DocumentSnapshot.toMessage() = EnquiryMessage(
        id, getString("fromUid").orEmpty(), getBoolean("fromStaff") == true, getString("fromName").orEmpty(), getString("text").orEmpty(), getLong("createdAt") ?: 0L,
    )

    override fun notices() = listen(col("patientNotices")) { it.toNotice() }.map { l -> l.sortedByDescending { it.createdAt } }
    override fun allEnquiries() = listen(col("enquiries")) { it.toEnquiry() }.map { Desk.sortForStaff(it) }
    override fun myEnquiries(uid: String) = listen(col("enquiries").whereEqualTo("patientId", uid)) { it.toEnquiry() }
        .map { l -> l.sortedByDescending { it.lastMessageAt } }
    override fun messages(enquiryId: String) = listen(col("enquiries").document(enquiryId).collection("messages")) { it.toMessage() }
        .map { l -> l.sortedBy { it.createdAt } }

    override suspend fun postNotice(me: UserProfile, title: String, text: String) = runCatching {
        val t = title.clean(DESK_TITLE_MAX)
        require(t.isNotBlank()) { "Please write a short title for the notice." }
        val body = text.clean(DESK_TEXT_MAX)
        val at = now()
        val ref = col("patientNotices").add(
            mapOf("title" to t, "text" to body, "createdAt" to at, "authorUid" to me.uid, "authorName" to Desk.staffName(me),
                "endedAt" to 0L, "endedBy" to "", "notificationId" to "")
        ).await()
        val n = col("notifications").add(
            mapOf("userId" to "", "title" to t, "body" to Desk.preview(body.ifBlank { t }), "createdAt" to at, "read" to false, "link" to Desk.noticeLink(ref.id))
        ).await()
        ref.update("notificationId", n.id).await()
        Unit
    }

    override suspend fun endNotice(me: UserProfile, notice: PatientNotice, update: String) = runCatching {
        col("patientNotices").document(notice.id).update(mapOf("endedAt" to now(), "endedBy" to Desk.staffName(me))).await()
        if (notice.notificationId.isNotBlank()) runCatching { col("notifications").document(notice.notificationId).delete().await() }
        val msg = update.clean(DESK_TEXT_MAX)
        if (msg.isNotBlank()) {
            col("notifications").add(
                mapOf("userId" to "", "title" to "Update: ${notice.title}", "body" to msg, "createdAt" to now(), "read" to false, "link" to Desk.noticeLink(notice.id))
            ).await()
        }
        Unit
    }

    override suspend fun deleteNotice(notice: PatientNotice) = runCatching {
        if (notice.notificationId.isNotBlank()) runCatching { col("notifications").document(notice.notificationId).delete().await() }
        col("patientNotices").document(notice.id).delete().await()
        Unit
    }

    override suspend fun ask(me: UserProfile, person: Person?, topic: String, text: String) = runCatching {
        val body = text.clean(DESK_TEXT_MAX)
        require(body.isNotBlank()) { "Please type your question." }
        val at = now()
        val name = person?.name?.ifBlank { null } ?: me.name
        val ref = col("enquiries").document()
        ref.set(
            mapOf("patientId" to me.uid, "personId" to (person?.id ?: ""), "patientName" to name, "mobile" to (person?.mobile?.ifBlank { null } ?: me.phone),
                "topic" to topic.clean(60), "text" to body, "status" to EnquiryStatus.OPEN.name, "createdAt" to at, "lastMessageAt" to at,
                "lastFromStaff" to false, "lastPreview" to Desk.preview(body), "lastByName" to name, "closedBy" to "")
        ).await()
        ref.collection("messages").add(mapOf("fromUid" to me.uid, "fromStaff" to false, "fromName" to name, "text" to body, "createdAt" to at)).await()
        ref.id
    }

    override suspend fun patientWrite(me: UserProfile, e: Enquiry, text: String) = runCatching {
        val body = text.clean(DESK_TEXT_MAX)
        if (body.isBlank()) return@runCatching
        val at = now()
        val name = e.patientName.ifBlank { me.name }
        val ref = col("enquiries").document(e.id)
        ref.collection("messages").add(mapOf("fromUid" to me.uid, "fromStaff" to false, "fromName" to name, "text" to body, "createdAt" to at)).await()
        ref.update(mapOf("status" to EnquiryStatus.OPEN.name, "lastMessageAt" to at, "lastFromStaff" to false, "lastPreview" to Desk.preview(body), "lastByName" to name)).await()
        Unit
    }

    override suspend fun staffReply(me: UserProfile, e: Enquiry, text: String) = runCatching {
        val body = text.clean(DESK_TEXT_MAX)
        if (body.isBlank()) return@runCatching
        val at = now()
        val name = Desk.staffName(me)
        val ref = col("enquiries").document(e.id)
        ref.collection("messages").add(mapOf("fromUid" to me.uid, "fromStaff" to true, "fromName" to name, "text" to body, "createdAt" to at)).await()
        ref.update(mapOf("status" to EnquiryStatus.ANSWERED.name, "lastMessageAt" to at, "lastFromStaff" to true, "lastPreview" to Desk.preview(body), "lastByName" to name)).await()
        if (e.patientId.isNotBlank()) {
            col("notifications").add(
                mapOf("userId" to e.patientId, "title" to "Reply to your question", "body" to Desk.preview(body), "createdAt" to at, "read" to false, "link" to Desk.enquiryLink(e.id))
            ).await()
        }
        Unit
    }

    override suspend fun close(byName: String, e: Enquiry) = runCatching {
        col("enquiries").document(e.id).update(mapOf("status" to EnquiryStatus.CLOSED.name, "closedBy" to byName)).await()
        Unit
    }

    override suspend fun reopen(e: Enquiry) = runCatching {
        val status = if (e.lastFromStaff) EnquiryStatus.ANSWERED else EnquiryStatus.OPEN
        col("enquiries").document(e.id).update(mapOf("status" to status.name, "closedBy" to "")).await()
        Unit
    }
}

// ---------------- Demo (sample data in memory) ----------------

class DemoDeskStore : DeskStore {
    private val now = System.currentTimeMillis()
    private val hour = 3_600_000L
    private val noticeList = MutableStateFlow(
        listOf(
            PatientNotice("pn1", "FDG PET-CT scans paused for now",
                "The isotope for FDG scans isn't available at the moment. We will let you know as soon as scans restart. Other scans go ahead as booked.",
                now - 26 * hour, "s1", "Dr. K. Rao"),
        )
    )
    private val enquiryList = MutableStateFlow(
        listOf(
            Enquiry("q1", "p1", "pp1", "Anita Sharma", "9876543210", "Scan availability", "Is the FDG scan working again? My doctor wants it before 30/12/2026.",
                EnquiryStatus.OPEN, now - 3 * hour, now - 3 * hour, false, "Is the FDG scan working again? My doctor wants it before 30/12/2026.", "Anita Sharma"),
            Enquiry("q2", "p2", "pp2", "Rahul Menon", "9123456780", "Preparing for a scan", "Can I drink tea before my bone scan?",
                EnquiryStatus.ANSWERED, now - 48 * hour, now - 40 * hour, true, "Yes, tea is fine. Please drink plenty of water after the injection.", "Sr. Mary Thomas"),
        )
    )
    private val messageMap = MutableStateFlow(
        mapOf(
            "q1" to listOf(EnquiryMessage("e1", "p1", false, "Anita Sharma", "Is the FDG scan working again? My doctor wants it before 30/12/2026.", now - 3 * hour)),
            "q2" to listOf(
                EnquiryMessage("e2", "p2", false, "Rahul Menon", "Can I drink tea before my bone scan?", now - 48 * hour),
                EnquiryMessage("e3", "s3", true, "Sr. Mary Thomas", "Yes, tea is fine. Please drink plenty of water after the injection.", now - 40 * hour),
            ),
        )
    )
    private var seq = 0
    private fun id() = "desk${++seq}"
    private fun at() = System.currentTimeMillis()

    override fun notices(): Flow<List<PatientNotice>> = noticeList.map { l -> l.sortedByDescending { it.createdAt } }
    override fun allEnquiries(): Flow<List<Enquiry>> = enquiryList.map { Desk.sortForStaff(it) }
    // The demo patient (any uid) sees the first sample patient's questions plus their own.
    override fun myEnquiries(uid: String): Flow<List<Enquiry>> =
        enquiryList.map { l -> l.filter { it.patientId == uid || it.patientId == "p1" }.sortedByDescending { it.lastMessageAt } }
    override fun messages(enquiryId: String): Flow<List<EnquiryMessage>> = messageMap.map { it[enquiryId].orEmpty().sortedBy { m -> m.createdAt } }

    private fun addMessage(eid: String, m: EnquiryMessage) { messageMap.value = messageMap.value + (eid to (messageMap.value[eid].orEmpty() + m)) }
    private fun change(eid: String, f: (Enquiry) -> Enquiry) { enquiryList.value = enquiryList.value.map { if (it.id == eid) f(it) else it } }

    override suspend fun postNotice(me: UserProfile, title: String, text: String) = runCatching {
        val t = title.clean(DESK_TITLE_MAX)
        require(t.isNotBlank()) { "Please write a short title for the notice." }
        noticeList.value = noticeList.value + PatientNotice(id(), t, text.clean(DESK_TEXT_MAX), at(), me.uid, Desk.staffName(me))
    }

    override suspend fun endNotice(me: UserProfile, notice: PatientNotice, update: String) = runCatching {
        noticeList.value = noticeList.value.map { if (it.id == notice.id) it.copy(endedAt = at(), endedBy = Desk.staffName(me)) else it }
    }

    override suspend fun deleteNotice(notice: PatientNotice) = runCatching { noticeList.value = noticeList.value.filter { it.id != notice.id } }

    override suspend fun ask(me: UserProfile, person: Person?, topic: String, text: String) = runCatching {
        val body = text.clean(DESK_TEXT_MAX)
        require(body.isNotBlank()) { "Please type your question." }
        val eid = id()
        val name = person?.name?.ifBlank { null } ?: me.name
        enquiryList.value = enquiryList.value + Enquiry(eid, me.uid, person?.id.orEmpty(), name, person?.mobile.orEmpty(), topic.clean(60), body,
            EnquiryStatus.OPEN, at(), at(), false, Desk.preview(body), name)
        addMessage(eid, EnquiryMessage(id(), me.uid, false, name, body, at()))
        eid
    }

    override suspend fun patientWrite(me: UserProfile, e: Enquiry, text: String) = runCatching {
        val body = text.clean(DESK_TEXT_MAX)
        if (body.isBlank()) return@runCatching
        val name = e.patientName.ifBlank { me.name }
        addMessage(e.id, EnquiryMessage(id(), me.uid, false, name, body, at()))
        change(e.id) { it.copy(status = EnquiryStatus.OPEN, lastMessageAt = at(), lastFromStaff = false, lastPreview = Desk.preview(body), lastByName = name) }
    }

    override suspend fun staffReply(me: UserProfile, e: Enquiry, text: String) = runCatching {
        val body = text.clean(DESK_TEXT_MAX)
        if (body.isBlank()) return@runCatching
        val name = Desk.staffName(me)
        addMessage(e.id, EnquiryMessage(id(), me.uid, true, name, body, at()))
        change(e.id) { it.copy(status = EnquiryStatus.ANSWERED, lastMessageAt = at(), lastFromStaff = true, lastPreview = Desk.preview(body), lastByName = name) }
    }

    override suspend fun close(byName: String, e: Enquiry) = runCatching { change(e.id) { it.copy(status = EnquiryStatus.CLOSED, closedBy = byName) } }

    override suspend fun reopen(e: Enquiry) = runCatching {
        change(e.id) { it.copy(status = if (it.lastFromStaff) EnquiryStatus.ANSWERED else EnquiryStatus.OPEN, closedBy = "") }
    }
}
