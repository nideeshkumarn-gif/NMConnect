package com.nmconnect.ui

import android.app.Activity
import android.content.Context
import android.net.Uri
import com.nmconnect.ui.common.Files
import com.nmconnect.ui.common.openUrl
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.nmconnect.NMConnectApp
import com.nmconnect.data.withoutRemovedHolidays
import com.nmconnect.data.Appointment
import com.nmconnect.data.AppointmentStatus
import com.nmconnect.data.AuditLog
import com.nmconnect.data.ChangeRequest
import com.nmconnect.data.DocKind
import com.nmconnect.data.Doctor
import com.nmconnect.data.PatientDocument
import com.nmconnect.data.Repository
import com.nmconnect.data.RequestKind
import com.nmconnect.data.ServiceType
import com.nmconnect.data.UserProfile
import com.nmconnect.data.FollowUp
import com.nmconnect.data.PatientSource
import com.nmconnect.data.Person
import com.nmconnect.data.Dates
import com.nmconnect.data.Report
import com.nmconnect.data.ScanDays
import kotlinx.coroutines.flow.combine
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

@OptIn(ExperimentalCoroutinesApi::class)
class AppViewModel : ViewModel() {
    val repo: Repository = NMConnectApp.repository
    val user: StateFlow<UserProfile?> = repo.currentUser

    private fun <T> perUser(source: (UserProfile) -> Flow<List<T>>): StateFlow<List<T>> =
        user.flatMapLatest { u -> if (u == null) flowOf(emptyList()) else source(u) }
            .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), emptyList())

    val appointments = perUser { repo.appointments(it) }
    val requests = perUser { repo.changeRequests(it) }
    val reports = perUser { repo.reports(it) }
    val documents = perUser { repo.documents(it) }
    val notifications = perUser { repo.notifications(it).combine(repo.holidays()) { list, days -> list.withoutRemovedHolidays(days) } }
    val doctors = perUser { repo.doctors() }
    val holidays = perUser { repo.holidays() }
    val openSlots = perUser { repo.openSlots(it) }
    val patients = perUser { if (it.role == com.nmconnect.data.Role.STAFF) repo.patients() else flowOf(emptyList()) }
    val followUps = perUser { if (it.role == com.nmconnect.data.Role.STAFF) repo.followUps() else flowOf(emptyList()) }
    /** Staff: storage tally (one document) kept by the web dashboard. */
    val storage = perUser { if (it.role == com.nmconnect.data.Role.STAFF) repo.storage() else flowOf(emptyList()) }
    val scanDaysSaved = perUser { repo.scanDays() }
    /** Staff: Settings → FDG planning as stored (one document, or none yet). */
    val fdgSettings = perUser { if (it.role == com.nmconnect.data.Role.STAFF) repo.fdgSettings() else flowOf(emptyList()) }
    val consults = perUser { repo.consults(it) }
    val therapyPlans = perUser { repo.therapyPlans(it) }
    val followUpRequests = perUser { repo.followUpRequests(it) }

    /** Saved scan-day settings, with the department's usual pattern for any scan not yet set. */
    val scanDays: StateFlow<List<ScanDays>> = scanDaysSaved.combine(user) { saved, _ ->
        ServiceType.entries.filter { it.category == com.nmconnect.data.ServiceCategory.PET || it.category == com.nmconnect.data.ServiceCategory.GAMMA }
            .map { t -> saved.firstOrNull { it.type == t } ?: ScanDays.default(t) }
    }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), emptyList())

    /**
     * Patient profiles under this login. Accounts made before profiles existed have none yet,
     * so they get a stand-in "self" profile from the login until they fill in their details.
     */
    val people: StateFlow<List<Person>> = user.flatMapLatest { u ->
        if (u == null) flowOf(emptyList())
        else repo.people(u).combine(flowOf(u)) { list, me ->
            if (list.isEmpty() && me.role != com.nmconnect.data.Role.STAFF)
                listOf(Person(id = "", accountId = me.uid, name = me.name, mobile = me.phone, hospitalId = me.hospitalId, age = 0))
            else list
        }
    }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), emptyList())

    private val _busy = MutableStateFlow(false)
    val busy = _busy.asStateFlow()
    private val _message = MutableStateFlow<String?>(null)
    val message = _message.asStateFlow()
    fun clearMessage() { _message.value = null }

    /** Runs a repository call, shows [success] or the error, then calls [onDone] on success. */
    private fun act(success: String?, onDone: () -> Unit = {}, block: suspend () -> Result<*>) {
        viewModelScope.launch {
            _busy.value = true
            val r = block()
            _busy.value = false
            r.onSuccess { success?.let { _message.value = it }; onDone() }
                .onFailure { _message.value = friendly(it) }
        }
    }

    /** Plain-language error text. A permission error usually means the database rules need re-publishing. */
    private fun friendly(e: Throwable): String {
        val m = e.message.orEmpty()
        return when {
            "PERMISSION_DENIED" in m -> "Sorry, this isn't available yet. The department is finishing an update; please try again later or call us."
            "UNAVAILABLE" in m || "network" in m.lowercase() -> "We couldn't reach the server. Please check your internet and try again."
            m.isBlank() -> "Something went wrong"
            else -> m
        }
    }

    private fun me(): UserProfile = user.value ?: error("Not signed in")

    fun signIn(email: String, password: String) = act(null, { _fingerprintOffer.value = email.trim() to password }) { repo.signIn(email, password) }

    /**
     * After a password sign-in, the email and password wait here (in memory only) until the person answers
     * "Sign in with your fingerprint next time?". Cleared on sign-out.
     */
    private val _fingerprintOffer = MutableStateFlow<Pair<String, String>?>(null)
    val fingerprintOffer = _fingerprintOffer.asStateFlow()
    fun clearFingerprintOffer() { _fingerprintOffer.value = null }

    /** Signs in with the email and password opened by the fingerprint. A changed password turns fingerprint sign-in off. */
    fun signInWithFingerprint(email: String, password: String) {
        viewModelScope.launch {
            _busy.value = true
            val r = repo.signIn(email, password)
            _busy.value = false
            r.onFailure { e ->
                val name = e::class.java.simpleName
                if ("InvalidCredentials" in name || "InvalidUser" in name) {
                    com.nmconnect.ui.common.FingerprintSignIn.forget()
                    _message.value = "Your password has changed since fingerprint sign-in was turned on. Please sign in with your password; the app will offer the fingerprint again."
                } else _message.value = friendly(e)
            }
        }
    }

    /** Settings: checks the password before fingerprint sign-in is turned on. */
    fun checkPassword(password: String, onOk: () -> Unit) = act(null, onOk) { repo.verifyPassword(password) }

    fun changePassword(current: String, new: String, onDone: () -> Unit) =
        act("Your password is changed. Use the new one next time you sign in.", {
            // A fingerprint sign-in saved with the old password would no longer work: offer it again with the new one.
            val email = user.value?.email.orEmpty()
            if (email.isNotBlank() && com.nmconnect.ui.common.FingerprintSignIn.savedEmail.value.equals(email, ignoreCase = true)) {
                com.nmconnect.ui.common.FingerprintSignIn.forget()
                _fingerprintOffer.value = email to new
            }
            onDone()
        }) { repo.changePassword(current, new) }
    /** Set when the patient ticks the privacy box at sign-up, so the app doesn't ask again straight after. */
    var agreedAtSignUp = false
        private set

    fun register(email: String, password: String, person: Person) {
        agreedAtSignUp = true
        act("Welcome to NMConnect, ${person.name.substringBefore(" ")}", ::acceptPrivacyNote) { repo.registerPatient(email, password, person) }
    }

    /** The patient agreed to the current privacy note (at sign-up, or once after an update). */
    fun acceptPrivacyNote() {
        val uid = repo.currentUser.value?.uid ?: return
        com.nmconnect.ui.common.PrivacySettings.markAccepted(uid)
        viewModelScope.launch { repo.recordPrivacyAccepted(com.nmconnect.data.PrivacyNote.VERSION) }
    }

    /** Patient app start: tells staff this patient uses the Android app (it alerts them when a report is ready). */
    fun recordAppUsed() { viewModelScope.launch { repo.recordAppUsed("ANDROID") } }

    fun signOut() = viewModelScope.launch { agreedAtSignUp = false; _fingerprintOffer.value = null; repo.signOut(); _phoneStep.value = PhoneStep.PHONE }

    // ----- Mobile number sign-in -----
    enum class PhoneStep { PHONE, CODE, PROFILE }
    private val _phoneStep = MutableStateFlow(PhoneStep.PHONE)
    val phoneStep = _phoneStep.asStateFlow()
    private val _phone = MutableStateFlow("")
    val phone = _phone.asStateFlow()

    fun sendOtp(activity: Activity, phoneE164: String) = viewModelScope.launch {
        _busy.value = true
        _phone.value = phoneE164
        val r = repo.sendOtp(activity, phoneE164)
        _busy.value = false
        r.onSuccess { instant ->
            if (instant) verifyOtp("")
            else {
                _phoneStep.value = PhoneStep.CODE
                _message.value = "We've sent a 6-digit code to $phoneE164"
            }
        }.onFailure { _message.value = "We couldn't send the code. Please check the number and try again." }
    }

    fun verifyOtp(code: String) = viewModelScope.launch {
        _busy.value = true
        val r = repo.verifyOtp(code)
        _busy.value = false
        r.onSuccess { profile -> if (profile == null) _phoneStep.value = PhoneStep.PROFILE }
            .onFailure { _message.value = if (repo.isDemo) it.message else "That code didn't work. Please check it and try again." }
    }

    private val _registering = MutableStateFlow(false)
    val registering = _registering.asStateFlow()
    fun setRegistering(value: Boolean) { _registering.value = value }

    fun resetPassword(email: String) = act("If that email has an account, a reset link is on its way. Please check your inbox.") {
        repo.sendPasswordReset(email.trim())
    }

    fun changeNumber() { _phoneStep.value = PhoneStep.PHONE }

    fun completeProfile(name: String, hospitalId: String) {
        agreedAtSignUp = true
        act("Welcome to NMConnect, ${name.substringBefore(" ")}", ::acceptPrivacyNote) { repo.completePatientProfile(name, hospitalId) }
    }

    // ----- Google sign-in (patient app) -----
    /** Set after a first Google sign-in: the name from the Google account, to fill in on the "about you" step. */
    private val _googleNewName = MutableStateFlow<String?>(null)
    val googleNewName = _googleNewName.asStateFlow()

    fun signInWithGoogle(activity: Activity) = viewModelScope.launch {
        _busy.value = true
        val token = com.nmconnect.ui.common.GoogleSignIn.idToken(activity)
        val r: Result<Pair<com.nmconnect.data.UserProfile?, String?>> = token.fold(
            { t -> repo.signInWithGoogle(t.idToken).map { it to t.displayName } },
            { Result.failure(it) },
        )
        _busy.value = false
        r.onSuccess { (profile, name) ->
            if (profile == null) {
                // An older account with this Google email was closed: offer "Welcome back" first (round 24).
                _googleClosed.value = repo.findClosedAccount()?.takeIf { !com.nmconnect.ui.common.RestoreChoice.saidNo(activity, it) }
                _googleNewName.value = name.orEmpty()
            }
        }
            .onFailure { e -> com.nmconnect.ui.common.GoogleSignIn.problem(e)?.let { _message.value = it } }
    }

    fun completeGoogleProfile(person: Person) {
        agreedAtSignUp = true
        act("Welcome to NMConnect, ${person.name.substringBefore(" ")}", { _googleNewName.value = null; acceptPrivacyNote() }) {
            repo.completeGoogleProfile(person)
        }
    }

    /** "Not now" on the "about you" step: signs the Google account out again. */
    fun cancelGoogleSignUp() { _googleNewName.value = null; _googleClosed.value = null; signOut() }

    // ----- Closing and restoring the app account (round 24) -----
    /** First Google sign-in whose email closed an older account: shown as "Welcome back" before "Almost there". */
    private val _googleClosed = MutableStateFlow<com.nmconnect.data.ClosedAccount?>(null)
    val googleClosed = _googleClosed.asStateFlow()

    fun restoreGoogle(closed: com.nmconnect.data.ClosedAccount) {
        agreedAtSignUp = true
        act("Welcome back. Your earlier details are here again.", { _googleNewName.value = null; _googleClosed.value = null; acceptPrivacyNote() }) {
            repo.restoreGoogle(closed)
        }
    }

    fun googleStartFresh(context: Context, closed: com.nmconnect.data.ClosedAccount) {
        com.nmconnect.ui.common.RestoreChoice.sayNo(context, closed)
        _googleClosed.value = null
    }

    /** Home: a closed account this login may bring back (null when none, or the patient said No thanks). */
    private val _closedAccount = MutableStateFlow<com.nmconnect.data.ClosedAccount?>(null)
    val closedAccount = _closedAccount.asStateFlow()
    /** The login's email isn't confirmed yet: the Home card asks to confirm it first. */
    private val _restoreNeedsEmail = MutableStateFlow(false)
    val restoreNeedsEmail = _restoreNeedsEmail.asStateFlow()

    fun checkClosedAccount(context: Context) = viewModelScope.launch {
        _closedAccount.value = repo.findClosedAccount()?.takeIf { !com.nmconnect.ui.common.RestoreChoice.saidNo(context, it) }
    }

    fun restoreNoThanks(context: Context, closed: com.nmconnect.data.ClosedAccount) {
        com.nmconnect.ui.common.RestoreChoice.sayNo(context, closed)
        _closedAccount.value = null
    }

    fun restoreAccount(closed: com.nmconnect.data.ClosedAccount) = viewModelScope.launch {
        _busy.value = true
        if (repo.loginEmail()?.second == false && !repo.emailConfirmed()) {
            _busy.value = false
            _restoreNeedsEmail.value = true
            return@launch
        }
        val r = repo.restoreAccount(closed)
        _busy.value = false
        r.onSuccess { n ->
            _closedAccount.value = null
            _restoreNeedsEmail.value = false
            _message.value = if (n > 0) "Your earlier details are back ($n record${if (n == 1) "" else "s"})." else "Your earlier details are back."
        }.onFailure { _message.value = friendly(it) }
    }

    fun sendEmailCheck() = act("We've emailed you a link. Open it, then come back and tap Bring them back.") { repo.sendEmailCheck() }

    /** More → Delete my app account. On success the app is signed out. */
    fun closeMyAccount() = act(null, { agreedAtSignUp = false; _fingerprintOffer.value = null; _phoneStep.value = PhoneStep.PHONE }) {
        repo.closeMyAccount()
    }

    /** Staff: marks a closed account reactivated; [onDone] then opens the email draft in the staff member's mail app. */
    fun reactivateAccount(person: Person, onDone: () -> Unit) =
        act("${person.name}'s app account is marked reactivated.", onDone) { repo.reactivateAccount(person) }

    fun requestOpd(person: Person, dateTime: Long, doctor: Doctor, notes: String, onDone: () -> Unit) =
        act("Request sent. We'll confirm the visit shortly.", onDone) {
            repo.requestAppointment(me(), person, ServiceType.OPD_CONSULT, dateTime, notes, doctor)
        }

    fun requestScan(
        context: Context, person: Person, type: ServiceType, requisition: Uri, notes: String,
        source: PatientSource, priorityReason: String, details: Appointment, onDone: () -> Unit,
    ) = act("Thank you, we have your request. We'll plan a date and let you know.", onDone) {
        withContext(Dispatchers.IO) { Files.read(context.applicationContext, requisition) }
            .fold({ repo.requestScan(me(), person, type, it, notes, source, priorityReason, details) }, { Result.failure<Unit>(it) })
    }

    fun savePerson(person: Person, onDone: () -> Unit) =
        act(if (person.id.isBlank()) "Added ${person.name.substringBefore(" ")}" else "Saved", onDone) { repo.savePerson(me(), person) }

    /** Patient opens a report: remember the first time (quietly). */
    fun openReport(context: Context, report: Report) {
        openFile(context, report.fileUrl)
        viewModelScope.launch { repo.markReportOpened(report) }
    }

    fun askReportAgain(report: Report) =
        act("Thank you. We'll put it back for you soon.") { repo.askReportAgain(report) }

    fun confirmAttendance(a: Appointment) =
        act("Thank you for confirming. We'll be ready for you.") { repo.confirmAttendance(a) }

    // ----- Staff: planning, collection, follow-up -----
    fun saveScanDays(days: ScanDays) = act("Scan days updated") { repo.saveScanDays(days) }
    fun saveFdgSettings(before: com.nmconnect.data.FdgSuggest.Rules, after: com.nmconnect.data.FdgSuggest.Rules) =
        act("FDG planning settings saved") { repo.saveFdgSettings(before, after, user.value?.name.orEmpty()) }
    fun markCollected(report: Report, by: String, mobile: String, onDone: () -> Unit) =
        act("Marked as collected", onDone) { repo.markReportCollected(report, by, mobile) }
    fun saveFollowUp(f: FollowUp, onDone: () -> Unit) = act("Follow-up saved", onDone) { repo.saveFollowUp(f) }
    fun askForFollowUp(a: Appointment, message: String = com.nmconnect.data.Messages.FOLLOW_UP_DEFAULT) =
        act("Sent to the patient. Their reply will appear under Follow-up requests.") { repo.askForFollowUp(a, message) }
    fun saveScanDetails(a: Appointment, p: Person, onDone: () -> Unit = {}) =
        act("Details saved", onDone) { repo.saveScanDetails(a, p) }
    fun attachRequisition(context: Context, a: Appointment, requisition: Uri, onDone: () -> Unit = {}) =
        act(if (a.requisitionUrl.isBlank()) "Requisition form added" else "Requisition form replaced", onDone) {
            withContext(Dispatchers.IO) { Files.read(context.applicationContext, requisition) }
                .fold({ repo.attachRequisition(a, it) }, { Result.failure<Unit>(it) })
        }
    fun addScanPatient(context: Context, p: Person, a: Appointment, requisition: Uri?, onDone: () -> Unit = {}) =
        act(if (a.isPlanned) "Added to ${Dates.date(a.dateTime)}" else "Added to the waiting list", onDone) {
            (if (requisition == null) repo.addScanPatient(p, a)
            else withContext(Dispatchers.IO) { Files.read(context.applicationContext, requisition) }
                .fold({ repo.addScanPatient(p, a, it) }, { Result.failure<Unit>(it) }))
                .onSuccess {
                    if (p.id.isBlank()) log("ADD_PATIENT", AuditLog.added(p.name))
                    if (a.isPlanned) log("BOOK", AuditLog.booked(p.name, a.type, a.dateTime)) else log("WAITLIST", AuditLog.waitlisted(p.name, a.type))
                }
        }
    fun moveAppointment(a: Appointment, newDateTime: Long, reason: String, onDone: () -> Unit = {}) =
        act("Moved. The patient has been told.", onDone) {
            repo.moveAppointment(a, newDateTime, reason).onSuccess { log("CHANGE_DATE", AuditLog.moved(a, newDateTime, reason)) }
        }
    fun changeTime(a: Appointment, newDateTime: Long, onDone: () -> Unit = {}) =
        act("Time changed. The patient has been told.", onDone) {
            repo.changeTime(a, newDateTime).onSuccess { log("CHANGE_TIME", AuditLog.moved(a, newDateTime)) }
        }
    fun unplan(a: Appointment, reason: String, onDone: () -> Unit = {}) =
        act("${a.patientName} is back on the to-be-planned list.", onDone) {
            repo.unplanAppointment(a, reason).onSuccess { log("UNPLAN", AuditLog.unplanned(a, reason)) }
        }
    fun addPersonByStaff(p: Person, onDone: () -> Unit = {}) =
        act("${p.name} registered.", onDone) { repo.addPersonByStaff(p).onSuccess { log("ADD_PATIENT", AuditLog.added(p.name)) } }
    fun editPersonByStaff(before: Person, after: Person, onDone: () -> Unit = {}) =
        act("${after.name.trim()}'s details saved.", onDone) { repo.editPersonByStaff(before, after) }

    /** Admin: what Delete test patient would remove; [onPlan] gets it, or the error is shown. */
    fun planDeletePerson(person: Person, onPlan: (com.nmconnect.data.DeletePlan) -> Unit) =
        act(null) { repo.planDeletePerson(person).onSuccess(onPlan) }
    fun deletePerson(plan: com.nmconnect.data.DeletePlan, onDone: () -> Unit = {}) =
        act("${plan.name} deleted.", onDone) { repo.deletePerson(plan) }

    /** Admin: items of one kind that can be removed as test items. */
    fun testItems(kind: com.nmconnect.data.TestKind) = repo.testItems(kind)
    fun deleteTestItem(item: com.nmconnect.data.TestItem, onDone: () -> Unit = {}) =
        act("Deleted. It is in the access log.", onDone) { repo.deleteTestItem(item) }

    // ----- Follow-up requests -----
    fun followUpReplies(id: String) = repo.followUpReplies(id)
    fun replyFollowUp(context: Context, r: com.nmconnect.data.FollowUpRequest, text: String, uri: Uri?, onDone: () -> Unit = {}) =
        act(if (me().role == com.nmconnect.data.Role.STAFF) "Reply sent" else "Thank you, we've received it.", onDone) {
            val file = if (uri == null) null else withContext(Dispatchers.IO) { Files.read(context.applicationContext, uri) }.getOrElse { return@act Result.failure<Unit>(it) }
            repo.replyFollowUp(me(), r, text, file)
        }
    fun setFollowUpStatus(r: com.nmconnect.data.FollowUpRequest, status: com.nmconnect.data.FollowUpRequestStatus) =
        act(null) { repo.setFollowUpStatus(r, status) }

    fun claimSlot(slot: com.nmconnect.data.OpenSlot, waiting: Appointment) =
        act("Lovely, we've noted that you'd like this time. We'll confirm it shortly.") { repo.claimSlot(me(), slot, waiting) }

    /**
     * A plan or move made by dragging in Planning waits 6 seconds before it is saved, so Undo can take it back
     * before anything is written or sent to the patient. A new drop saves the one before it straight away.
     */
    data class PendingDrop(val appointmentId: String, val text: String, val save: () -> Unit)
    private val _pendingDrop = MutableStateFlow<PendingDrop?>(null)
    val pendingDrop: StateFlow<PendingDrop?> = _pendingDrop.asStateFlow()
    private var dropTimer: kotlinx.coroutines.Job? = null
    fun dropLater(appointmentId: String, text: String, save: () -> Unit) {
        dropTimer?.cancel(); commitDrop()
        val p = PendingDrop(appointmentId, text, save)
        _pendingDrop.value = p
        dropTimer = viewModelScope.launch { kotlinx.coroutines.delay(6_000L); if (_pendingDrop.value === p) commitDrop() }
    }
    fun commitDrop() { val p = _pendingDrop.value ?: return; _pendingDrop.value = null; p.save() }
    fun undoDrop() { dropTimer?.cancel(); _pendingDrop.value = null }

    fun plan(list: List<Appointment>, dateTime: Long, doctorName: String, onDone: () -> Unit) =
        act("Planned, and ${if (list.size == 1) "the patient has" else "${list.size} patients have"} been notified.", onDone) {
            repo.planAppointments(list, dateTime, doctorName).onSuccess { list.forEach { a -> logPlanned(a, dateTime) } }
        }

    /** Confirms suggested FDG dates, one patient at a time; each patient is told. */
    fun confirmSuggestions(list: List<Pair<Appointment, Long>>, onDone: () -> Unit = {}) =
        act(if (list.size == 1) "Planned, and the patient has been notified." else "Planned ${list.size} patients. Each has been notified.", onDone) {
            for ((a, at) in list) repo.planAppointments(listOf(a), at, "")
                .onSuccess { logPlanned(a, at) }
                .onFailure { return@act Result.failure<Unit>(Exception("${a.patientName}: ${it.message}")) }
            Result.success(Unit)
        }

    fun setPlanLimits(a: Appointment, source: com.nmconnect.data.PatientSource, priorityReason: String, dischargeBy: Long, notBefore: Long, unavailable: List<Long>, onDone: () -> Unit = {}) =
        act("Saved. The suggestion has been worked out again.", onDone) {
            repo.setPlanLimits(a, source, priorityReason, dischargeBy, notBefore, unavailable)
        }

    fun resolveSlot(slot: com.nmconnect.data.OpenSlot, confirm: Boolean) =
        act(if (confirm) "Confirmed, and the patient has been notified." else "Slot is open again.") {
            repo.resolveSlot(slot, confirm).onSuccess { if (confirm) log("BOOK", AuditLog.booked(slot.claimedByName, slot.type, slot.dateTime) + " (a freed time)") }
        }

    fun withdrawSlot(slot: com.nmconnect.data.OpenSlot) = act("Slot removed.") { repo.withdrawSlot(slot) }

    fun notifySlot(slot: com.nmconnect.data.OpenSlot) = act("Patients told. They can now ask for this time.") { repo.notifySlot(slot) }

    fun deleteDoctor(id: String) = act("Doctor removed") { repo.deleteDoctor(id) }
    fun submitChange(a: Appointment, kind: RequestKind, preferredDate: Long, reason: String, newDoctor: Doctor? = null, onDone: () -> Unit) =
        act("${kind.label} request sent to the department.", onDone) { repo.submitChangeRequest(me(), a, kind, preferredDate, reason, newDoctor) }
    fun upload(context: Context, kind: DocKind, uri: Uri, note: String, onDone: () -> Unit) =
        act("Thank you, we've received it.", onDone) {
            withContext(Dispatchers.IO) { Files.read(context.applicationContext, uri) }
                .fold({ repo.uploadDocument(me(), kind, it, note) }, { Result.failure<Unit>(it) })
        }

    /** Opens a report or document. Old-style web links open in the browser. */
    fun openFile(context: Context, ref: String) {
        if (ref.startsWith("http")) { openUrl(context, ref); return }
        viewModelScope.launch {
            _busy.value = true
            val r = repo.fetchFile(ref)
            _busy.value = false
            r.onSuccess { f ->
                runCatching { Files.open(context, f) }.onFailure { _message.value = "This phone has no app that can open this file." }
            }.onFailure { _message.value = "We couldn't load this file. Please check your internet and try again." }
        }
    }
    // ----- Teleconsultation -----
    fun messages(consultId: String) = repo.consultMessages(consultId)

    fun startConsult(context: Context, person: Person, doctor: Doctor, date: Long, question: String, files: List<Uri>, onDone: (String) -> Unit) =
        viewModelScope.launch {
            _busy.value = true
            val r = runCatching {
                val read = withContext(Dispatchers.IO) { files.map { Files.read(context.applicationContext, it).getOrThrow() } }
                repo.startConsult(me(), person, doctor, date, question, read).getOrThrow()
            }
            _busy.value = false
            r.onSuccess { _message.value = "Sent to ${doctor.name}. You'll get a message here when they reply."; onDone(it) }
                .onFailure { _message.value = friendly(it) }
        }

    fun sendText(c: com.nmconnect.data.Consult, text: String, onDone: () -> Unit) =
        act(null, onDone) { repo.sendConsultMessage(me(), c, com.nmconnect.data.MessageKind.TEXT, text, null) }

    fun sendFile(context: Context, c: com.nmconnect.data.Consult, uri: Uri) = act(null) {
        withContext(Dispatchers.IO) { Files.read(context.applicationContext, uri) }
            .fold({ repo.sendConsultMessage(me(), c, com.nmconnect.data.MessageKind.FILE, "", it) }, { Result.failure<Unit>(it) })
    }

    fun sendVoice(c: com.nmconnect.data.Consult, file: com.nmconnect.data.LocalFile, seconds: Int) =
        act(null) { repo.sendConsultMessage(me(), c, com.nmconnect.data.MessageKind.VOICE, "", file, seconds) }

    fun sendAdvice(c: com.nmconnect.data.Consult, advice: com.nmconnect.data.Advice, onDone: () -> Unit) =
        act("Advice sent", onDone) { repo.sendConsultMessage(me(), c, com.nmconnect.data.MessageKind.ADVICE, "", null, 0, advice) }

    fun closeConsult(c: com.nmconnect.data.Consult) = act("Teleconsultation closed") { repo.closeConsult(me(), c) }

    fun switchDoctor(c: com.nmconnect.data.Consult, d: Doctor, onDone: (String) -> Unit) = viewModelScope.launch {
        _busy.value = true
        val r = repo.switchConsultDoctor(me(), c, d)
        _busy.value = false
        r.onSuccess { _message.value = "Moved to ${d.name}. Your question and reports went with it."; onDone(it) }
            .onFailure { _message.value = friendly(it) }
    }

    fun linkDoctor(d: Doctor) = act("Linked. Teleconsultations for ${d.name} now come to this login.") { repo.linkDoctor(me(), d) }

    private val _playing = MutableStateFlow<String?>(null)
    val playing = _playing.asStateFlow()

    fun playVoice(context: Context, ref: String) {
        if (_playing.value == ref) { com.nmconnect.ui.common.VoicePlayer.stop(); _playing.value = null; return }
        viewModelScope.launch {
            _busy.value = true
            val r = repo.fetchFile(ref)
            _busy.value = false
            r.onSuccess { f ->
                runCatching {
                    com.nmconnect.ui.common.VoicePlayer.play(context.applicationContext, f) { _playing.value = null }
                    _playing.value = ref
                }.onFailure { _message.value = "This voice note couldn't be played." }
            }.onFailure { _message.value = "We couldn't load this voice note. Please check your internet." }
        }
    }

    // ----- Therapy cycles -----
    fun saveTherapyPlan(p: com.nmconnect.data.TherapyPlan, onDone: () -> Unit) =
        act("Therapy plan saved. The patient has been told of any new or changed dates.", onDone) { repo.saveTherapyPlan(p) }
    fun askTherapyUpdate(p: com.nmconnect.data.TherapyPlan) = act("Message sent to the patient") { repo.askTherapyUpdate(p) }
    fun sendUpdate(kind: DocKind, note: String, onDone: () -> Unit) =
        act("Thank you for letting us know. Your care team will see it.", onDone) { repo.sendUpdate(me(), kind, note) }

    fun checkReminders(context: Context) = viewModelScope.launch {
        runCatching { com.nmconnect.reminders.Reminders.check(context.applicationContext) }
    }
    fun markRead(id: String) = viewModelScope.launch { repo.markNotificationRead(id) }

    fun schedule(patient: UserProfile, type: ServiceType, dateTime: Long, doctor: String, notes: String, onDone: () -> Unit) =
        act("Scheduled and patient notified.", onDone) {
            repo.scheduleAppointment(patient, type, dateTime, doctor, notes).onSuccess { log("BOOK", AuditLog.booked(patient.name, type, dateTime)) }
        }
    fun setStatus(a: Appointment, status: AppointmentStatus, queue: Int = a.queueNumber) =
        act("${a.patientName}: ${status.label}") {
            repo.updateAppointmentStatus(a, status, queue).onSuccess { if (status != a.status) log(AuditLog.statusAction(status), AuditLog.status(a, status)) }
        }
    fun resolve(r: ChangeRequest, approve: Boolean, note: String) =
        act(if (approve) "Request approved" else "Request declined") {
            repo.resolveChangeRequest(r, approve, note).onSuccess { log("ANSWER_REQUEST", AuditLog.answered(r, approve)) }
        }

    // ----- Access log -----
    /** Writes who did what in the access log; staff only, best effort (the repository ignores it for patients). */
    private fun log(action: String, detail: String) = repo.audit(action, detail = detail)
    private fun logPlanned(a: Appointment, at: Long) =
        if (a.isPlanned) log("CHANGE_DATE", AuditLog.moved(a, at)) else log("BOOK", AuditLog.booked(a.patientName, a.type, at))
    /** Admin: the latest entries of the access log, newest first. */
    fun auditLog(max: Int = 200) = repo.auditLog(max)
    fun publishReport(context: Context, a: Appointment, summary: String, file: Uri?, onDone: () -> Unit) =
        act("Report published and patient notified.", onDone) {
            if (file == null) repo.publishReport(a, summary, null)
            else withContext(Dispatchers.IO) { Files.read(context.applicationContext, file) }
                .fold({ repo.publishReport(a, summary, it) }, { Result.failure<Unit>(it) })
        }
    fun reviewed(d: PatientDocument) = act("Marked as reviewed") { repo.markDocumentReviewed(d) }
    fun saveDoctor(d: Doctor) = act("Saved") { repo.saveDoctor(d) }
    fun addHoliday(date: Long, name: String) = act("Holiday added and patients notified.") { repo.addHoliday(date, name) }
    fun removeHoliday(id: String) = act("Holiday removed") { repo.removeHoliday(id) }

    // ----- Storage and archive -----
    fun refreshStorage() { viewModelScope.launch { repo.refreshStorage(false) } }
    fun recountStorage() = act("Storage recounted.") { repo.refreshStorage(true) }
    fun saveArchiveDays(seen: Int, unseen: Int) = act("Saved.") { repo.saveArchiveDays(seen, unseen) }
    fun freeArchived(items: List<com.nmconnect.data.ArchivedPdf>, archiveName: String, onDone: () -> Unit) =
        act(if (items.size == 1) "1 report archived." else "${items.size} reports archived.", onDone) { repo.freeArchived(items, archiveName) }
    fun restoreReport(context: Context, r: com.nmconnect.data.Report, file: Uri) =
        act("Report sent back to the patient.") {
            withContext(Dispatchers.IO) { Files.read(context.applicationContext, file) }
                .fold({ repo.restoreReport(r, it) }, { Result.failure<Unit>(it) })
        }
}
