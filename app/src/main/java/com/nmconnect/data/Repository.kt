package com.nmconnect.data

import android.app.Activity
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.first

/**
 * Everything the app reads and writes goes through this interface.
 * [DemoRepository] keeps sample data in memory; [FirebaseRepository] uses Firebase
 * Auth, Firestore and Storage so patients and staff share the same live data.
 *
 * List flows are scoped to the signed-in user: a patient sees only their own
 * records, staff see the whole department.
 */
interface Repository {
    val isDemo: Boolean
    val currentUser: StateFlow<UserProfile?>

    suspend fun signIn(email: String, password: String): Result<UserProfile>
    /** Creates the login and the first patient profile. */
    suspend fun registerPatient(email: String, password: String, person: Person): Result<UserProfile>
    suspend fun signOut()
    suspend fun sendPasswordReset(email: String): Result<Unit>
    /** The signed-in person changes their own password (checked against [current]) and clears mustChangePassword. */
    suspend fun changePassword(current: String, new: String): Result<Unit>
    /** Checks the signed-in person's password without changing anything (before fingerprint sign-in is turned on). */
    suspend fun verifyPassword(password: String): Result<Unit> = Result.success(Unit)

    // Mobile number sign-in (patients). sendOtp returns true if the phone was verified
    // instantly without needing the code; verifyOtp returns null for a new patient who
    // still has to tell us their name (completePatientProfile).
    suspend fun sendOtp(activity: Activity, phoneE164: String): Result<Boolean>
    suspend fun verifyOtp(code: String): Result<UserProfile?>
    suspend fun completePatientProfile(name: String, hospitalId: String): Result<UserProfile>

    // Google sign-in (patient app). signInWithGoogle returns null for a new patient, who then
    // gives their name and mobile number (completeGoogleProfile). Demo mode has no Google sign-in.
    suspend fun signInWithGoogle(idToken: String): Result<UserProfile?> =
        Result.failure(UnsupportedOperationException("Google sign-in isn't available in this version."))
    suspend fun completeGoogleProfile(person: Person): Result<UserProfile> =
        Result.failure(UnsupportedOperationException("Google sign-in isn't available in this version."))

    // Closing and restoring the app account (round 24; same steps as web/src/accountClose.ts).
    /**
     * Patient: closes their own app account. Nothing they or staff added is deleted: their profiles are marked
     * closed (staff see it), closedAccounts/{email} remembers the login when it has an email, then the login itself
     * is removed and the phone signs out. If removing the login fails, the marks are taken back.
     */
    suspend fun closeMyAccount(): Result<Unit> = Result.failure(UnsupportedOperationException("Not available in this version."))
    /** The signed-in login's email and whether it is verified (Google: always); null with no email (mobile number). */
    fun loginEmail(): Pair<String, Boolean>? = null
    /** Sends Firebase's "confirm your email" message. */
    suspend fun sendEmailCheck(): Result<Unit> = Result.success(Unit)
    /** Looks again whether the email is confirmed (and refreshes the sign-in so the rules see it). */
    suspend fun emailConfirmed(): Boolean = true
    /** A closed account this login may bring back (same email, a different login, not yet brought back), or null. */
    suspend fun findClosedAccount(): ClosedAccount? = null
    /** Brings a closed account's records over to the signed-in patient. Returns how many records moved. */
    suspend fun restoreAccount(closed: ClosedAccount): Result<Int> = Result.failure(UnsupportedOperationException("Not available"))
    /** First Google sign-in that chose "Bring back my earlier details": makes the profile from the old account. */
    suspend fun restoreGoogle(closed: ClosedAccount): Result<UserProfile> = Result.failure(UnsupportedOperationException("Not available"))
    /**
     * Staff: the patient asked to use the app again. Marks the account reactivated (closedAccounts and every profile
     * of the account) and writes REACTIVATE_ACCOUNT in the access log. Sends nothing: staff email the links themselves.
     */
    suspend fun reactivateAccount(person: Person): Result<Unit> = Result.failure(UnsupportedOperationException("Not available"))

    fun appointments(user: UserProfile): Flow<List<Appointment>>
    /** One fresh read of the user's appointments, for background reminders. */
    suspend fun appointmentsOnce(user: UserProfile): List<Appointment> = appointments(user).first()
    fun changeRequests(user: UserProfile): Flow<List<ChangeRequest>>
    fun reports(user: UserProfile): Flow<List<Report>>
    fun documents(user: UserProfile): Flow<List<PatientDocument>>
    fun notifications(user: UserProfile): Flow<List<AppNotification>>
    fun doctors(): Flow<List<Doctor>>
    fun holidays(): Flow<List<Holiday>>
    /** Staff only. */
    fun patients(): Flow<List<UserProfile>>

    // Patient actions
    /** OPD visit with a chosen doctor, date and time. */
    suspend fun requestAppointment(user: UserProfile, person: Person, type: ServiceType, dateTime: Long, notes: String, doctor: Doctor? = null): Result<Unit>
    /** Scan request with the requisition form; the department plans the date later. */
    suspend fun requestScan(
        user: UserProfile, person: Person, type: ServiceType, requisition: LocalFile, notes: String,
        source: PatientSource, priorityReason: String,
        /** Scan details the patient filled in (diagnosis, referrer, indication, previous scan ID, PET category). */
        details: Appointment = Appointment(),
    ): Result<Unit>
    /** Patient profiles under this login (staff: everyone). */
    fun people(user: UserProfile): Flow<List<Person>>
    suspend fun savePerson(user: UserProfile, person: Person): Result<Unit>
    /** Patient says "yes, I'll come". */
    suspend fun confirmAttendance(appointment: Appointment): Result<Unit>
    fun scanDays(): Flow<List<ScanDays>>
    /** Staff see every open or claimed time; a patient sees open times and only their own claims. */
    fun openSlots(user: UserProfile): Flow<List<OpenSlot>>
    /** Patient asks for a freed slot for their waiting request. */
    suspend fun claimSlot(user: UserProfile, slot: OpenSlot, waiting: Appointment): Result<Unit>
    suspend fun submitChangeRequest(user: UserProfile, appointment: Appointment, kind: RequestKind, preferredDate: Long, reason: String, newDoctor: Doctor? = null): Result<Unit>
    suspend fun uploadDocument(user: UserProfile, kind: DocKind, file: LocalFile, note: String): Result<Unit>
    suspend fun markNotificationRead(id: String)
    /** Records on the patient's own users/{uid} doc which privacy note version they accepted, and when. */
    suspend fun recordPrivacyAccepted(version: String)
    /** Patient: which app this account uses ("ANDROID" here), so staff know who to phone when a report is ready. */
    suspend fun recordAppUsed(app: String)
    /** Patient: the first time a report is opened (lets staff archive it sooner). */
    suspend fun markReportOpened(report: Report)
    /** Patient: asks to have an archived report back in the app. */
    suspend fun askReportAgain(report: Report): Result<Unit>
    /** Staff: the storage tally kept by the web dashboard (appMeta/storage); empty if none yet. */
    fun storage(): Flow<List<StorageTally>>
    /** Staff: adds new files to the storage tally; [full] counts everything again. */
    suspend fun refreshStorage(full: Boolean = false): Result<Unit> = Result.success(Unit)
    /** Admin: how old a report must be before it can be archived (opened or collected / never opened). */
    suspend fun saveArchiveDays(seen: Int, unseen: Int): Result<Unit>
    /** Admin: removes PDFs that are saved in [archiveName] from the app. The report entries stay. */
    suspend fun freeArchived(items: List<ArchivedPdf>, archiveName: String): Result<Unit>
    /** Staff: puts an archived report's PDF back and tells the patient. */
    suspend fun restoreReport(report: Report, file: LocalFile): Result<Unit>
    /** Staff: Settings → FDG planning (settings/fdgPlanning) as stored; empty until an Admin saves it (round 18). */
    fun fdgSettings(): Flow<List<Map<String, Any?>>> = kotlinx.coroutines.flow.flowOf(emptyList())
    /**
     * Admin: saves Settings → FDG planning, sets the FDG calendar limit to the two pools added up, and writes the
     * access log (FDG_SETTINGS) with what changed.
     */
    suspend fun saveFdgSettings(before: FdgSuggest.Rules, after: FdgSuggest.Rules, byName: String): Result<Unit> =
        Result.failure(UnsupportedOperationException("Not available"))

    // Staff actions
    suspend fun scheduleAppointment(patient: UserProfile, type: ServiceType, dateTime: Long, doctorName: String, notes: String): Result<Unit>
    suspend fun updateAppointmentStatus(appointment: Appointment, status: AppointmentStatus, queueNumber: Int = appointment.queueNumber): Result<Unit>
    suspend fun resolveChangeRequest(request: ChangeRequest, approve: Boolean, staffNote: String): Result<Unit>
    suspend fun publishReport(appointment: Appointment, summary: String, file: LocalFile?): Result<Unit>
    /** Loads a file saved by [uploadDocument] or [publishReport], from its `fileUrl` reference. */
    suspend fun fetchFile(ref: String): Result<LocalFile>
    /**
     * Adds an entry to the staff audit log (auditLog collection): who opened a patient's file or took a list
     * out of the app, or who added a patient and gave, moved or cancelled an appointment. Best effort and staff
     * only; never blocks the action. The actions and their words are in [AuditLog].
     */
    fun audit(action: String, fileRef: String = "", fileName: String = "", patientId: String = "", detail: String = "") {}
    /** Admin only: the latest [max] access log entries, newest first. Empty where the log can't be read. */
    fun auditLog(max: Int = 200): Flow<List<AuditEntry>> = kotlinx.coroutines.flow.flowOf(emptyList())
    suspend fun markDocumentReviewed(document: PatientDocument): Result<Unit>
    suspend fun saveDoctor(doctor: Doctor): Result<Unit>
    suspend fun deleteDoctor(id: String): Result<Unit>
    /** Give waiting requests a date (several similar scans can be planned together). */
    suspend fun planAppointments(appointments: List<Appointment>, dateTime: Long, doctorName: String): Result<Unit>
    /** Staff: FDG auto-suggest limits (round 9): where the patient is, urgent reason, expected discharge, not before, days the patient can't come. */
    suspend fun setPlanLimits(appointment: Appointment, source: PatientSource, priorityReason: String, dischargeBy: Long, notBefore: Long, unavailableDates: List<Long>): Result<Unit>
    /** Confirm a claimed slot for the patient who asked for it, or release it back to OPEN. */
    suspend fun resolveSlot(slot: OpenSlot, confirm: Boolean): Result<Unit>
    suspend fun withdrawSlot(slot: OpenSlot): Result<Unit>
    /** Staff pressed Notify on a NEW freed slot: it opens and waiting patients are told. Once only. Returns how many were told. */
    suspend fun notifySlot(slot: OpenSlot): Result<Int>
    suspend fun saveScanDays(days: ScanDays): Result<Unit>
    suspend fun markReportCollected(report: Report, collectedBy: String, mobile: String): Result<Unit>
    fun followUps(): Flow<List<FollowUp>>
    suspend fun saveFollowUp(followUp: FollowUp): Result<Unit>
    /** Sends the patient a gentle follow-up request they can answer in the app. */
    suspend fun askForFollowUp(appointment: Appointment, message: String = Messages.FOLLOW_UP_DEFAULT): Result<Unit>
    /** Staff: saves the patient's details and the scan details; links a new profile to the appointment if it had none. */
    suspend fun saveScanDetails(appointment: Appointment, person: Person): Result<Unit>
    /**
     * Staff: attach a requisition form to a scan request that is already on the list, e.g. one added on the web
     * dashboard without a form, or a clearer copy of the form. The earlier file, if any, is kept.
     */
    suspend fun attachRequisition(appointment: Appointment, requisition: LocalFile): Result<Unit>
    /** Staff: adds a patient for a scan by hand (an app patient's profile, or a new patient without the app). */
    suspend fun addScanPatient(person: Person, appointment: Appointment, requisition: LocalFile? = null): Result<Unit>
    /** Staff: moves a planned appointment to another day and tells the patient gently. */
    suspend fun moveAppointment(appointment: Appointment, newDateTime: Long, reason: String): Result<Unit>
    /** Staff: take a planned scan off its date and back onto the "to be planned" list; the patient is told gently. */
    /** Staff: change only the reporting time on the same day (OPD patients); the patient is told. */
    suspend fun changeTime(appointment: Appointment, newDateTime: Long): Result<Unit>
    suspend fun unplanAppointment(appointment: Appointment, reason: String): Result<Unit>
    /** Staff at reception: register a patient without the app (no scan yet). */
    suspend fun addPersonByStaff(person: Person): Result<Unit>
    /**
     * Staff correct a patient's details (typos in name, mobile, age, sex...). Only the patient fields change, never the
     * app account or link details. A corrected name is copied to their scans, reports, follow-ups and therapy plans,
     * and each change is written to the audit log (EDIT_PATIENT).
     */
    suspend fun editPersonByStaff(before: Person, after: Person): Result<Unit>
    /** Admin only: gathers what Delete test patient would remove (nothing changes). */
    suspend fun planDeletePerson(person: Person): Result<DeletePlan>
    /** Admin only: deletes what [planDeletePerson] gathered, then writes DELETE_PATIENT in the audit log. */
    suspend fun deletePerson(plan: DeletePlan): Result<Unit>
    /** Admin only: the items of one kind that can be removed as test items, newest first (round 23). */
    fun testItems(kind: TestKind): Flow<List<TestItem>> = kotlinx.coroutines.flow.flowOf(emptyList())
    /**
     * Admin only: deletes one test item with its messages, replies or comments, its files and its notifications,
     * then writes DELETE_ITEM in the access log.
     */
    suspend fun deleteTestItem(item: TestItem): Result<Unit> = Result.failure(UnsupportedOperationException("Not available here."))

    // Follow-up requests (patient sees their own; staff see all)
    fun followUpRequests(user: UserProfile): Flow<List<FollowUpRequest>>
    fun followUpReplies(requestId: String): Flow<List<FollowUpReply>>
    suspend fun replyFollowUp(user: UserProfile, request: FollowUpRequest, text: String, file: LocalFile?): Result<Unit>
    suspend fun setFollowUpStatus(request: FollowUpRequest, status: FollowUpRequestStatus): Result<Unit>
    // Teleconsultation (patient and their doctor only)
    fun consults(user: UserProfile): Flow<List<Consult>>
    suspend fun consultsOnce(user: UserProfile): List<Consult> = consults(user).first()
    fun consultMessages(consultId: String): Flow<List<ConsultMessage>>
    /** Patient starts a teleconsultation; returns the new consult id. */
    suspend fun startConsult(user: UserProfile, person: Person, doctor: Doctor, preferredDate: Long, question: String, attachments: List<LocalFile>): Result<String>
    suspend fun sendConsultMessage(user: UserProfile, consult: Consult, kind: MessageKind, text: String, file: LocalFile?, durationSec: Int = 0, advice: Advice? = null): Result<Unit>
    suspend fun closeConsult(user: UserProfile, consult: Consult): Result<Unit>
    /** Patient moves an open consultation to another doctor; returns the new consult id. */
    suspend fun switchConsultDoctor(user: UserProfile, consult: Consult, doctor: Doctor): Result<String>
    /** Staff: mark this doctor profile as "me", so teleconsults for it come to this login. */
    suspend fun linkDoctor(user: UserProfile, doctor: Doctor): Result<Unit>

    // Therapy cycles
    fun therapyPlans(user: UserProfile): Flow<List<TherapyPlan>>
    /** Staff: saves the plan; creates / moves / cancels the cycle appointments and tells the patient. */
    suspend fun saveTherapyPlan(plan: TherapyPlan): Result<Unit>
    suspend fun askTherapyUpdate(plan: TherapyPlan): Result<Unit>
    /** Patient: a short written update (e.g. how they are feeling) without a file. */
    suspend fun sendUpdate(user: UserProfile, kind: DocKind, note: String): Result<Unit>

    suspend fun addHoliday(date: Long, name: String): Result<Unit>
    suspend fun removeHoliday(id: String): Result<Unit>
}
