package com.nmconnect.data

import android.app.Activity
import com.google.firebase.FirebaseException
import com.google.firebase.auth.PhoneAuthCredential
import com.google.firebase.auth.PhoneAuthOptions
import com.google.firebase.auth.PhoneAuthProvider
import kotlinx.coroutines.suspendCancellableCoroutine
import java.util.concurrent.TimeUnit
import kotlin.coroutines.resume
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.firestore.DocumentSnapshot
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.Query
import com.google.firebase.firestore.SetOptions
import com.google.firebase.firestore.Blob
import java.io.ByteArrayOutputStream
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await

/**
 * Live backend on Firebase. Collections:
 *   users, appointments, changeRequests, reports, documents, doctors, holidays, notifications.
 * Access control is enforced server-side by firestore.rules in the repo root;
 * the filters here only keep queries within what those rules allow.
 *
 * Staff accounts are not self-registered: an Admin adds them on Staff & roles (TeamStore.createStaff), or the
 * first Admin is set up by hand in the Firebase console (docs/FIREBASE_SETUP.md step 7).
 */
class FirebaseRepository : Repository {
    companion object {
        const val MAX_FILE_BYTES = 5 * 1024 * 1024
        private const val CHUNK_BYTES = 700 * 1024
        /** Collections counted by a storage recount (same list as the web dashboard). */
        private val COUNTED = listOf("users", "people", "appointments", "changeRequests", "reports", "documents", "notifications", "followUps",
            "followUpRequests", "openSlots", "therapyPlans", "staffNotes", "teamPosts", "doctors", "holidays", "scanDays")
    }

    override val isDemo = false

    private val auth = FirebaseAuth.getInstance()
    private val db = FirebaseFirestore.getInstance()
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main)

    private val _currentUser = MutableStateFlow<UserProfile?>(null)
    override val currentUser: StateFlow<UserProfile?> = _currentUser.asStateFlow()

    init {
        auth.currentUser?.uid?.let { uid ->
            scope.launch { _currentUser.value = runCatching { loadProfile(uid) }.getOrNull() }
        }
    }

    private fun now() = System.currentTimeMillis()
    private fun col(name: String) = db.collection(name)

    // ---------- Auth ----------
    private suspend fun loadProfile(uid: String): UserProfile {
        val doc = col("users").document(uid).get().await()
        if (!doc.exists()) error("Profile not found. Please contact the department.")
        return doc.toUser()
    }

    override suspend fun signIn(email: String, password: String): Result<UserProfile> = runCatching {
        val res = auth.signInWithEmailAndPassword(email.trim(), password).await()
        val profile = loadProfile(res.user!!.uid)
        _currentUser.value = profile
        profile
    }

    override suspend fun registerPatient(email: String, password: String, person: Person): Result<UserProfile> = runCatching {
        val res = auth.createUserWithEmailAndPassword(email.trim(), password).await()
        val profile = UserProfile(res.user!!.uid, person.name, email.trim(), person.mobile, Role.PATIENT, person.hospitalId)
        col("users").document(profile.uid).set(profile.toMap()).await()
        val pRef = col("people").document()
        pRef.set(person.copy(id = pRef.id, accountId = profile.uid, createdAt = now()).toMap()).await()
        _currentUser.value = profile
        profile
    }

    override suspend fun signOut() {
        auth.signOut()
        // Next start wipes this phone's offline copy of the data (it can't be cleared while it is in use).
        com.nmconnect.ui.common.SecuritySettings.clearDataOnNextStart()
        com.nmconnect.ui.common.SecuritySettings.deleteCachedFiles()
        _currentUser.value = null
        verificationId = null
        instantCredential = null
    }

    override suspend fun sendPasswordReset(email: String): Result<Unit> = runCatching {
        auth.sendPasswordResetEmail(email).await()
        Unit
    }

    override suspend fun verifyPassword(password: String): Result<Unit> = runCatching {
        val u = auth.currentUser ?: error("Please sign in again.")
        val email = u.email ?: error("Please sign in again.")
        try {
            u.reauthenticate(com.google.firebase.auth.EmailAuthProvider.getCredential(email, password)).await()
        } catch (e: Exception) {
            if (e is com.google.firebase.auth.FirebaseAuthInvalidCredentialsException) error("That password isn't right. Please try again.")
            throw e
        }
        Unit
    }

    override suspend fun changePassword(current: String, new: String): Result<Unit> = runCatching {
        val u = auth.currentUser ?: error("Please sign in again.")
        val email = u.email ?: error("Please sign in again.")
        try {
            u.reauthenticate(com.google.firebase.auth.EmailAuthProvider.getCredential(email, current)).await()
        } catch (e: Exception) {
            if (e is com.google.firebase.auth.FirebaseAuthInvalidCredentialsException) error("Your current password isn't right. Please try again.")
            throw e
        }
        u.updatePassword(new).await()
        col("users").document(u.uid).update(mapOf("mustChangePassword" to false, "passwordChangedAt" to now())).await()
        _currentUser.value = _currentUser.value?.copy(mustChangePassword = false)
        Unit
    }

    // ---------- Mobile number (SMS code) sign-in ----------
    private var verificationId: String? = null
    private var resendToken: PhoneAuthProvider.ForceResendingToken? = null
    private var instantCredential: PhoneAuthCredential? = null
    private var pendingPhone = ""

    override suspend fun sendOtp(activity: Activity, phoneE164: String): Result<Boolean> =
        suspendCancellableCoroutine { cont ->
            pendingPhone = phoneE164
            val callbacks = object : PhoneAuthProvider.OnVerificationStateChangedCallbacks() {
                override fun onVerificationCompleted(credential: PhoneAuthCredential) {
                    instantCredential = credential
                    if (cont.isActive) cont.resume(Result.success(true))
                }
                override fun onVerificationFailed(e: FirebaseException) {
                    if (cont.isActive) cont.resume(Result.failure(e))
                }
                override fun onCodeSent(id: String, token: PhoneAuthProvider.ForceResendingToken) {
                    verificationId = id
                    resendToken = token
                    if (cont.isActive) cont.resume(Result.success(false))
                }
            }
            val builder = PhoneAuthOptions.newBuilder(auth)
                .setPhoneNumber(phoneE164)
                .setTimeout(60L, TimeUnit.SECONDS)
                .setActivity(activity)
                .setCallbacks(callbacks)
            resendToken?.let { builder.setForceResendingToken(it) }
            PhoneAuthProvider.verifyPhoneNumber(builder.build())
        }

    override suspend fun verifyOtp(code: String): Result<UserProfile?> = runCatching {
        val credential = instantCredential
            ?: PhoneAuthProvider.getCredential(verificationId ?: error("Please ask for a code first."), code.trim())
        val res = auth.signInWithCredential(credential).await()
        instantCredential = null
        val doc = col("users").document(res.user!!.uid).get().await()
        if (doc.exists()) doc.toUser().also { _currentUser.value = it } else null
    }

    override suspend fun completePatientProfile(name: String, hospitalId: String): Result<UserProfile> = runCatching {
        val u = auth.currentUser ?: error("Please verify your mobile number again.")
        val profile = UserProfile(u.uid, name, u.email.orEmpty(), Mobile.ten(u.phoneNumber ?: pendingPhone), Role.PATIENT, hospitalId)
        col("users").document(profile.uid).set(profile.toMap()).await()
        _currentUser.value = profile
        profile
    }

    // ---------- Google sign-in (patients) ----------
    override suspend fun signInWithGoogle(idToken: String): Result<UserProfile?> = runCatching {
        val res = auth.signInWithCredential(com.google.firebase.auth.GoogleAuthProvider.getCredential(idToken, null)).await()
        val doc = col("users").document(res.user!!.uid).get().await()
        if (doc.exists()) doc.toUser().also { _currentUser.value = it } else null
    }

    override suspend fun completeGoogleProfile(person: Person): Result<UserProfile> = runCatching {
        val u = auth.currentUser ?: error("Please sign in with Google again.")
        val profile = UserProfile(u.uid, person.name, u.email.orEmpty(), person.mobile, Role.PATIENT, person.hospitalId)
        col("users").document(profile.uid).set(profile.toMap()).await()
        val pRef = col("people").document()
        pRef.set(person.copy(id = pRef.id, accountId = profile.uid, createdAt = now()).toMap()).await()
        _currentUser.value = profile
        profile
    }

    // ---------- Closing and restoring the app account (round 24) ----------
    /** Records that belong to the patient's login through patientId (same list as RESTORE_BY_PATIENT on the web). */
    private val restoreByPatient = listOf(
        "appointments", "reports", "followUpRequests", "changeRequests", "documents", "therapyPlans", "consults", "enquiries", "files",
    )

    override fun loginEmail(): Pair<String, Boolean>? {
        val u = auth.currentUser ?: return null
        val email = u.email?.takeIf { it.isNotBlank() } ?: return null
        return email to (u.isEmailVerified || u.providerData.any { it.providerId == "google.com" })
    }

    override suspend fun sendEmailCheck(): Result<Unit> = runCatching {
        (auth.currentUser ?: error("Please sign in again.")).sendEmailVerification().await()
        Unit
    }

    override suspend fun emailConfirmed(): Boolean = runCatching {
        val u = auth.currentUser ?: return false
        u.reload().await()
        val fresh = auth.currentUser ?: return false
        if (fresh.isEmailVerified) fresh.getIdToken(true).await()
        fresh.isEmailVerified
    }.getOrDefault(false)

    override suspend fun closeMyAccount(): Result<Unit> = runCatching {
        val u = auth.currentUser ?: error("Please sign in again.")
        val profile = _currentUser.value ?: loadProfile(u.uid)
        val email = u.email.orEmpty().trim().lowercase()
        val now = now()
        val people = col("people").whereEqualTo("accountId", u.uid).get().await().documents
            .filter { it.getString("mergedInto").isNullOrBlank() }
        if (email.isNotBlank()) {
            col("closedAccounts").document(email).set(mapOf(
                "uid" to u.uid, "email" to email, "name" to profile.name, "closedAt" to now, "restoredTo" to "", "restoredAt" to 0L,
                "reactivatedAt" to 0L, "reactivatedBy" to "", "reactivatedByName" to "",
            )).await()
        }
        for (p in people) p.reference.update(mapOf("accountClosedAt" to now, "accountEmail" to email)).await()
        col("users").document(u.uid).update("closedAt", now).await()
        try {
            u.delete().await()
        } catch (e: Exception) {
            // Take the marks back, so the account isn't shown as closed while the login still works.
            if (email.isNotBlank()) runCatching { col("closedAccounts").document(email).delete().await() }
            for (p in people) runCatching { p.reference.update("accountClosedAt", 0L).await() }
            runCatching { col("users").document(u.uid).update("closedAt", 0L).await() }
            if (e is com.google.firebase.auth.FirebaseAuthRecentLoginRequiredException)
                error("For your safety, please sign out, sign in again, and then delete your account straight away.")
            throw e
        }
        signOut()
    }

    private suspend fun closedFor(email: String): ClosedAccount? {
        val d = col("closedAccounts").document(email.trim().lowercase()).get().await()
        if (!d.exists()) return null
        return ClosedAccount(d.str("email").ifBlank { d.id }, d.str("uid"), d.str("name"), d.long("closedAt"), d.str("restoredTo"),
            d.long("restoredAt"), d.long("reactivatedAt"), d.str("reactivatedByName"))
    }

    override suspend fun findClosedAccount(): ClosedAccount? = runCatching {
        val u = auth.currentUser ?: return null
        val (email, _) = loginEmail() ?: return null
        val c = closedFor(email) ?: return null
        val me = col("users").document(u.uid).get().await()
        c.takeIf { it.canRestore(u.uid, if (me.exists()) me.long("restoreDoneAt") else 0L) }
    }.getOrNull()

    /** The steps of a restore, in the order firestore.rules needs. [newUser]: create users/{uid} (first Google sign-in). */
    private suspend fun moveClosedAccount(uid: String, c: ClosedAccount, newUser: Map<String, Any>?): Int {
        if (!c.canRestore(uid)) error("These details were already brought back to another login.")
        val now = now()
        if (c.restoredTo != uid) col("closedAccounts").document(c.email.trim().lowercase()).update(mapOf("restoredTo" to uid, "restoredAt" to now)).await()
        if (newUser != null) col("users").document(uid).set(newUser + ("restoredFrom" to c.uid)).await()
        else col("users").document(uid).update("restoredFrom", c.uid).await()
        var moved = 0
        for (name in restoreByPatient) {
            for (d in col(name).whereEqualTo("patientId", c.uid).get().await().documents) { d.reference.update("patientId", uid).await(); moved++ }
        }
        for (d in col("notifications").whereEqualTo("userId", c.uid).get().await().documents) { d.reference.update("userId", uid).await(); moved++ }
        val old = col("people").whereEqualTo("accountId", c.uid).get().await().documents
        for (d in old) d.reference.update(mapOf("accountId" to uid, "accountClosedAt" to 0L, "restoredAt" to now)).await()
        // Fold the fresh sign-up's own "self" profile into the old one, unless something was booked under it.
        val oldIds = old.map { it.id }.toSet()
        val target = old.firstOrNull { it.getString("relation") == Relation.SELF.name && it.getString("mergedInto").isNullOrBlank() }
        if (target != null) {
            val visits = col("appointments").whereEqualTo("patientId", uid).get().await().documents
            for (d in col("people").whereEqualTo("accountId", uid).get().await().documents) {
                val fresh = d.id !in oldIds && d.getString("mergedInto").isNullOrBlank() && d.getString("relation") == Relation.SELF.name &&
                    d.long("createdAt") >= c.closedAt
                if (fresh && visits.none { it.getString("personId") == d.id }) d.reference.update(mapOf("mergedInto" to target.id, "mergedAt" to now)).await()
            }
        }
        col("users").document(uid).update("restoreDoneAt", now).await()
        return moved
    }

    override suspend fun restoreAccount(closed: ClosedAccount): Result<Int> = runCatching {
        val u = auth.currentUser ?: error("Please sign in again.")
        moveClosedAccount(u.uid, closed, null)
    }

    override suspend fun restoreGoogle(closed: ClosedAccount): Result<UserProfile> = runCatching {
        val u = auth.currentUser ?: error("Please sign in with Google again.")
        val base = UserProfile(u.uid, closed.name.ifBlank { u.displayName.orEmpty() }, u.email.orEmpty(), "", Role.PATIENT, "")
        moveClosedAccount(u.uid, closed, base.toMap())
        // The name, mobile and hospital ID come from the brought-back "self" profile.
        val mine = col("people").whereEqualTo("accountId", u.uid).get().await().documents.filter { it.getString("mergedInto").isNullOrBlank() }
        val self = mine.firstOrNull { it.getString("relation") == Relation.SELF.name } ?: mine.firstOrNull()
        val profile = if (self == null) base else base.copy(
            name = self.str("name").ifBlank { base.name }, phone = Mobile.ten(self.str("mobile")), hospitalId = self.str("hospitalId"),
        )
        if (self != null) runCatching {
            col("users").document(u.uid).update(mapOf("name" to profile.name, "phone" to profile.phone, "hospitalId" to profile.hospitalId)).await()
        }
        _currentUser.value = profile
        profile
    }

    override suspend fun reactivateAccount(person: Person): Result<Unit> = runCatching {
        val me = _currentUser.value ?: error("Please sign in again.")
        if (!person.accountClosed) error("This patient's app account isn't closed.")
        val now = now()
        val email = person.accountEmail.trim().lowercase()
        if (email.isNotBlank() && col("closedAccounts").document(email).get().await().exists()) {
            col("closedAccounts").document(email).update(mapOf("reactivatedAt" to now, "reactivatedBy" to me.uid, "reactivatedByName" to me.name)).await()
        }
        for (d in col("people").whereEqualTo("accountId", person.accountId).get().await().documents) {
            d.reference.update(mapOf("accountReactivatedAt" to now, "accountReactivatedByName" to me.name)).await()
        }
        audit("REACTIVATE_ACCOUNT", patientId = person.accountId,
            detail = "${person.name}: app account reactivated" + if (email.isNotBlank()) ", app links to be emailed to $email" else ", no email on the account")
    }

    // ---------- Reads ----------
    private fun <T : Any> listen(query: Query, mapper: (DocumentSnapshot) -> T): Flow<List<T>> = callbackFlow {
        val reg = query.addSnapshotListener { snap, err ->
            if (err != null) {
                trySend(emptyList())
                return@addSnapshotListener
            }
            trySend(snap?.documents?.mapNotNull { runCatching { mapper(it) }.getOrNull() } ?: emptyList())
        }
        awaitClose { reg.remove() }
    }

    private fun scoped(collection: String, user: UserProfile): Query =
        if (user.role == Role.STAFF) col(collection) else col(collection).whereEqualTo("patientId", user.uid)

    override fun appointments(user: UserProfile) = listen(scoped("appointments", user)) { it.toAppointment() }.map { l -> l.sortedBy { it.dateTime } }
    override suspend fun appointmentsOnce(user: UserProfile): List<Appointment> =
        scoped("appointments", user).get().await().documents.mapNotNull { runCatching { it.toAppointment() }.getOrNull() }
    override fun changeRequests(user: UserProfile) = listen(scoped("changeRequests", user)) { it.toRequest() }.map { l -> l.sortedByDescending { it.createdAt } }
    override fun reports(user: UserProfile) = listen(scoped("reports", user)) { it.toReport() }.map { l -> l.sortedByDescending { it.readyAt } }
    override fun documents(user: UserProfile) = listen(scoped("documents", user)) { it.toDocument() }.map { l -> l.sortedByDescending { it.uploadedAt } }
    override fun notifications(user: UserProfile) =
        listen(col("notifications").whereIn("userId", listOf(user.uid, ""))) { it.toNotification() }.map { l -> l.sortedByDescending { it.createdAt } }
    override fun doctors() = listen(col("doctors")) { it.toDoctor() }.map { l -> l.sortedBy { it.name } }
    override fun holidays() = listen(col("holidays")) { it.toHoliday() }.map { l -> l.sortedBy { it.date } }
    override fun patients() = listen(col("users").whereEqualTo("role", Role.PATIENT.name)) { it.toUser() }.map { l -> l.sortedBy { it.name } }
    override fun people(user: UserProfile) =
        listen(if (user.role == Role.STAFF) col("people") else col("people").whereEqualTo("accountId", user.uid)) { it.toPerson() }
            .map { l -> l.filter { it.mergedInto.isBlank() }.sortedBy { it.createdAt } }
    override fun scanDays() = listen(col("scanDays")) { it.toScanDays() }
    override fun followUps() = listen(col("followUps")) { it.toFollowUp() }.map { l -> l.sortedByDescending { it.updatedAt } }

    // ---------- Patient actions ----------
    override suspend fun requestAppointment(user: UserProfile, person: Person, type: ServiceType, dateTime: Long, notes: String, doctor: Doctor?): Result<Unit> = runCatching {
        Rules.validateDate(dateTime, holidays().first())?.let { error(it) }
        val ref = col("appointments").document()
        ref.set(
            Appointment(ref.id, user.uid, person.name, type, dateTime, doctor?.name.orEmpty(), AppointmentStatus.REQUESTED, notes, 0, now(),
                doctorId = doctor?.id.orEmpty(), personId = person.id).toMap()
        ).await()
    }

    override suspend fun requestScan(
        user: UserProfile, person: Person, type: ServiceType, requisition: LocalFile, notes: String,
        source: PatientSource, priorityReason: String, details: Appointment,
    ): Result<Unit> = runCatching {
        val url = saveFile(user.uid, requisition)
        val ref = col("appointments").document()
        ref.set(
            Appointment(ref.id, user.uid, person.name, type, 0L, "", AppointmentStatus.REQUESTED, notes, 0, now(),
                requisitionUrl = url, requisitionName = requisition.name,
                personId = person.id, source = source, priorityReason = priorityReason.trim(),
                diagnosis = details.diagnosis, indication = details.indication, referrerName = details.referrerName,
                referrerRank = details.referrerRank, referrerSpeciality = details.referrerSpeciality,
                previousScanId = details.previousScanId, petCategory = details.petCategory).toMap()
        ).await()
    }

    override suspend fun savePerson(user: UserProfile, person: Person): Result<Unit> = runCatching {
        val ref = if (person.id.isBlank()) col("people").document() else col("people").document(person.id)
        val before = if (person.id.isBlank()) null else ref.get().await().takeIf { it.exists() }?.toPerson()
        val p = person.copy(
            id = ref.id,
            name = person.name.trim(),
            accountId = person.accountId.ifBlank { user.uid },
            createdAt = if (person.createdAt == 0L) now() else person.createdAt,
        )
        // Merge: keeps fields this app doesn't know about (e.g. the link details written by the web dashboard).
        ref.set(p.toMap(), SetOptions.merge()).await()
        if (before != null) {
            if (user.role == Role.STAFF) copyNewName(before, p) else copyNewNameToOwnVisits(user, before, p)
        }
    }

    /**
     * The patient corrected a name in their own app: their scan requests and visits for that person carry the new
     * spelling too, so staff, the worklist and the reporting apps see it. Their other details (age, hospital ID, rank,
     * unit…) are read from the profile itself, so they are already up to date everywhere.
     * The rules let a patient change only patientName, and only to the profile's current name.
     */
    private suspend fun copyNewNameToOwnVisits(user: UserProfile, before: Person, after: Person) {
        val newName = after.name.trim()
        if (before.id.isBlank() || before.name.trim() == newName || newName.isEmpty()) return
        for (d in col("appointments").whereEqualTo("patientId", user.uid).whereEqualTo("personId", before.id).get().await().documents) {
            val n = d.getString("patientName") ?: continue
            if (n.trim() == before.name.trim()) d.reference.update("patientName", newName).await()
        }
    }

    override suspend fun confirmAttendance(appointment: Appointment): Result<Unit> = runCatching {
        col("appointments").document(appointment.id).update("patientConfirmedAt", now()).await()
    }

    override fun openSlots(user: UserProfile): Flow<List<OpenSlot>> =
        if (user.role == Role.STAFF)
            listen(col("openSlots").whereIn("status", listOf(SlotStatus.NEW.name, SlotStatus.OPEN.name, SlotStatus.CLAIMED.name))) { it.toSlot() }
                .map { l -> l.sortedBy { it.dateTime } }
        else
            // Another patient's claim (with their name) is private, so the rules only let a patient read
            // open times and their own claims: two queries, merged.
            listen(col("openSlots").whereEqualTo("status", SlotStatus.OPEN.name)) { it.toSlot() }
                .combine(listen(col("openSlots").whereEqualTo("claimedBy", user.uid)) { it.toSlot() }) { open, mine ->
                    (open + mine.filter { it.status == SlotStatus.CLAIMED }).distinctBy { it.id }.sortedBy { it.dateTime }
                }

    override suspend fun claimSlot(user: UserProfile, slot: OpenSlot, waiting: Appointment): Result<Unit> = runCatching {
        try {
            col("openSlots").document(slot.id).update(
                mapOf(
                    "status" to SlotStatus.CLAIMED.name, "claimedBy" to user.uid,
                    "claimedByName" to user.name, "claimedAppointmentId" to waiting.id,
                )
            ).await()
        } catch (e: Exception) {
            error("Sorry, someone was just a little quicker. We'll keep looking for a time for you.")
        }
    }

    private suspend fun openSlotFor(a: Appointment) {
        if (!Rules.freesSlot(a)) return
        val ref = col("openSlots").document()
        // Shown to staff only. Nobody is told until a staff member presses Notify (notifySlot).
        ref.set(OpenSlot(ref.id, a.type, a.dateTime, a.doctorName, a.id, SlotStatus.NEW, "", "", "", now()).toMap()).await()
    }

    override suspend fun notifySlot(slot: OpenSlot): Result<Int> = runCatching {
        val ref = col("openSlots").document(slot.id)
        val fresh = ref.get().await().takeIf { it.exists() }?.toSlot() ?: error("This slot is no longer there.")
        if (fresh.status != SlotStatus.NEW) error(alreadyNotified(fresh))
        if (fresh.dateTime <= now()) error("This time has already passed.")
        val me = _currentUser.value ?: error("Please sign in again.")
        // The rules allow this only while the slot is still NEW, so two staff can't both send it.
        try {
            ref.update(mapOf("status" to SlotStatus.OPEN.name, "notifiedBy" to me.uid, "notifiedByName" to me.name, "notifiedAt" to now())).await()
        } catch (e: Exception) {
            error("Someone else has just notified patients about this slot.")
        }
        val source = runCatching { col("appointments").document(fresh.sourceAppointmentId).get().await().toAppointment() }.getOrNull()
        val waiting = col("appointments").whereEqualTo("type", fresh.type.name).whereEqualTo("status", AppointmentStatus.REQUESTED.name).get().await()
            .documents.mapNotNull { runCatching { it.toAppointment() }.getOrNull() }
        val to = Rules.slotRecipients(fresh, listOfNotNull(source) + waiting)
        for (w in to) notify(w.patientId, Messages.slotOpenedTitle(), Messages.slotOpenedBody(fresh))
        ref.update("notifiedCount", to.size).await()
        audit("NOTIFY_SLOT", detail = "${fresh.type.label} ${Dates.dateTime(fresh.dateTime)}: told ${to.size} waiting patient" + if (to.size == 1) "" else "s")
        to.size
    }

    override suspend fun planAppointments(appointments: List<Appointment>, dateTime: Long, doctorName: String): Result<Unit> = runCatching {
        Rules.validateDate(dateTime, holidays().first())?.let { error(it) }
        for (a in appointments) {
            col("appointments").document(a.id).update(
                mapOf("dateTime" to dateTime, "doctorName" to doctorName, "status" to AppointmentStatus.CONFIRMED.name)
            ).await()
            notify(a.patientId, Messages.scheduledTitle(a.type), Messages.scheduledBody(a.type, dateTime))
            Messages.wardNote(a)?.let { (t, b) -> notify(a.patientId, t, b) }
        }
    }

    override suspend fun setPlanLimits(appointment: Appointment, source: PatientSource, priorityReason: String, dischargeBy: Long, notBefore: Long, unavailableDates: List<Long>): Result<Unit> = runCatching {
        col("appointments").document(appointment.id).update(
            mapOf("source" to source.name, "priorityReason" to priorityReason, "dischargeBy" to dischargeBy, "notBefore" to notBefore, "unavailableDates" to unavailableDates)
        ).await()
    }

    override suspend fun resolveSlot(slot: OpenSlot, confirm: Boolean): Result<Unit> = runCatching {
        val ref = col("openSlots").document(slot.id)
        if (confirm) {
            val waiting = col("appointments").document(slot.claimedAppointmentId).get().await()
            if (!waiting.exists()) error("The patient's request was not found")
            planAppointments(listOf(waiting.toAppointment()), slot.dateTime, slot.doctorName).getOrThrow()
            ref.update("status", SlotStatus.FILLED.name).await()
        } else {
            ref.update(mapOf("status" to SlotStatus.OPEN.name, "claimedBy" to "", "claimedByName" to "", "claimedAppointmentId" to "")).await()
        }
    }

    override suspend fun withdrawSlot(slot: OpenSlot): Result<Unit> = runCatching {
        col("openSlots").document(slot.id).update("status", SlotStatus.WITHDRAWN.name).await()
    }

    override suspend fun deleteDoctor(id: String): Result<Unit> = runCatching {
        col("doctors").document(id).delete().await()
    }

    override suspend fun submitChangeRequest(user: UserProfile, appointment: Appointment, kind: RequestKind, preferredDate: Long, reason: String, newDoctor: Doctor?): Result<Unit> = runCatching {
        val ref = col("changeRequests").document()
        ref.set(
            ChangeRequest(ref.id, appointment.id, user.uid, appointment.patientName.ifBlank { user.name }, appointment.type.label, kind, preferredDate, reason,
                RequestStatus.PENDING, "", now(), newDoctor?.id.orEmpty(), newDoctor?.name.orEmpty()).toMap()
        ).await()
    }

    // ---------- Files, stored inside Firestore ----------
    // Files are split into chunks under files/{id}/chunks/{n} so they fit Firestore's 1 MB document
    // limit. This keeps everything on the free Spark plan (no Cloud Storage / billing account needed).
    // A document's or report's fileUrl is then "fs://{id}".

    private suspend fun saveFile(patientId: String, file: LocalFile): String {
        require(file.bytes.size <= MAX_FILE_BYTES) { "Files can be up to 5 MB." }
        val meta = col("files").document()
        val count = (file.bytes.size + CHUNK_BYTES - 1) / CHUNK_BYTES
        meta.set(
            mapOf(
                "patientId" to patientId, "name" to file.name, "mime" to file.mime,
                "size" to file.bytes.size, "chunkCount" to count, "createdAt" to now(),
            )
        ).await()
        for (i in 0 until count) {
            val part = file.bytes.copyOfRange(i * CHUNK_BYTES, minOf(file.bytes.size, (i + 1) * CHUNK_BYTES))
            meta.collection("chunks").document(i.toString()).set(mapOf("data" to Blob.fromBytes(part))).await()
        }
        return "fs://" + meta.id
    }

    override suspend fun fetchFile(ref: String): Result<LocalFile> = runCatching {
        require(ref.startsWith("fs://")) { "Unknown file" }
        val meta = col("files").document(ref.removePrefix("fs://"))
        val info = meta.get().await()
        audit("VIEW_FILE", fileRef = ref, fileName = info.str("name"), patientId = info.str("patientId"))
        val count = (info.getLong("chunkCount") ?: 0L).toInt()
        val out = ByteArrayOutputStream()
        for (i in 0 until count) {
            val chunk = meta.collection("chunks").document(i.toString()).get().await()
            out.write(chunk.getBlob("data")!!.toBytes())
        }
        LocalFile(info.str("name"), info.str("mime"), out.toByteArray())
    }

    override fun audit(action: String, fileRef: String, fileName: String, patientId: String, detail: String) {
        val me = _currentUser.value ?: return
        if (me.role != Role.STAFF) return
        val data = mutableMapOf<String, Any>(
            "action" to action, "byUid" to me.uid, "byName" to me.name, "at" to FieldValue.serverTimestamp(),
        )
        listOf("fileRef" to fileRef, "fileName" to fileName, "patientId" to patientId, "detail" to detail)
            .filter { it.second.isNotBlank() }.forEach { (k, v) -> data[k] = v }
        // Fire and forget: with older database rules the write is refused and nothing else changes.
        col("auditLog").add(data)
    }

    override fun auditLog(max: Int): Flow<List<AuditEntry>> =
        listen(col("auditLog").orderBy("at", Query.Direction.DESCENDING).limit(max.toLong())) {
            AuditEntry(
                id = it.id, action = it.str("action"), byUid = it.str("byUid"), byName = it.str("byName"),
                at = it.getTimestamp("at")?.toDate()?.time ?: 0L, fileName = it.str("fileName"),
                patientId = it.str("patientId"), detail = it.str("detail"),
            )
        }

    override suspend fun uploadDocument(user: UserProfile, kind: DocKind, file: LocalFile, note: String): Result<Unit> = runCatching {
        val url = saveFile(user.uid, file)
        val ref = col("documents").document()
        ref.set(PatientDocument(ref.id, user.uid, user.name, kind, file.name, url, note, now(), false).toMap()).await()
    }

    override suspend fun markReportOpened(report: Report) {
        if (report.openedAt > 0) return
        runCatching { col("reports").document(report.id).update("openedAt", now()).await() }
    }

    override suspend fun askReportAgain(report: Report): Result<Unit> = runCatching {
        col("reports").document(report.id).update("reRequestedAt", now()).await()
    }

    override fun fdgSettings() = listen(col("settings")) { d ->
        require(d.id == FdgSuggest.SETTINGS_ID)
        val m: Map<String, Any?> = d.data.orEmpty()
        m
    }

    override suspend fun saveFdgSettings(before: FdgSuggest.Rules, after: FdgSuggest.Rules, byName: String): Result<Unit> = runCatching {
        val uid = auth.currentUser?.uid.orEmpty()
        col("settings").document(FdgSuggest.SETTINGS_ID)
            .set(after.toMap() + mapOf("updatedAt" to now(), "updatedBy" to uid, "updatedByName" to byName)).await()
        val sd = col("scanDays").document(ServiceType.PET_CT_FDG.name)
        val total = after.opdPerDay + after.wardPerDay
        if (sd.get().await().exists()) sd.update("capacity", total).await()
        else sd.set(ScanDays.default(ServiceType.PET_CT_FDG).copy(capacity = total).toMap()).await()
        audit("FDG_SETTINGS", detail = FdgSuggest.describeChanges(before, after).ifEmpty { "Saved without changes" })
    }

    override fun storage() = listen(col("appMeta")) { d ->
        require(d.id == "storage")
        fun n(key: String) = (d.get(key) as? Number)?.toLong() ?: 0L
        StorageTally(
            n("fileBytes"), n("fileCount"), n("chunkCount"), n("countedUntil"), n("otherDocs"),
            n("archiveAfterDays").toInt().takeIf { it > 0 } ?: StorageTally.DEFAULT_ARCHIVE_DAYS,
            n("archiveUnopenedAfterDays").toInt().takeIf { it > 0 } ?: StorageTally.DEFAULT_UNOPENED_DAYS,
            n("recountedAt"), n("archivedCount"), n("archivedBytes"),
        )
    }

    private val tallyDoc get() = col("appMeta").document("storage")

    // The same counting as the web dashboard (web/src/pages/Storage.tsx).
    override suspend fun refreshStorage(full: Boolean): Result<Unit> = runCatching {
        val server = com.google.firebase.firestore.Source.SERVER
        val before = tallyDoc.get(server).await()
        val until = before.getLong("countedUntil") ?: 0L
        val all = full || until == 0L
        val files = (if (all) col("files") else col("files").whereGreaterThan("createdAt", until)).get(server).await().documents
        val bytes = files.sumOf { it.long("size") }
        val chunks = files.sumOf { it.long("chunkCount") }
        val newest = files.maxOfOrNull { it.long("createdAt") } ?: until
        if (all) {
            var other = 0L
            for (c in COUNTED) other += runCatching { col(c).count().get(com.google.firebase.firestore.AggregateSource.SERVER).await().count }.getOrDefault(0L)
            tallyDoc.set(
                mapOf("fileBytes" to bytes, "fileCount" to files.size, "chunkCount" to chunks, "countedUntil" to if (newest > 0) newest else now(),
                    "otherDocs" to other, "recountedAt" to now(), "updatedAt" to now()),
                SetOptions.merge(),
            ).await()
        } else if (files.isNotEmpty()) {
            // Only if nobody else (another phone or the dashboard) has counted these files in the meantime.
            db.runTransaction { tx ->
                val cur = tx.get(tallyDoc)
                if ((cur.getLong("countedUntil") ?: 0L) == until) tx.set(
                    tallyDoc,
                    mapOf("fileBytes" to (cur.getLong("fileBytes") ?: 0L) + bytes, "fileCount" to (cur.getLong("fileCount") ?: 0L) + files.size,
                        "chunkCount" to (cur.getLong("chunkCount") ?: 0L) + chunks, "countedUntil" to newest, "updatedAt" to now()),
                    SetOptions.merge(),
                )
                null
            }.await()
        }
    }

    override suspend fun saveArchiveDays(seen: Int, unseen: Int): Result<Unit> = runCatching {
        tallyDoc.set(mapOf("archiveAfterDays" to seen, "archiveUnopenedAfterDays" to unseen), SetOptions.merge()).await()
    }

    override suspend fun freeArchived(items: List<ArchivedPdf>, archiveName: String): Result<Unit> = runCatching {
        val by = currentUser.value?.let { it.name.ifBlank { it.email } }.orEmpty()
        for (item in items) {
            val ref = item.report.fileUrl
            if (!ref.startsWith("fs://")) continue
            // Report first, so a patient never sees a broken link.
            col("reports").document(item.report.id).update(
                mapOf("fileUrl" to "", "archivedAt" to now(), "archivedIn" to archiveName, "archivedBy" to by)
            ).await()
            val meta = col("files").document(ref.removePrefix("fs://"))
            val info = meta.get().await()
            val chunks = info.getLong("chunkCount") ?: 0L
            for (i in 0 until chunks) meta.collection("chunks").document(i.toString()).delete().await()
            if (info.exists()) meta.delete().await()
            tallyDoc.set(
                mapOf(
                    "fileBytes" to FieldValue.increment(-item.bytes), "fileCount" to FieldValue.increment(-1L),
                    "chunkCount" to FieldValue.increment(-chunks), "archivedCount" to FieldValue.increment(1L),
                    "archivedBytes" to FieldValue.increment(item.bytes), "lastArchiveAt" to now(), "lastArchiveName" to archiveName,
                    "updatedAt" to now(),
                ),
                SetOptions.merge(),
            ).await()
        }
    }

    override suspend fun restoreReport(report: Report, file: LocalFile): Result<Unit> = runCatching {
        val url = saveFile(report.patientId, file)
        col("reports").document(report.id).update(mapOf("fileUrl" to url, "archivedAt" to 0L, "reRequestedAt" to 0L, "restoredAt" to now())).await()
        Messages.reportRestored(report).let { (t, b) -> notify(report.patientId, t, b) }
    }

    override suspend fun markNotificationRead(id: String) {
        runCatching { col("notifications").document(id).update("read", true).await() }
    }

    override suspend fun recordPrivacyAccepted(version: String) {
        val uid = auth.currentUser?.uid ?: return
        runCatching {
            col("users").document(uid).set(mapOf("privacyNoteVersion" to version, "privacyAcceptedAt" to now()), SetOptions.merge()).await()
        }
    }

    override suspend fun recordAppUsed(app: String) {
        val uid = auth.currentUser?.uid ?: return
        runCatching { col("users").document(uid).set(mapOf("appUsed" to app, "appUsedAt" to now()), SetOptions.merge()).await() }
    }

    // ---------- Staff actions ----------
    private suspend fun notify(userId: String, title: String, body: String) {
        if (userId.isBlank()) return // patient added by staff, without the app
        send(userId, title, body)
    }

    /** A message to every patient (userId ""). Kept apart from [notify], which skips a blank id. */
    private suspend fun tellEveryone(message: Pair<String, String>) = send("", message.first, message.second)

    private suspend fun send(userId: String, title: String, body: String) {
        val ref = col("notifications").document()
        ref.set(AppNotification(ref.id, userId, title, body, now(), false).toMap()).await()
    }

    override suspend fun scheduleAppointment(patient: UserProfile, type: ServiceType, dateTime: Long, doctorName: String, notes: String): Result<Unit> = runCatching {
        Rules.validateDate(dateTime, holidays().first())?.let { error(it) }
        val ref = col("appointments").document()
        ref.set(Appointment(ref.id, patient.uid, patient.name, type, dateTime, doctorName, AppointmentStatus.CONFIRMED, notes, 0, now()).toMap()).await()
        notify(patient.uid, Messages.scheduledTitle(type), Messages.scheduledBody(type, dateTime))
    }

    override suspend fun updateAppointmentStatus(appointment: Appointment, status: AppointmentStatus, queueNumber: Int): Result<Unit> = runCatching {
        if (status == AppointmentStatus.CANCELLED) openSlotFor(appointment)
        col("appointments").document(appointment.id).update(
            // statusBy: who made the change, so the day list can show "Checked in by Arun · Technologist".
            mapOf("status" to status.name, "queueNumber" to queueNumber, "statusBy" to (_currentUser.value?.uid ?: ""), "statusAt" to now())
        ).await()
        Messages.statusMessage(appointment.copy(queueNumber = queueNumber), status)?.let { (t, b) -> notify(appointment.patientId, t, b) }
        if (status == AppointmentStatus.CONFIRMED && appointment.isPlanned) Messages.wardNote(appointment)?.let { (t, b) -> notify(appointment.patientId, t, b) }
    }

    override suspend fun resolveChangeRequest(request: ChangeRequest, approve: Boolean, staffNote: String): Result<Unit> = runCatching {
        col("changeRequests").document(request.id).update(
            mapOf("status" to (if (approve) RequestStatus.APPROVED else RequestStatus.DECLINED).name, "staffNote" to staffNote)
        ).await()
        if (approve) {
            val apptRef = col("appointments").document(request.appointmentId)
            val appt = apptRef.get().await().toAppointment()
            openSlotFor(appt)
            apptRef.set(Rules.applyApprovedRequest(appt, request).toMap(), SetOptions.merge()).await()
        }
        val (t, b) = Messages.requestResolved(request, approve, staffNote)
        notify(request.patientId, t, b)
    }

    override suspend fun publishReport(appointment: Appointment, summary: String, file: LocalFile?): Result<Unit> = runCatching {
        val ref = col("reports").document()
        val url = file?.let { saveFile(appointment.patientId, it) } ?: ""
        ref.set(
            Report(ref.id, appointment.patientId, appointment.id, appointment.type.label, summary, url, now(),
                appointment.patientName, appointment.personId, appointment.type.name).toMap()
        ).await()
        updateAppointmentStatus(appointment, AppointmentStatus.REPORT_READY).getOrThrow()
    }

    override suspend fun markDocumentReviewed(document: PatientDocument): Result<Unit> = runCatching {
        col("documents").document(document.id).update("reviewed", true).await()
        notify(document.patientId, "Thank you, we have it", "We've looked at your ${document.kind.label.lowercase()} (${document.fileName}).")
    }

    override suspend fun saveDoctor(doctor: Doctor): Result<Unit> = runCatching {
        val ref = if (doctor.id.isBlank()) col("doctors").document() else col("doctors").document(doctor.id)
        ref.set(doctor.copy(id = ref.id).toMap()).await()
    }

    override suspend fun saveScanDays(days: ScanDays): Result<Unit> = runCatching {
        col("scanDays").document(days.type.name).set(days.toMap()).await()
    }

    override suspend fun markReportCollected(report: Report, collectedBy: String, mobile: String): Result<Unit> = runCatching {
        col("reports").document(report.id).update(
            mapOf("collectedAt" to now(), "collectedBy" to collectedBy.ifBlank { "Self" }, "collectedByMobile" to Mobile.ten(mobile))
        ).await()
    }

    override suspend fun saveFollowUp(followUp: FollowUp): Result<Unit> = runCatching {
        val ref = if (followUp.id.isBlank()) col("followUps").document() else col("followUps").document(followUp.id)
        ref.set(followUp.copy(id = ref.id, updatedAt = now(), updatedBy = _currentUser.value?.name.orEmpty()).toMap()).await()
    }

    override suspend fun askForFollowUp(appointment: Appointment, message: String): Result<Unit> = runCatching {
        val ref = col("followUpRequests").document()
        val r = FollowUpRequest(
            ref.id, appointment.patientId, appointment.personId, appointment.patientName, appointment.id, "",
            appointment.type, message.trim(), _currentUser.value?.name.orEmpty(), now(),
        )
        ref.set(r.toMap()).await()
        notify(appointment.patientId, Messages.followUpTitle(), Messages.followUpBody(r.message))
    }

    override suspend fun editPersonByStaff(before: Person, after: Person): Result<Unit> = runCatching {
        if (after.name.isBlank()) error("Please enter the patient's name.")
        if (before.id.isBlank()) error("This patient has no profile yet. Please use Details on one of their scans.")
        val changes = personChanges(before, after)
        if (changes.isEmpty()) return@runCatching
        val ref = col("people").document(before.id)
        val fresh = ref.get().await()
        if (!fresh.exists()) error("This patient record is no longer there.")
        if (!fresh.getString("mergedInto").isNullOrBlank()) error("This record was joined to the patient's app profile. Please edit that profile instead.")
        // Only the fields that changed: the app account and the link details stay as they are.
        val full = after.toMap()
        ref.update(changes.associate { it.field to full.getValue(it.field) }).await()
        copyNewName(before, after)
        audit("EDIT_PATIENT", patientId = before.accountId, detail = "${after.name.trim()}: ${describeChanges(changes)}")
    }

    override suspend fun planDeletePerson(person: Person): Result<DeletePlan> = runCatching {
        if (currentUser.value?.admin != true) error("Only an Admin can delete a patient.")
        if (person.id.isBlank()) error("This patient has no profile yet. Please delete them on the web dashboard.")
        val fresh = col("people").document(person.id).get().await()
        if (!fresh.getString("mergedInto").isNullOrBlank()) error("This record was joined to the patient's app profile. Please delete that profile instead.")
        val uid = person.accountId
        val profileIds = listOf(person.id) + col("people").whereEqualTo("mergedInto", person.id).get().await().documents.map { it.id }
        var others = emptyList<String>()
        var accountUid = ""
        var email = ""
        var whole = false
        if (uid.isNotBlank()) {
            others = col("people").whereEqualTo("accountId", uid).get().await().documents
                .filter { it.id !in profileIds && it.getString("mergedInto").isNullOrBlank() }.map { it.getString("name").orEmpty() }
            val user = col("users").document(uid).get().await()
            // Staff accounts are never removed here (staff access is managed on Staff & roles).
            whole = others.isEmpty() && (!user.exists() || user.getString("role") == "PATIENT")
            if (whole && user.exists()) { accountUid = uid; email = user.getString("email").orEmpty() }
        }
        val records = linkedMapOf<Pair<String, String>, com.google.firebase.firestore.DocumentSnapshot>()
        for (pid in profileIds) for (c in PersonDelete.BY_PERSON) {
            col(c).whereEqualTo("personId", pid).get().await().documents.forEach { records[c to it.id] = it }
        }
        if (whole) for (c in PersonDelete.BY_ACCOUNT) {
            col(c).whereEqualTo("patientId", uid).get().await().documents.forEach { records[c to it.id] = it }
        }
        for (apptId in records.keys.filter { it.first == "appointments" }.map { it.second }) for (c in PersonDelete.BY_APPOINTMENT) {
            col(c).whereEqualTo("appointmentId", apptId).get().await().documents
                .filter { it.getString("patientId").isNullOrBlank() || it.getString("patientId") == uid }
                .forEach { records[c to it.id] = it }
        }
        val files = linkedSetOf<String>()
        records.values.forEach { files += PersonDelete.fileRefs(listOf(it.getString("requisitionUrl"), it.getString("fileUrl"))) }
        val replies = mutableListOf<Pair<String, String>>()
        for (q in records.keys.filter { it.first == "followUpRequests" }) {
            col("followUpRequests").document(q.second).collection("replies").get().await().documents.forEach {
                replies += q.second to it.id
                files += PersonDelete.fileRefs(listOf(it.getString("fileUrl")))
            }
        }
        DeletePlan(
            name = person.name, profileIds = profileIds, accountUid = accountUid, accountEmail = email, otherProfiles = others,
            records = records.keys.toList(), replies = replies, files = files.toList(),
            notifications = if (whole) col("notifications").whereEqualTo("userId", uid).get().await().documents.map { it.id } else emptyList(),
            claims = if (whole) col("openSlots").whereEqualTo("claimedBy", uid).get().await().documents.map { it.id } else emptyList(),
        )
    }

    override suspend fun deletePerson(plan: DeletePlan): Result<Unit> = runCatching {
        if (currentUser.value?.admin != true) error("Only an Admin can delete a patient.")
        removeFiles(plan.files)
        for ((q, r) in plan.replies) col("followUpRequests").document(q).collection("replies").document(r).delete().await()
        // Appointments last among the records, so nothing is left pointing at a scan that is gone.
        for ((c, id) in plan.records.sortedBy { it.first == "appointments" }) col(c).document(id).delete().await()
        for (id in plan.notifications) col("notifications").document(id).delete().await()
        for (id in plan.claims) {
            val slot = col("openSlots").document(id).get().await()
            if (!slot.exists()) continue
            val patch = mutableMapOf<String, Any>("claimedBy" to "", "claimedByName" to "", "claimedAppointmentId" to "")
            if (slot.getString("status") == "CLAIMED") patch["status"] = "OPEN"
            slot.reference.update(patch).await()
        }
        for (id in plan.profileIds) col("people").document(id).delete().await()
        if (plan.accountUid.isNotBlank()) col("users").document(plan.accountUid).delete().await()
        audit("DELETE_PATIENT", patientId = plan.accountUid, detail = PersonDelete.auditDetail(plan))
    }

    /** Deletes stored files (fs:// refs) and their chunks, and takes them off the storage meter's tally. */
    private suspend fun removeFiles(refs: List<String>) {
        if (refs.isEmpty()) return
        val tally = tallyDoc.get().await()
        val countedUntil = tally.getLong("countedUntil") ?: 0L
        var bytes = 0L; var chunks = 0L; var count = 0L
        for (ref in refs) {
            val meta = col("files").document(ref.removePrefix("fs://"))
            val info = meta.get().await()
            val n = info.getLong("chunkCount") ?: 0L
            for (i in 0 until n) meta.collection("chunks").document(i.toString()).delete().await()
            if (info.exists()) {
                meta.delete().await()
                if ((info.getLong("createdAt") ?: 0L) <= countedUntil) { bytes += info.getLong("size") ?: 0L; chunks += n; count++ }
            }
        }
        if (tally.exists() && count > 0) {
            // Keep the storage meter right: these files were already in its tally.
            tallyDoc.set(
                mapOf("fileBytes" to FieldValue.increment(-bytes), "fileCount" to FieldValue.increment(-count),
                    "chunkCount" to FieldValue.increment(-chunks), "updatedAt" to now()),
                SetOptions.merge(),
            ).await()
        }
    }

    override fun testItems(kind: TestKind): Flow<List<TestItem>> {
        val q = if (kind == TestKind.BROADCAST) col("notifications").whereEqualTo("userId", "") else col(kind.col)
        return listen(q) { it }.map { docs -> TestItems.newestFirst(docs.mapNotNull { TestItems.item(kind, it.id, it.data.orEmpty()) }) }
    }

    override suspend fun deleteTestItem(item: TestItem): Result<Unit> = runCatching {
        if (currentUser.value?.admin != true) error("Only an Admin can delete test items.")
        val ref = col(item.kind.col).document(item.id)
        val messages = if (item.kind.sub.isBlank()) emptyList() else ref.collection(item.kind.sub).get().await().documents
        val files = if (item.kind == TestKind.CONSULT) PersonDelete.fileRefs(messages.map { it.getString("fileUrl") }) else emptyList()
        val link = TestItems.notificationLink(item.kind, item.id)
        val notes = (if (link.isBlank()) emptyList() else col("notifications").whereEqualTo("link", link).get().await().documents.map { it.id }).toMutableList()
        if (item.kind == TestKind.NOTICE) {
            val own = ref.get().await().getString("notificationId").orEmpty()
            if (own.isNotBlank() && own !in notes) notes += own
        }
        removeFiles(files)
        for (m in messages) m.reference.delete().await()
        for (id in notes) runCatching { col("notifications").document(id).delete().await() }
        ref.delete().await()
        audit("DELETE_ITEM", detail = TestItems.auditDetail(item, messages = messages.size, files = files.size, notifications = notes.size))
    }

    /** A corrected name also shows on the patient's records that still carry the old spelling. */
    private suspend fun copyNewName(before: Person, after: Person) {
        val newName = after.name.trim()
        if (before.id.isBlank() || before.name.trim() == newName) return
        for (c in listOf("appointments", "reports", "followUpRequests", "followUps", "therapyPlans")) {
            for (d in col(c).whereEqualTo("personId", before.id).get().await().documents) {
                val n = d.getString("patientName") ?: continue
                if (n.trim() == before.name.trim()) d.reference.update("patientName", newName).await()
            }
        }
    }

    override suspend fun saveScanDetails(appointment: Appointment, person: Person): Result<Unit> = runCatching {
        val ref = if (person.id.isBlank()) col("people").document() else col("people").document(person.id)
        val before = if (person.id.isBlank()) null else ref.get().await().takeIf { it.exists() }?.toPerson()
        val p = person.copy(
            id = ref.id,
            accountId = if (person.id.isBlank()) appointment.patientId else person.accountId,
            createdAt = if (person.createdAt == 0L) now() else person.createdAt,
        )
        ref.set(p.toMap(), SetOptions.merge()).await()
        col("appointments").document(appointment.id).update(
            mapOf(
                "personId" to ref.id, "patientName" to p.name.ifBlank { appointment.patientName },
                "diagnosis" to appointment.diagnosis, "indication" to appointment.indication,
                "referrerName" to appointment.referrerName, "referrerRank" to appointment.referrerRank,
                "referrerSpeciality" to appointment.referrerSpeciality, "previousScanId" to appointment.previousScanId,
                "source" to appointment.source.name, "priorityReason" to appointment.priorityReason,
                "petCategory" to appointment.petCategory,
            )
        ).await()
        if (before != null) {
            val changes = personChanges(before, p)
            if (changes.isNotEmpty()) {
                copyNewName(before, p)
                audit("EDIT_PATIENT", patientId = p.accountId, detail = "${p.name.trim()}: ${describeChanges(changes)}")
            }
        }
    }

    override suspend fun attachRequisition(appointment: Appointment, requisition: LocalFile): Result<Unit> = runCatching {
        // Saved under the same owner as the request, so a patient who uses the app can open it from their visit.
        val url = saveFile(appointment.patientId, requisition)
        col("appointments").document(appointment.id).update(mapOf("requisitionUrl" to url, "requisitionName" to requisition.name)).await()
    }

    override suspend fun addScanPatient(person: Person, appointment: Appointment, requisition: LocalFile?): Result<Unit> = runCatching {
        if (appointment.isPlanned) Rules.validateDate(appointment.dateTime, holidays().first())?.let { error(it) }
        val pRef = if (person.id.isBlank()) col("people").document() else col("people").document(person.id)
        val p = if (person.id.isBlank()) person.copy(id = pRef.id, accountId = "", addedByStaff = true, createdAt = now()) else person
        // The form is saved first: if the upload fails, no half-made patient or booking is left behind.
        val url = requisition?.let { saveFile(p.accountId, it) }.orEmpty()
        if (person.id.isBlank()) pRef.set(p.toMap()).await()
        val ref = col("appointments").document()
        val a = appointment.copy(
            requisitionUrl = url, requisitionName = requisition?.name.orEmpty(),
            id = ref.id, patientId = p.accountId, personId = p.id, patientName = p.name, createdAt = now(),
            status = if (appointment.isPlanned) AppointmentStatus.CONFIRMED else AppointmentStatus.REQUESTED,
        )
        ref.set(a.toMap()).await()
        if (a.isPlanned) notify(a.patientId, Messages.scheduledTitle(a.type), Messages.scheduledBody(a.type, a.dateTime))
        if (a.isPlanned) Messages.wardNote(a)?.let { (t, b) -> notify(a.patientId, t, b) }
    }

    override suspend fun changeTime(appointment: Appointment, newDateTime: Long): Result<Unit> = runCatching {
        if (newDateTime == appointment.dateTime) return@runCatching
        col("appointments").document(appointment.id).update(mapOf("dateTime" to newDateTime, "patientConfirmedAt" to 0L)).await()
        notify(appointment.patientId, Messages.timeChangedTitle(), Messages.timeChangedBody(appointment, newDateTime))
    }

    override suspend fun unplanAppointment(appointment: Appointment, reason: String): Result<Unit> = runCatching {
        if (!appointment.isPlanned) return@runCatching
        if (appointment.isScan && appointment.dateTime > now()) openSlotFor(appointment)
        col("appointments").document(appointment.id).update(mapOf(
            "dateTime" to 0L, "status" to AppointmentStatus.REQUESTED.name, "queueNumber" to 0, "patientConfirmedAt" to 0L,
        )).await()
        notify(appointment.patientId, Messages.unplannedTitle(), Messages.unplannedBody(appointment, reason))
    }

    override suspend fun addPersonByStaff(person: Person): Result<Unit> = runCatching {
        if (person.name.isBlank()) error("Please enter the patient's name.")
        val ref = col("people").document()
        ref.set(person.copy(id = ref.id, accountId = "", addedByStaff = true, createdAt = now()).toMap()).await()
    }

    override suspend fun moveAppointment(appointment: Appointment, newDateTime: Long, reason: String): Result<Unit> = runCatching {
        Rules.validateDate(newDateTime, holidays().first())?.let { error(it) }
        if (appointment.dateTime > now()) openSlotFor(appointment)
        col("appointments").document(appointment.id).update(mapOf("dateTime" to newDateTime, "patientConfirmedAt" to 0L)).await()
        notify(appointment.patientId, Messages.movedTitle(), Messages.movedBody(appointment, newDateTime, reason))
        Messages.wardNote(appointment)?.let { (t, b) -> notify(appointment.patientId, t, b) }
    }

    override fun followUpRequests(user: UserProfile) =
        listen(scoped("followUpRequests", user)) { it.toFollowUpRequest() }.map { l -> l.sortedByDescending { maxOf(it.createdAt, it.lastReplyAt) } }

    override fun followUpReplies(requestId: String) =
        listen(col("followUpRequests").document(requestId).collection("replies")) { it.toFollowUpReply() }.map { l -> l.sortedBy { it.createdAt } }

    override suspend fun replyFollowUp(user: UserProfile, request: FollowUpRequest, text: String, file: LocalFile?): Result<Unit> = runCatching {
        val staff = user.role == Role.STAFF
        val url = file?.let { saveFile(request.patientId, it) } ?: ""
        val reqRef = col("followUpRequests").document(request.id)
        val ref = reqRef.collection("replies").document()
        val reply = FollowUpReply(ref.id, user.uid, if (staff) user.name else request.patientName.ifBlank { user.name }, staff, text.trim(),
            url, file?.name.orEmpty(), file?.mime.orEmpty(), now())
        ref.set(reply.toMap()).await()
        val update = mutableMapOf<String, Any>("lastReplyAt" to reply.createdAt, "lastReplyBy" to user.uid)
        if (!staff && request.status == FollowUpRequestStatus.OPEN) update["status"] = FollowUpRequestStatus.ANSWERED.name
        reqRef.update(update).await()
        if (staff) notify(request.patientId, Messages.followUpReplyTitle(), Messages.followUpReplyBody(reply.text))
    }

    override suspend fun setFollowUpStatus(request: FollowUpRequest, status: FollowUpRequestStatus): Result<Unit> = runCatching {
        col("followUpRequests").document(request.id).update("status", status.name).await()
    }

    // ---------- Teleconsultation ----------
    private fun consultQuery(user: UserProfile): Query =
        if (user.role == Role.STAFF) col("consults").whereEqualTo("doctorUid", user.uid) else col("consults").whereEqualTo("patientId", user.uid)

    override fun consults(user: UserProfile) = listen(consultQuery(user)) { it.toConsult() }.map { l -> l.sortedByDescending { it.lastMessageAt } }

    override suspend fun consultsOnce(user: UserProfile): List<Consult> =
        consultQuery(user).get().await().documents.mapNotNull { runCatching { it.toConsult() }.getOrNull() }

    override fun consultMessages(consultId: String) =
        listen(col("consults").document(consultId).collection("messages")) { it.toMessage() }.map { l -> l.sortedBy { it.createdAt } }

    private suspend fun addMessage(c: Consult, m: ConsultMessage) {
        val ref = col("consults").document(c.id).collection("messages").document()
        ref.set(m.copy(id = ref.id).toMap()).await()
        col("consults").document(c.id).update(
            mapOf("lastMessageAt" to m.createdAt, "lastMessageBy" to m.fromUid, "lastMessagePreview" to Messages.preview(m.kind, m.text, m.fileName))
        ).await()
    }

    override suspend fun startConsult(user: UserProfile, person: Person, doctor: Doctor, preferredDate: Long, question: String, attachments: List<LocalFile>): Result<String> = runCatching {
        if (!doctor.canTeleconsult) error("${doctor.name} is not taking teleconsultations yet.")
        val ref = col("consults").document()
        val c = Consult(ref.id, user.uid, person.id, person.name, person.summary, doctor.id, doctor.uid, doctor.name, preferredDate, question,
            ConsultStatus.OPEN, now(), lastMessageAt = now(), lastMessageBy = user.uid)
        ref.set(c.toMap()).await()
        addMessage(c, ConsultMessage("", user.uid, person.name, false, MessageKind.TEXT, question, createdAt = now()))
        for (f in attachments) {
            val url = saveFile(user.uid, f)
            addMessage(c, ConsultMessage("", user.uid, person.name, false, MessageKind.FILE, "", url, f.name, f.mime, createdAt = now()))
        }
        ref.id
    }

    override suspend fun sendConsultMessage(user: UserProfile, consult: Consult, kind: MessageKind, text: String, file: LocalFile?, durationSec: Int, advice: Advice?): Result<Unit> = runCatching {
        val doctor = user.uid == consult.doctorUid
        val url = file?.let { saveFile(consult.patientId, it) } ?: ""
        addMessage(consult, ConsultMessage("", user.uid, if (doctor) consult.doctorName else consult.patientName, doctor, kind, text,
            url, file?.name.orEmpty(), file?.mime.orEmpty(), durationSec, advice, now()))
        if (doctor) Messages.doctorReplied(consult, kind).let { (t, b) -> notify(consult.patientId, t, b) }
    }

    override suspend fun closeConsult(user: UserProfile, consult: Consult): Result<Unit> = runCatching {
        col("consults").document(consult.id).update(mapOf("status" to ConsultStatus.CLOSED.name, "closedAt" to now(), "closedBy" to user.uid)).await()
        if (user.uid == consult.doctorUid) Messages.consultClosed(consult).let { (t, b) -> notify(consult.patientId, t, b) }
    }

    override suspend fun switchConsultDoctor(user: UserProfile, consult: Consult, doctor: Doctor): Result<String> = runCatching {
        if (!doctor.canTeleconsult) error("${doctor.name} is not taking teleconsultations yet.")
        val mine = col("consults").document(consult.id).collection("messages").get().await().documents
            .mapNotNull { runCatching { it.toMessage() }.getOrNull() }.filter { it.fromUid == consult.patientId }.sortedBy { it.createdAt }
        val ref = col("consults").document()
        val fresh = consult.copy(id = ref.id, doctorId = doctor.id, doctorUid = doctor.uid, doctorName = doctor.name, createdAt = now(),
            status = ConsultStatus.OPEN, closedAt = 0, closedBy = "", movedToDoctorName = "", preferredDate = Dates.millis(Dates.today()))
        ref.set(fresh.toMap()).await()
        for (m in mine) addMessage(fresh, m)
        col("consults").document(consult.id).update(
            mapOf("status" to ConsultStatus.CLOSED.name, "closedAt" to now(), "closedBy" to user.uid, "movedToDoctorName" to doctor.name)
        ).await()
        ref.id
    }

    override suspend fun linkDoctor(user: UserProfile, doctor: Doctor): Result<Unit> = runCatching {
        col("doctors").whereEqualTo("uid", user.uid).get().await().documents.filter { it.id != doctor.id }
            .forEach { it.reference.update("uid", "").await() }
        col("doctors").document(doctor.id).update("uid", user.uid).await()
    }

    // ---------- Therapy cycles ----------
    override fun therapyPlans(user: UserProfile) = listen(scoped("therapyPlans", user)) { it.toTherapyPlan() }.map { l -> l.sortedBy { it.patientName } }

    override suspend fun saveTherapyPlan(plan: TherapyPlan): Result<Unit> = runCatching {
        val ref = if (plan.id.isBlank()) col("therapyPlans").document() else col("therapyPlans").document(plan.id)
        val old = if (plan.id.isBlank()) null else ref.get().await().takeIf { it.exists() }?.toTherapyPlan()
        val p0 = plan.copy(id = ref.id, updatedAt = now(), updatedBy = _currentUser.value?.name.orEmpty())
        val cycles = p0.cycles.map { c ->
            TherapySync.sync(p0, c, old?.cycles?.firstOrNull { it.number == c.number },
                create = { a ->
                    val aRef = col("appointments").document()
                    aRef.set(a.copy(id = aRef.id, createdAt = now()).toMap()).await()
                    aRef.id
                },
                update = { aid, change ->
                    val aRef = col("appointments").document(aid)
                    val snap = aRef.get().await()
                    if (snap.exists()) aRef.set(change(snap.toAppointment()).toMap(), SetOptions.merge()).await()
                },
                notify = { t, b -> notify(p0.patientId, t, b) },
            )
        }
        ref.set(p0.copy(cycles = cycles).toMap()).await()
    }

    override suspend fun askTherapyUpdate(plan: TherapyPlan): Result<Unit> = runCatching {
        Messages.therapyAsk(plan).let { (t, b) -> notify(plan.patientId, t, b) }
    }

    override suspend fun sendUpdate(user: UserProfile, kind: DocKind, note: String): Result<Unit> = runCatching {
        val ref = col("documents").document()
        ref.set(PatientDocument(ref.id, user.uid, user.name, kind, kind.label, "", note, now(), false).toMap()).await()
    }

    override suspend fun addHoliday(date: Long, name: String): Result<Unit> = runCatching {
        val ref = col("holidays").document()
        val holiday = Holiday(ref.id, Dates.startOfDay(date), name)
        ref.set(holiday.toMap()).await()
        // An older "we're open after all" for this day is no longer true.
        runCatching { deleteBroadcasts { it.reopens(holiday) } }
        tellEveryone(HolidayNews.closed(date, name))
    }

    override suspend fun removeHoliday(id: String): Result<Unit> = runCatching {
        val gone = col("holidays").document(id).get().await().toHoliday()
        col("holidays").document(id).delete().await()
        val left = col("holidays").get().await().documents.map { it.toHoliday() }.filter { it.id != id }
        // Take back the "We're closed on ..." message, unless another holiday still says the same.
        runCatching { deleteBroadcasts { n -> n.announces(gone) && left.none { n.announces(it) } } }
        if (HolidayNews.shouldSayOpen(gone, left)) tellEveryone(HolidayNews.open(gone))
    }

    private suspend fun deleteBroadcasts(match: (AppNotification) -> Boolean) {
        col("notifications").whereEqualTo("userId", "").get().await().documents
            .filter { match(it.toNotification()) }
            .forEach { it.reference.delete().await() }
    }
}

// ---------- Firestore mapping ----------

private inline fun <reified E : Enum<E>> enumOr(value: String?, default: E): E =
    value?.let { v -> enumValues<E>().firstOrNull { it.name == v } } ?: default

private fun DocumentSnapshot.str(key: String) = getString(key) ?: ""
private fun DocumentSnapshot.long(key: String) = getLong(key) ?: 0L

private fun UserProfile.toMap() = mapOf(
    "uid" to uid, "name" to name, "email" to email, "phone" to phone, "role" to role.name, "hospitalId" to hospitalId,
)
private fun DocumentSnapshot.toUser() = UserProfile(
    id, str("name"), str("email"), Mobile.ten(str("phone")), enumOr(getString("role"), Role.PATIENT), str("hospitalId"),
    str("staffRole"), getBoolean("admin") == true, getBoolean("mustChangePassword") == true, str("appUsed"),
)

private fun Appointment.toMap() = mapOf(
    "patientId" to patientId, "patientName" to patientName, "type" to type.name, "dateTime" to dateTime,
    "doctorName" to doctorName, "status" to status.name, "notes" to notes, "queueNumber" to queueNumber, "createdAt" to createdAt,
    "requisitionUrl" to requisitionUrl, "requisitionName" to requisitionName, "doctorId" to doctorId,
    "personId" to personId, "source" to source.name, "priorityReason" to priorityReason, "patientConfirmedAt" to patientConfirmedAt,
    "diagnosis" to diagnosis, "indication" to indication, "referrerName" to referrerName, "referrerRank" to referrerRank,
    "referrerSpeciality" to referrerSpeciality, "previousScanId" to previousScanId, "petCategory" to petCategory,
    "dischargeBy" to dischargeBy, "notBefore" to notBefore, "unavailableDates" to unavailableDates,
)
private fun DocumentSnapshot.toAppointment() = Appointment(
    id, str("patientId"), str("patientName"), enumOr(getString("type"), ServiceType.OPD_CONSULT), long("dateTime"),
    str("doctorName"), enumOr(getString("status"), AppointmentStatus.REQUESTED), str("notes"), long("queueNumber").toInt(), long("createdAt"),
    str("requisitionUrl"), str("requisitionName"), str("doctorId"),
    str("personId"), enumOr(getString("source"), PatientSource.OPD), str("priorityReason"), long("patientConfirmedAt"),
    str("diagnosis"), str("indication"), str("referrerName"), str("referrerRank"), str("referrerSpeciality"), str("previousScanId"),
    str("petCategory"), long("dischargeBy"), long("notBefore"),
    (get("unavailableDates") as? List<*>).orEmpty().mapNotNull { (it as? Number)?.toLong() },
    str("statusBy"),
)

private fun OpenSlot.toMap() = mapOf(
    "type" to type.name, "dateTime" to dateTime, "doctorName" to doctorName, "sourceAppointmentId" to sourceAppointmentId,
    "status" to status.name, "claimedBy" to claimedBy, "claimedByName" to claimedByName,
    "claimedAppointmentId" to claimedAppointmentId, "createdAt" to createdAt,
    "notifiedBy" to notifiedBy, "notifiedByName" to notifiedByName, "notifiedAt" to notifiedAt, "notifiedCount" to notifiedCount,
)
private fun DocumentSnapshot.toSlot() = OpenSlot(
    id, enumOr(getString("type"), ServiceType.BONE_SCAN), long("dateTime"), str("doctorName"), str("sourceAppointmentId"),
    enumOr(getString("status"), SlotStatus.OPEN), str("claimedBy"), str("claimedByName"), str("claimedAppointmentId"), long("createdAt"),
    str("notifiedBy"), str("notifiedByName"), long("notifiedAt"), long("notifiedCount").toInt(),
)

private fun ChangeRequest.toMap() = mapOf(
    "appointmentId" to appointmentId, "patientId" to patientId, "patientName" to patientName, "appointmentLabel" to appointmentLabel,
    "kind" to kind.name, "preferredDate" to preferredDate, "reason" to reason, "status" to status.name, "staffNote" to staffNote, "createdAt" to createdAt,
    "newDoctorId" to newDoctorId, "newDoctorName" to newDoctorName,
)
private fun DocumentSnapshot.toRequest() = ChangeRequest(
    id, str("appointmentId"), str("patientId"), str("patientName"), str("appointmentLabel"), enumOr(getString("kind"), RequestKind.RESCHEDULE),
    long("preferredDate"), str("reason"), enumOr(getString("status"), RequestStatus.PENDING), str("staffNote"), long("createdAt"),
    str("newDoctorId"), str("newDoctorName"),
)

private fun Report.toMap() = mapOf(
    "patientId" to patientId, "appointmentId" to appointmentId, "title" to title, "summary" to summary, "fileUrl" to fileUrl, "readyAt" to readyAt,
    "patientName" to patientName, "personId" to personId, "type" to type,
    "collectedAt" to collectedAt, "collectedBy" to collectedBy, "collectedByMobile" to collectedByMobile,
)
private fun DocumentSnapshot.toReport() = Report(
    id, str("patientId"), str("appointmentId"), str("title"), str("summary"), str("fileUrl"), long("readyAt"),
    str("patientName"), str("personId"), str("type"), long("collectedAt"), str("collectedBy"), Mobile.ten(str("collectedByMobile")),
    long("openedAt"), long("archivedAt"), str("archivedIn"), long("reRequestedAt"),
)

private fun Person.toMap() = mapOf(
    "accountId" to accountId, "name" to name, "sex" to sex.name, "age" to age, "mobility" to mobility.name,
    "category" to category.name, "servingName" to servingName, "servingRank" to servingRank, "relation" to relation.name,
    "mobile" to mobile, "hospitalId" to hospitalId, "createdAt" to createdAt, "serviceNumber" to serviceNumber, "unit" to unit,
    "addedByStaff" to addedByStaff, "residence" to residence, "travelTime" to travelTime,
)
private fun DocumentSnapshot.toPerson() = Person(
    id, str("accountId"), str("name"), enumOr(getString("sex"), Sex.MALE), long("age").toInt(), enumOr(getString("mobility"), Mobility.WALKING),
    enumOr(getString("category"), PersonCategory.SERVICE), str("servingName"), str("servingRank"), enumOr(getString("relation"), Relation.SELF),
    Mobile.ten(str("mobile")), str("hospitalId"), long("createdAt"), str("serviceNumber"), str("unit"), getBoolean("addedByStaff") ?: false,
    str("residence"), str("travelTime"), str("mergedInto"),
    long("accountClosedAt"), str("accountEmail"), long("accountReactivatedAt"), str("accountReactivatedByName"), long("restoredAt"),
)

private fun ScanDays.toMap() = mapOf(
    "type" to type.name, "weekdays" to weekdays, "extraDates" to extraDates, "closedDates" to closedDates, "capacity" to capacity,
)
private fun DocumentSnapshot.toScanDays(): ScanDays {
    @Suppress("UNCHECKED_CAST")
    fun nums(key: String) = (get(key) as? List<Number>) ?: emptyList()
    return ScanDays(
        enumOr(getString("type") ?: id, ServiceType.PET_CT_FDG), nums("weekdays").map { it.toInt() },
        nums("extraDates").map { it.toLong() }, nums("closedDates").map { it.toLong() }, long("capacity").toInt(),
    )
}

private fun FollowUp.toMap() = mapOf(
    "appointmentId" to appointmentId, "patientId" to patientId, "personId" to personId, "patientName" to patientName,
    "type" to type.name, "histopathStatus" to histopathStatus, "investigations" to investigations,
    "presentCondition" to presentCondition, "notes" to notes, "nextDate" to nextDate, "status" to status.name,
    "updatedAt" to updatedAt, "updatedBy" to updatedBy, "source" to source, "reason" to reason,
)
private fun DocumentSnapshot.toFollowUp() = FollowUp(
    id, str("appointmentId"), str("patientId"), str("personId"), str("patientName"), enumOr(getString("type"), ServiceType.PET_CT_FDG),
    str("histopathStatus"), str("investigations"), str("presentCondition"), str("notes"), long("nextDate"),
    enumOr(getString("status"), FollowUpStatus.OPEN), long("updatedAt"), str("updatedBy"), str("source"), str("reason"),
)

private fun FollowUpRequest.toMap() = mapOf(
    "patientId" to patientId, "personId" to personId, "patientName" to patientName, "appointmentId" to appointmentId,
    "reportId" to reportId, "type" to type.name, "message" to message, "createdBy" to createdBy, "createdAt" to createdAt,
    "status" to status.name, "lastReplyAt" to lastReplyAt, "lastReplyBy" to lastReplyBy,
)
private fun DocumentSnapshot.toFollowUpRequest() = FollowUpRequest(
    id, str("patientId"), str("personId"), str("patientName"), str("appointmentId"), str("reportId"),
    enumOr(getString("type"), ServiceType.OTHER_GAMMA), str("message"), str("createdBy"), long("createdAt"),
    enumOr(getString("status"), FollowUpRequestStatus.OPEN), long("lastReplyAt"), str("lastReplyBy"),
)
private fun FollowUpReply.toMap() = mapOf(
    "fromUid" to fromUid, "fromName" to fromName, "fromStaff" to fromStaff, "text" to text,
    "fileUrl" to fileUrl, "fileName" to fileName, "mime" to mime, "createdAt" to createdAt,
)
private fun DocumentSnapshot.toFollowUpReply() = FollowUpReply(
    id, str("fromUid"), str("fromName"), getBoolean("fromStaff") ?: false, str("text"),
    str("fileUrl"), str("fileName"), str("mime"), long("createdAt"),
)

private fun PatientDocument.toMap() = mapOf(
    "patientId" to patientId, "patientName" to patientName, "kind" to kind.name, "fileName" to fileName, "fileUrl" to fileUrl,
    "note" to note, "uploadedAt" to uploadedAt, "reviewed" to reviewed,
)
private fun DocumentSnapshot.toDocument() = PatientDocument(
    id, str("patientId"), str("patientName"), enumOr(getString("kind"), DocKind.OTHER), str("fileName"), str("fileUrl"),
    str("note"), long("uploadedAt"), getBoolean("reviewed") ?: false,
)

private fun Doctor.toMap() = mapOf(
    "name" to name, "designation" to designation, "opdDays" to opdDays, "hours" to hours, "availableToday" to availableToday, "note" to note,
    "uid" to uid, "teleAvailable" to teleAvailable, "teleDays" to replyDays, "teleNote" to teleNote,
)
private fun DocumentSnapshot.toDoctor(): Doctor {
    @Suppress("UNCHECKED_CAST")
    val days = (get("opdDays") as? List<Number>)?.map { it.toInt() } ?: emptyList()
    @Suppress("UNCHECKED_CAST")
    val teleDays = (get("teleDays") as? List<Number>)?.map { it.toInt() } ?: emptyList()
    val inToday = getBoolean("availableToday") ?: true
    // Doctors saved before teleconsultation had its own availability keep what they had: the same on/off and the OPD days.
    return Doctor(id, str("name"), str("designation"), days, str("hours"), inToday, str("note"), str("uid"),
        teleAvailable = getBoolean("teleAvailable") ?: inToday, teleDays = teleDays, teleNote = str("teleNote"))
}

private fun Holiday.toMap() = mapOf("date" to date, "name" to name)
private fun DocumentSnapshot.toHoliday() = Holiday(id, long("date"), str("name"))

private fun AppNotification.toMap() = mapOf(
    "userId" to userId, "title" to title, "body" to body, "createdAt" to createdAt, "read" to read,
)
private fun DocumentSnapshot.toNotification() = AppNotification(
    id, str("userId"), str("title"), str("body"), long("createdAt"), getBoolean("read") ?: false, str("link"),
)

private fun Consult.toMap() = mapOf(
    "patientId" to patientId, "personId" to personId, "patientName" to patientName, "patientSummary" to patientSummary,
    "doctorId" to doctorId, "doctorUid" to doctorUid, "doctorName" to doctorName, "preferredDate" to preferredDate,
    "question" to question, "status" to status.name, "createdAt" to createdAt, "closedAt" to closedAt, "closedBy" to closedBy,
    "movedToDoctorName" to movedToDoctorName, "lastMessageAt" to lastMessageAt, "lastMessageBy" to lastMessageBy,
    "lastMessagePreview" to lastMessagePreview,
)
private fun DocumentSnapshot.toConsult() = Consult(
    id, str("patientId"), str("personId"), str("patientName"), str("patientSummary"), str("doctorId"), str("doctorUid"), str("doctorName"),
    long("preferredDate"), str("question"), enumOr(getString("status"), ConsultStatus.OPEN), long("createdAt"), long("closedAt"),
    str("closedBy"), str("movedToDoctorName"), long("lastMessageAt"), str("lastMessageBy"), str("lastMessagePreview"),
)

private fun Advice.toMap() = mapOf(
    "investigations" to investigations, "advice" to advice, "followUp" to followUp,
    "medicines" to medicines.map { mapOf("name" to it.name, "dose" to it.dose, "frequency" to it.frequency, "duration" to it.duration) },
)
@Suppress("UNCHECKED_CAST")
private fun adviceFrom(m: Map<String, Any?>?): Advice? = m?.let {
    Advice(
        it["investigations"] as? String ?: "",
        (it["medicines"] as? List<Map<String, Any?>>)?.map { x ->
            Medicine(x["name"] as? String ?: "", x["dose"] as? String ?: "", x["frequency"] as? String ?: "", x["duration"] as? String ?: "")
        } ?: emptyList(),
        it["advice"] as? String ?: "",
        it["followUp"] as? String ?: "",
    )
}

private fun ConsultMessage.toMap() = mapOf(
    "fromUid" to fromUid, "fromName" to fromName, "fromDoctor" to fromDoctor, "kind" to kind.name, "text" to text,
    "fileUrl" to fileUrl, "fileName" to fileName, "mime" to mime, "durationSec" to durationSec,
    "advice" to advice?.toMap(), "createdAt" to createdAt,
)
@Suppress("UNCHECKED_CAST")
private fun DocumentSnapshot.toMessage() = ConsultMessage(
    id, str("fromUid"), str("fromName"), getBoolean("fromDoctor") ?: false, enumOr(getString("kind"), MessageKind.TEXT), str("text"),
    str("fileUrl"), str("fileName"), str("mime"), long("durationSec").toInt(), adviceFrom(get("advice") as? Map<String, Any?>), long("createdAt"),
)

private fun TherapyPlan.toMap() = mapOf(
    "patientId" to patientId, "personId" to personId, "patientName" to patientName, "type" to type.name, "totalCycles" to totalCycles,
    "cycles" to cycles.map { mapOf("number" to it.number, "date" to it.date, "status" to it.status.name, "appointmentId" to it.appointmentId, "note" to it.note) },
    "investigationsNeeded" to investigationsNeeded, "notes" to notes, "active" to active, "updatedAt" to updatedAt, "updatedBy" to updatedBy,
)
@Suppress("UNCHECKED_CAST")
private fun DocumentSnapshot.toTherapyPlan() = TherapyPlan(
    id, str("patientId"), str("personId"), str("patientName"), enumOr(getString("type"), ServiceType.LU177_PSMA), long("totalCycles").toInt(),
    ((get("cycles") as? List<Map<String, Any?>>) ?: emptyList()).map { m ->
        TherapyCycle(
            (m["number"] as? Number)?.toInt() ?: 1, (m["date"] as? Number)?.toLong() ?: 0L,
            enumOr(m["status"] as? String, CycleStatus.PLANNED), m["appointmentId"] as? String ?: "", m["note"] as? String ?: "",
        )
    },
    str("investigationsNeeded"), str("notes"), getBoolean("active") ?: true, long("updatedAt"), str("updatedBy"),
)
