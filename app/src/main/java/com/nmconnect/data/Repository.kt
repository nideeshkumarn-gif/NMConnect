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
    suspend fun requestAppointment(user: UserProfile, type: ServiceType, dateTime: Long, notes: String): Result<Unit>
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
    suspend fun addHoliday(date: Long, name: String): Result<Unit>
    suspend fun removeHoliday(id: String): Result<Unit>
}
