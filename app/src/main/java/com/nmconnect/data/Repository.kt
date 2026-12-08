package com.nmconnect.data

import android.app.Activity
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.StateFlow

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
    suspend fun registerPatient(name: String, email: String, password: String, phone: String, hospitalId: String): Result<UserProfile>
    suspend fun signOut()
    suspend fun sendPasswordReset(email: String): Result<Unit>

    // Mobile number sign-in (patients). sendOtp returns true if the phone was verified
    // instantly without needing the code; verifyOtp returns null for a new patient who
    // still has to tell us their name (completePatientProfile).
    suspend fun sendOtp(activity: Activity, phoneE164: String): Result<Boolean>
    suspend fun verifyOtp(code: String): Result<UserProfile?>
    suspend fun completePatientProfile(name: String, hospitalId: String): Result<UserProfile>

    fun appointments(user: UserProfile): Flow<List<Appointment>>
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
    suspend fun requestAppointment(user: UserProfile, type: ServiceType, dateTime: Long, notes: String, doctor: Doctor? = null): Result<Unit>
    /** Scan request with the requisition form; the department plans the date later. */
    suspend fun requestScan(user: UserProfile, type: ServiceType, requisition: LocalFile, notes: String): Result<Unit>
    fun openSlots(): Flow<List<OpenSlot>>
    /** Patient asks for a freed slot for their waiting request. */
    suspend fun claimSlot(user: UserProfile, slot: OpenSlot, waiting: Appointment): Result<Unit>
    suspend fun submitChangeRequest(user: UserProfile, appointment: Appointment, kind: RequestKind, preferredDate: Long, reason: String): Result<Unit>
    suspend fun uploadDocument(user: UserProfile, kind: DocKind, file: LocalFile, note: String): Result<Unit>
    suspend fun markNotificationRead(id: String)

    // Staff actions
    suspend fun scheduleAppointment(patient: UserProfile, type: ServiceType, dateTime: Long, doctorName: String, notes: String): Result<Unit>
    suspend fun updateAppointmentStatus(appointment: Appointment, status: AppointmentStatus, queueNumber: Int = appointment.queueNumber): Result<Unit>
    suspend fun resolveChangeRequest(request: ChangeRequest, approve: Boolean, staffNote: String): Result<Unit>
    suspend fun publishReport(appointment: Appointment, summary: String, file: LocalFile?): Result<Unit>
    /** Loads a file saved by [uploadDocument] or [publishReport], from its `fileUrl` reference. */
    suspend fun fetchFile(ref: String): Result<LocalFile>
    suspend fun markDocumentReviewed(document: PatientDocument): Result<Unit>
    suspend fun saveDoctor(doctor: Doctor): Result<Unit>
    suspend fun deleteDoctor(id: String): Result<Unit>
    /** Give waiting requests a date (several similar scans can be planned together). */
    suspend fun planAppointments(appointments: List<Appointment>, dateTime: Long, doctorName: String): Result<Unit>
    /** Confirm a claimed slot for the patient who asked for it, or release it back to OPEN. */
    suspend fun resolveSlot(slot: OpenSlot, confirm: Boolean): Result<Unit>
    suspend fun withdrawSlot(slot: OpenSlot): Result<Unit>
    suspend fun addHoliday(date: Long, name: String): Result<Unit>
    suspend fun removeHoliday(id: String): Result<Unit>
}
