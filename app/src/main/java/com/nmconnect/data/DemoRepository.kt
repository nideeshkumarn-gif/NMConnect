package com.nmconnect.data

import android.app.Activity
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.update
import java.time.DayOfWeek
import java.time.LocalTime
import java.util.UUID

/**
 * Offline demo backend with sample data, used when no Firebase project is configured.
 * Data lives in memory and resets when the app is closed. No real patient data
 * should ever be entered in Demo mode.
 *
 * Sign in with patient@demo or staff@demo and any password.
 */
class DemoRepository : Repository {
    override val isDemo = true

    // Shown in the staff demo as an iPhone app user, so Report collection shows the "call" phone.
    private val demoPatient = UserProfile("p1", "Anita Sharma", "patient@demo", "9000000001", Role.PATIENT, "NM-2026-0142", appUsed = "IPHONE")
    private val demoPatient2 = UserProfile("p2", "Rahul Menon", "rahul@demo", "9000000002", Role.PATIENT, "NM-2026-0188")
    private val demoStaff = UserProfile("s1", "Dr. K. Rao", "staff@demo", "", Role.STAFF, "", staffRole = "DOCTOR", admin = true)
    private val demoStaff2 = UserProfile("s2", "Dr. S. Iyer", "iyer@demo", "", Role.STAFF, "", staffRole = "DOCTOR")

    private val users = MutableStateFlow(listOf(demoPatient, demoPatient2, demoStaff, demoStaff2))
    private val _currentUser = MutableStateFlow<UserProfile?>(null)
    override val currentUser: StateFlow<UserProfile?> = _currentUser.asStateFlow()

    private val today = Dates.today()
    private fun at(daysFromToday: Long, h: Int, m: Int = 0) = Dates.millis(today.plusDays(daysFromToday), LocalTime.of(h, m))
    private fun id() = UUID.randomUUID().toString()
    private fun now() = System.currentTimeMillis()

    private val appointments = MutableStateFlow(
        listOf(
            Appointment("a1", "p1", demoPatient.name, ServiceType.PET_CT_FDG, at(3, 9, 30), "Dr. K. Rao", AppointmentStatus.CONFIRMED, "Bring previous CT CD", 0, now(), personId = "pe1"),
            Appointment("a2", "p1", demoPatient.name, ServiceType.BONE_SCAN, at(-10, 10, 30), "Dr. S. Iyer", AppointmentStatus.REPORT_READY, "", 4, now()),
            Appointment("a3", "p1", demoPatient.name, ServiceType.I131_THERAPY, at(21, 8, 30), "Dr. K. Rao", AppointmentStatus.CONFIRMED, "Admission for 2 nights, isolation ward", 0, now()),
            Appointment("a4", "p2", demoPatient2.name, ServiceType.THYROID_SCAN, at(0, 10, 30), "Dr. S. Iyer", AppointmentStatus.CONFIRMED, "", 0, now()),
            Appointment("a5", "p2", demoPatient2.name, ServiceType.OPD_CONSULT, at(2, 11, 30), "", AppointmentStatus.REQUESTED, "Follow-up after Lu-177 cycle 2", 0, now()),
            Appointment("a6", "p1", demoPatient.name, ServiceType.RENAL_DTPA, at(1, 11, 30), "", AppointmentStatus.CANCELLED, "Gamma camera under maintenance", 0, now(), personId = "pe1"),
            Appointment("a7", "p1", demoPatient.name, ServiceType.THYROID_SCAN, 0L, "", AppointmentStatus.REQUESTED, "", 0, now() - 2 * 86_400_000L, "", "Requisition.jpg", personId = "pe1", source = PatientSource.WARD, priorityReason = "Admitted, suspected thyroiditis"),
            Appointment("a8", "p2", demoPatient2.name, ServiceType.BONE_SCAN, 0L, "", AppointmentStatus.REQUESTED, "", 0, now() - 86_400_000L, "", "Requisition.pdf", personId = "pe3"),
        )
    )
    private val people = MutableStateFlow(
        listOf(
            Person("pe1", "p1", demoPatient.name, Sex.FEMALE, 52, Mobility.WALKING, PersonCategory.SERVICE, "Vikram Sharma", "Col", Relation.SPOUSE, "9000000001", "NM-2026-0142", now()),
            Person("pe2", "p1", "Vikram Sharma", Sex.MALE, 56, Mobility.WALKING, PersonCategory.SERVICE, "Vikram Sharma", "Col", Relation.SELF, "9000000001", "", now()),
            Person("pe3", "p2", demoPatient2.name, Sex.MALE, 67, Mobility.WHEELCHAIR, PersonCategory.VETERAN, "Rahul Menon", "Sub Maj (Retd)", Relation.SELF, "9000000002", "NM-2026-0188", now()),
        )
    )
    private val scanDays = MutableStateFlow(
        ServiceType.entries.filter { it.category == ServiceCategory.PET || it.category == ServiceCategory.GAMMA }.map { ScanDays.default(it) }
    )
    private val followUps = MutableStateFlow(
        listOf(
            FollowUp("f1", "a2", "p1", "pe1", demoPatient.name, ServiceType.BONE_SCAN, "Awaited", "", "Doing well, mild back pain", "", at(20, 10), FollowUpStatus.OPEN, now(), "Dept. Front Desk"),
        )
    )
    private val consults = MutableStateFlow(
        listOf(
            Consult("c1", "p2", "pe3", demoPatient2.name, "Male, 67 y · Wheelchair bound · Veteran", "doc1", "s1", "Dr. K. Rao",
                Dates.millis(today), "PSA has gone up after cycle 2. I live far away; should I continue the therapy?", ConsultStatus.OPEN,
                now() - 3_600_000L, 0, "", "", now() - 3_600_000L, "p2", "PSA_Nov2026.pdf"),
        )
    )
    private val messages = mutableMapOf(
        "c1" to MutableStateFlow(
            listOf(
                ConsultMessage("m1", "p2", demoPatient2.name, false, MessageKind.TEXT, "PSA has gone up after cycle 2. I live far away; should I continue the therapy?", createdAt = now() - 3_600_000L),
            )
        )
    )
    private fun msgs(id: String) = messages.getOrPut(id) { MutableStateFlow(emptyList()) }
    private val therapyPlans = MutableStateFlow(
        listOf(
            TherapyPlan("tp1", "p2", "pe3", demoPatient2.name, ServiceType.LU177_PSMA, 4,
                listOf(
                    TherapyCycle(1, at(-84, 8, 30), CycleStatus.DONE), TherapyCycle(2, at(-42, 8, 30), CycleStatus.DONE),
                    TherapyCycle(3, at(14, 8, 30), CycleStatus.PLANNED, "", ""), TherapyCycle(4, 0L, CycleStatus.PLANNED),
                ),
                "CBC, KFT, LFT, PSA", "", true, now(), "Dr. K. Rao"),
        )
    )
    private val slots = MutableStateFlow(
        listOf(
            OpenSlot("os1", ServiceType.THYROID_SCAN, at(2, 10, 30), "Dr. S. Iyer", "x", SlotStatus.OPEN, "", "", "", now(), "s3", "Sr. Mary Thomas", now() - 600_000L, 1),
            // Freed but not notified yet: staff see a Notify button, patients don't see it.
            OpenSlot("os2", ServiceType.BONE_SCAN, at(3, 9, 30), "Dr. K. Rao", "y", SlotStatus.NEW, "", "", "", now()),
        )
    )
    private val requests = MutableStateFlow(
        listOf(
            ChangeRequest("r1", "a4", "p2", demoPatient2.name, ServiceType.THYROID_SCAN.label, RequestKind.RESCHEDULE, Dates.millis(today.plusDays(7)), "Travelling for work", RequestStatus.PENDING, "", now()),
        )
    )
    private val reports = MutableStateFlow(
        listOf(
            Report("rep1", "p1", "a2", ServiceType.BONE_SCAN.label, "No scintigraphic evidence of skeletal metastases. (Sample text for demo.)", "", at(-8, 15),
                demoPatient.name, "pe1", ServiceType.BONE_SCAN.name),
            // Round 10 samples: an old report ready to archive, and one already archived.
            Report("rep3", "p1", "", ServiceType.THYROID_SCAN.label, "", "fs://demo-old1", at(-130, 15),
                demoPatient.name, "pe1", ServiceType.THYROID_SCAN.name, openedAt = at(-129, 19)),
            Report("rep7", "p1", "", ServiceType.RENAL_DMSA.label, "", "", at(-300, 15),
                demoPatient.name, "pe1", ServiceType.RENAL_DMSA.name, collectedAt = at(-290, 10), collectedBy = "Self", openedAt = at(-299, 9),
                archivedAt = at(-150, 10), archivedIn = "NMConnect-reports-archive-2026-07-17-1030.zip"),
        )
    )
    private val storageTally = MutableStateFlow(
        listOf(StorageTally(fileBytes = 742L * 1024 * 1024, fileCount = 412, chunkCount = 1260, countedUntil = now(), otherDocs = 5200))
    )
    private val documents = MutableStateFlow(
        listOf(
            PatientDocument("d1", "p2", demoPatient2.name, DocKind.FOLLOW_UP_REPORT, "PSA_Nov2026.pdf", "", "PSA after cycle 2", now() - 86_400_000L, false),
        )
    )
    private val doctors = MutableStateFlow(
        listOf(
            Doctor("doc1", "Dr. K. Rao", "Professor & Head", listOf(1, 3, 5), "9:00 AM – 1:00 PM", true, "", "s1"),
            Doctor("doc2", "Dr. S. Iyer", "Associate Professor", listOf(2, 4, 6), "9:00 AM – 1:00 PM", true, "", "s2"),
            Doctor("doc3", "Dr. P. Das", "Assistant Professor", listOf(1, 2, 3, 4, 5), "2:00 PM – 4:00 PM", false, "On leave till Monday", teleAvailable = true),
        )
    )
    private val holidays = MutableStateFlow(
        listOf(
            Holiday("h1", Dates.millis(today.withMonth(12).withDayOfMonth(25)), "Christmas"),
            Holiday("h2", Dates.millis(today.plusYears(1).withMonth(1).withDayOfMonth(26)), "Republic Day"),
        )
    )
    private val notifications = MutableStateFlow(
        listOf(
            AppNotification("n1", "p1", "Your report is ready", "Your ${ServiceType.BONE_SCAN.label} report is ready. Please go over it with your doctor.", at(-8, 15), false),
            AppNotification("n2", "", "A small heads-up", "We're closed on Christmas (25 Dec). Wishing you and your family a peaceful day.", now() - 3_600_000L, false),
        )
    )

    // ---------- Auth ----------
    override suspend fun signIn(email: String, password: String): Result<UserProfile> {
        val user = users.value.firstOrNull { it.email.equals(email.trim(), ignoreCase = true) }
            ?: return Result.failure(IllegalArgumentException("Demo accounts: patient@demo or staff@demo (any password)"))
        _currentUser.value = user
        return Result.success(user)
    }

    override suspend fun changePassword(current: String, new: String): Result<Unit> = runCatching {
        val u = _currentUser.value ?: error("Please sign in again.")
        _currentUser.value = u.copy(mustChangePassword = false)
        users.update { l -> l.map { if (it.uid == u.uid) it.copy(mustChangePassword = false) else it } }
    }

    override suspend fun registerPatient(email: String, password: String, person: Person): Result<UserProfile> {
        if (users.value.any { it.email.equals(email, true) }) return Result.failure(IllegalArgumentException("Email already registered"))
        val user = UserProfile(id(), person.name, email.trim(), person.mobile, Role.PATIENT, person.hospitalId)
        users.update { it + user }
        people.update { it + person.copy(id = id(), accountId = user.uid, createdAt = now()) }
        _currentUser.value = user
        return Result.success(user)
    }

    override suspend fun signOut() { _currentUser.value = null }

    // Demo: closing keeps the profiles (marked closed, as staff would see) and removes the login. No restore offer.
    override fun loginEmail(): Pair<String, Boolean>? = _currentUser.value?.email?.takeIf { it.isNotBlank() }?.let { it to true }

    override suspend fun closeMyAccount(): Result<Unit> = runCatching {
        val u = _currentUser.value ?: error("Please sign in again.")
        val now = now()
        people.update { l -> l.map { if (it.accountId == u.uid) it.copy(accountClosedAt = now, accountEmail = u.email.lowercase()) else it } }
        users.update { l -> l.filter { it.uid != u.uid } }
        _currentUser.value = null
    }

    override suspend fun reactivateAccount(person: Person): Result<Unit> = runCatching {
        val me = _currentUser.value ?: error("Please sign in again.")
        if (!person.accountClosed) error("This patient's app account isn't closed.")
        val now = now()
        people.update { l -> l.map { if (it.accountId == person.accountId) it.copy(accountReactivatedAt = now, accountReactivatedByName = me.name) else it } }
    }

    override suspend fun sendPasswordReset(email: String): Result<Unit> = Result.success(Unit)

    private var pendingPhone = ""
    private fun digits(p: String) = Mobile.ten(p)

    override suspend fun sendOtp(activity: Activity, phoneE164: String): Result<Boolean> {
        pendingPhone = phoneE164
        return Result.success(false)
    }

    override suspend fun verifyOtp(code: String): Result<UserProfile?> {
        if (code.trim() != DEMO_OTP) return Result.failure(IllegalArgumentException("In Demo mode the code is $DEMO_OTP"))
        val user = users.value.firstOrNull { it.phone.isNotBlank() && digits(it.phone) == digits(pendingPhone) }
        _currentUser.value = user
        return Result.success(user)
    }

    override suspend fun completePatientProfile(name: String, hospitalId: String): Result<UserProfile> {
        val user = UserProfile(id(), name, "", pendingPhone, Role.PATIENT, hospitalId)
        users.update { it + user }
        _currentUser.value = user
        return Result.success(user)
    }

    companion object {
        const val DEMO_OTP = "123456"
        const val DEMO_PATIENT_PHONE = "9000000001"
    }

    // ---------- Reads ----------
    private fun <T> scoped(flow: Flow<List<T>>, user: UserProfile, owner: (T) -> String): Flow<List<T>> =
        flow.map { list -> if (user.role == Role.STAFF) list else list.filter { owner(it) == user.uid } }

    override fun appointments(user: UserProfile) = scoped(appointments, user) { it.patientId }.map { l -> l.sortedBy { it.dateTime } }
    override fun changeRequests(user: UserProfile) = scoped(requests, user) { it.patientId }.map { l -> l.sortedByDescending { it.createdAt } }
    override fun reports(user: UserProfile) = scoped(reports, user) { it.patientId }.map { l -> l.sortedByDescending { it.readyAt } }
    override fun documents(user: UserProfile) = scoped(documents, user) { it.patientId }.map { l -> l.sortedByDescending { it.uploadedAt } }
    override fun notifications(user: UserProfile): Flow<List<AppNotification>> =
        notifications.map { l -> l.filter { it.userId.isEmpty() || it.userId == user.uid }.sortedByDescending { it.createdAt } }
    override fun doctors(): Flow<List<Doctor>> = doctors
    override fun holidays(): Flow<List<Holiday>> = holidays.map { l -> l.sortedBy { it.date } }
    override fun patients(): Flow<List<UserProfile>> = users.map { l -> l.filter { it.role == Role.PATIENT } }
    override fun people(user: UserProfile): Flow<List<Person>> = scoped(people, user) { it.accountId }.map { l -> l.sortedBy { it.createdAt } }
    override fun scanDays(): Flow<List<ScanDays>> = scanDays
    override fun followUps(): Flow<List<FollowUp>> = followUps.map { l -> l.sortedByDescending { it.updatedAt } }

    // ---------- Patient actions ----------
    override suspend fun requestAppointment(user: UserProfile, person: Person, type: ServiceType, dateTime: Long, notes: String, doctor: Doctor?): Result<Unit> {
        Rules.validateDate(dateTime, holidays.value)?.let { return Result.failure(IllegalArgumentException(it)) }
        appointments.update {
            it + Appointment(id(), user.uid, person.name, type, dateTime, doctor?.name.orEmpty(), AppointmentStatus.REQUESTED, notes, 0, now(),
                doctorId = doctor?.id.orEmpty(), personId = person.id)
        }
        return Result.success(Unit)
    }

    override suspend fun requestScan(
        user: UserProfile, person: Person, type: ServiceType, requisition: LocalFile, notes: String,
        source: PatientSource, priorityReason: String, details: Appointment,
    ): Result<Unit> {
        appointments.update {
            it + Appointment(id(), user.uid, person.name, type, 0L, "", AppointmentStatus.REQUESTED, notes, 0, now(),
                requisitionUrl = keep(requisition), requisitionName = requisition.name,
                personId = person.id, source = source, priorityReason = priorityReason.trim(),
                diagnosis = details.diagnosis, indication = details.indication, referrerName = details.referrerName,
                referrerRank = details.referrerRank, referrerSpeciality = details.referrerSpeciality,
                previousScanId = details.previousScanId, petCategory = details.petCategory)
        }
        return Result.success(Unit)
    }

    override suspend fun savePerson(user: UserProfile, person: Person): Result<Unit> {
        val before = people.value.firstOrNull { person.id.isNotEmpty() && it.id == person.id }
        val p = person.copy(name = person.name.trim())
        people.update { l ->
            if (before != null) l.map { if (it.id == p.id) p else it }
            else l + p.copy(id = id(), accountId = user.uid, createdAt = now())
        }
        // A corrected name also shows on that person's scan requests and visits, as in FirebaseRepository.
        if (before != null && before.name.trim() != p.name && p.name.isNotEmpty()) {
            appointments.update { l ->
                l.map { if (it.personId == before.id && it.patientName.trim() == before.name.trim()) it.copy(patientName = p.name) else it }
            }
        }
        return Result.success(Unit)
    }

    override suspend fun confirmAttendance(appointment: Appointment): Result<Unit> {
        appointments.update { l -> l.map { if (it.id == appointment.id) it.copy(patientConfirmedAt = now()) else it } }
        return Result.success(Unit)
    }

    override fun openSlots(user: UserProfile): Flow<List<OpenSlot>> = slots.map { l -> l.sortedBy { it.dateTime } }

    override suspend fun claimSlot(user: UserProfile, slot: OpenSlot, waiting: Appointment): Result<Unit> {
        if (slots.value.firstOrNull { it.id == slot.id }?.status != SlotStatus.OPEN) {
            return Result.failure(IllegalStateException("Sorry, someone was just a little quicker. We'll keep looking for a time for you."))
        }
        slots.update { l -> l.map { if (it.id == slot.id) it.copy(status = SlotStatus.CLAIMED, claimedBy = user.uid, claimedByName = user.name, claimedAppointmentId = waiting.id) else it } }
        return Result.success(Unit)
    }

    private fun openSlotFor(a: Appointment) {
        if (!Rules.freesSlot(a)) return
        // Nobody is told until a staff member presses Notify.
        slots.update { it + OpenSlot(id(), a.type, a.dateTime, a.doctorName, a.id, SlotStatus.NEW, "", "", "", now()) }
    }

    override suspend fun notifySlot(slot: OpenSlot): Result<Int> {
        val fresh = slots.value.firstOrNull { it.id == slot.id } ?: return Result.failure(IllegalStateException("This slot is no longer there."))
        if (fresh.status != SlotStatus.NEW) return Result.failure(IllegalStateException(alreadyNotified(fresh)))
        val me = currentUser.value
        val to = Rules.slotRecipients(fresh, appointments.value)
        to.forEach { notify(it.patientId, Messages.slotOpenedTitle(), Messages.slotOpenedBody(fresh)) }
        slots.update { l -> l.map { if (it.id == slot.id) it.copy(status = SlotStatus.OPEN, notifiedBy = me?.uid.orEmpty(), notifiedByName = me?.name.orEmpty(), notifiedAt = now(), notifiedCount = to.size) else it } }
        return Result.success(to.size)
    }

    override suspend fun submitChangeRequest(user: UserProfile, appointment: Appointment, kind: RequestKind, preferredDate: Long, reason: String, newDoctor: Doctor?): Result<Unit> {
        requests.update {
            it + ChangeRequest(id(), appointment.id, user.uid, appointment.patientName.ifBlank { user.name }, appointment.type.label, kind, preferredDate, reason, RequestStatus.PENDING, "", now(),
                newDoctor?.id.orEmpty(), newDoctor?.name.orEmpty())
        }
        return Result.success(Unit)
    }

    // Demo mode keeps files in memory only; they disappear when the app closes.
    private val files = mutableMapOf<String, LocalFile>()
    private fun keep(file: LocalFile): String = "mem://" + id().also { files[it] = file }

    override suspend fun uploadDocument(user: UserProfile, kind: DocKind, file: LocalFile, note: String): Result<Unit> {
        documents.update { it + PatientDocument(id(), user.uid, user.name, kind, file.name, keep(file), note, now(), false) }
        return Result.success(Unit)
    }

    override suspend fun fetchFile(ref: String): Result<LocalFile> =
        files[ref.removePrefix("mem://")]?.let { Result.success(it) } ?: Result.failure(IllegalStateException("File not found"))

    override suspend fun markReportOpened(report: Report) {
        if (report.openedAt > 0) return
        reports.update { l -> l.map { if (it.id == report.id) it.copy(openedAt = now()) else it } }
    }

    override suspend fun askReportAgain(report: Report): Result<Unit> {
        reports.update { l -> l.map { if (it.id == report.id) it.copy(reRequestedAt = now()) else it } }
        return Result.success(Unit)
    }

    override fun storage(): Flow<List<StorageTally>> = storageTally

    override suspend fun saveArchiveDays(seen: Int, unseen: Int): Result<Unit> {
        storageTally.update { l -> l.map { it.copy(archiveAfterDays = seen, archiveUnopenedAfterDays = unseen) } }
        return Result.success(Unit)
    }

    override suspend fun freeArchived(items: List<ArchivedPdf>, archiveName: String): Result<Unit> {
        val ids = items.map { it.report.id }.toSet()
        reports.update { l -> l.map { if (it.id in ids) it.copy(fileUrl = "", archivedAt = now(), archivedIn = archiveName) else it } }
        return Result.success(Unit)
    }

    override suspend fun restoreReport(report: Report, file: LocalFile): Result<Unit> {
        val url = keep(file)
        reports.update { l -> l.map { if (it.id == report.id) it.copy(fileUrl = url, archivedAt = 0L, reRequestedAt = 0L) else it } }
        Messages.reportRestored(report).let { (t, b) -> notify(report.patientId, t, b) }
        return Result.success(Unit)
    }

    private val fdgSettingsDoc = MutableStateFlow<List<Map<String, Any?>>>(emptyList())
    override fun fdgSettings(): Flow<List<Map<String, Any?>>> = fdgSettingsDoc
    override suspend fun saveFdgSettings(before: FdgSuggest.Rules, after: FdgSuggest.Rules, byName: String): Result<Unit> {
        fdgSettingsDoc.value = listOf(after.toMap() + mapOf("updatedAt" to now(), "updatedByName" to byName))
        scanDays.update { l -> l.map { if (it.type == ServiceType.PET_CT_FDG) it.copy(capacity = after.opdPerDay + after.wardPerDay) else it } }
        return Result.success(Unit)
    }

    override suspend fun recordPrivacyAccepted(version: String) = Unit
    override suspend fun recordAppUsed(app: String) = Unit

    override suspend fun markNotificationRead(id: String) {
        notifications.update { l -> l.map { if (it.id == id) it.copy(read = true) else it } }
    }

    // ---------- Staff actions ----------
    private fun notify(userId: String, title: String, body: String) {
        if (userId.isBlank()) return
        notifications.update { it + AppNotification(id(), userId, title, body, now(), false) }
    }

    override suspend fun scheduleAppointment(patient: UserProfile, type: ServiceType, dateTime: Long, doctorName: String, notes: String): Result<Unit> {
        Rules.validateDate(dateTime, holidays.value)?.let { return Result.failure(IllegalArgumentException(it)) }
        appointments.update { it + Appointment(id(), patient.uid, patient.name, type, dateTime, doctorName, AppointmentStatus.CONFIRMED, notes, 0, now()) }
        notify(patient.uid, Messages.scheduledTitle(type), Messages.scheduledBody(type, dateTime))
        return Result.success(Unit)
    }

    override suspend fun updateAppointmentStatus(appointment: Appointment, status: AppointmentStatus, queueNumber: Int): Result<Unit> {
        if (status == AppointmentStatus.CANCELLED) openSlotFor(appointment)
        appointments.update { l -> l.map { if (it.id == appointment.id) it.copy(status = status, queueNumber = queueNumber) else it } }
        Messages.statusMessage(appointment.copy(queueNumber = queueNumber), status)?.let { (t, b) -> notify(appointment.patientId, t, b) }
        if (status == AppointmentStatus.CONFIRMED && appointment.isPlanned) Messages.wardNote(appointment)?.let { (t, b) -> notify(appointment.patientId, t, b) }
        return Result.success(Unit)
    }

    override suspend fun resolveChangeRequest(request: ChangeRequest, approve: Boolean, staffNote: String): Result<Unit> {
        requests.update { l -> l.map { if (it.id == request.id) it.copy(status = if (approve) RequestStatus.APPROVED else RequestStatus.DECLINED, staffNote = staffNote) else it } }
        if (approve) {
            appointments.value.firstOrNull { it.id == request.appointmentId }?.let { openSlotFor(it) }
            appointments.update { l ->
                l.map { a ->
                    if (a.id != request.appointmentId) a
                    else Rules.applyApprovedRequest(a, request)
                }
            }
        }
        val (t, b) = Messages.requestResolved(request, approve, staffNote)
        notify(request.patientId, t, b)
        return Result.success(Unit)
    }

    override suspend fun publishReport(appointment: Appointment, summary: String, file: LocalFile?): Result<Unit> {
        reports.update {
            it + Report(id(), appointment.patientId, appointment.id, appointment.type.label, summary, file?.let { f -> keep(f) } ?: "", now(),
                appointment.patientName, appointment.personId, appointment.type.name)
        }
        return updateAppointmentStatus(appointment, AppointmentStatus.REPORT_READY)
    }

    override suspend fun markDocumentReviewed(document: PatientDocument): Result<Unit> {
        documents.update { l -> l.map { if (it.id == document.id) it.copy(reviewed = true) else it } }
        notify(document.patientId, "Thank you, we have it", "We've looked at your ${document.kind.label.lowercase()} (${document.fileName}).")
        return Result.success(Unit)
    }

    override suspend fun saveDoctor(doctor: Doctor): Result<Unit> {
        doctors.update { l -> if (l.any { it.id == doctor.id }) l.map { if (it.id == doctor.id) doctor else it } else l + doctor.copy(id = id()) }
        return Result.success(Unit)
    }

    override suspend fun deleteDoctor(id: String): Result<Unit> {
        doctors.update { l -> l.filterNot { it.id == id } }
        return Result.success(Unit)
    }

    override suspend fun planAppointments(appointments: List<Appointment>, dateTime: Long, doctorName: String): Result<Unit> {
        Rules.validateDate(dateTime, holidays.value)?.let { return Result.failure(IllegalArgumentException(it)) }
        val ids = appointments.map { it.id }.toSet()
        this.appointments.update { l ->
            l.map { if (it.id in ids) it.copy(dateTime = dateTime, doctorName = doctorName, status = AppointmentStatus.CONFIRMED) else it }
        }
        appointments.forEach {
            notify(it.patientId, Messages.scheduledTitle(it.type), Messages.scheduledBody(it.type, dateTime))
            Messages.wardNote(it)?.let { (t, b) -> notify(it.patientId, t, b) }
        }
        return Result.success(Unit)
    }

    override suspend fun setPlanLimits(appointment: Appointment, source: PatientSource, priorityReason: String, dischargeBy: Long, notBefore: Long, unavailableDates: List<Long>): Result<Unit> {
        appointments.update { l ->
            l.map { if (it.id == appointment.id) it.copy(source = source, priorityReason = priorityReason, dischargeBy = dischargeBy, notBefore = notBefore, unavailableDates = unavailableDates) else it }
        }
        return Result.success(Unit)
    }

    override suspend fun resolveSlot(slot: OpenSlot, confirm: Boolean): Result<Unit> {
        if (confirm) {
            val waiting = appointments.value.firstOrNull { it.id == slot.claimedAppointmentId }
                ?: return Result.failure(IllegalStateException("The patient's request was not found"))
            planAppointments(listOf(waiting), slot.dateTime, slot.doctorName).onFailure { return Result.failure(it) }
            slots.update { l -> l.map { if (it.id == slot.id) it.copy(status = SlotStatus.FILLED) else it } }
        } else {
            slots.update { l -> l.map { if (it.id == slot.id) it.copy(status = SlotStatus.OPEN, claimedBy = "", claimedByName = "", claimedAppointmentId = "") else it } }
        }
        return Result.success(Unit)
    }

    override suspend fun withdrawSlot(slot: OpenSlot): Result<Unit> {
        slots.update { l -> l.map { if (it.id == slot.id) it.copy(status = SlotStatus.WITHDRAWN) else it } }
        return Result.success(Unit)
    }

    override suspend fun saveScanDays(days: ScanDays): Result<Unit> {
        scanDays.update { l -> l.filterNot { it.type == days.type } + days }
        return Result.success(Unit)
    }

    override suspend fun markReportCollected(report: Report, collectedBy: String, mobile: String): Result<Unit> {
        reports.update { l -> l.map { if (it.id == report.id) it.copy(collectedAt = now(), collectedBy = collectedBy.ifBlank { "Self" }, collectedByMobile = mobile) else it } }
        return Result.success(Unit)
    }

    override suspend fun saveFollowUp(followUp: FollowUp): Result<Unit> {
        val f = followUp.copy(updatedAt = now(), updatedBy = _currentUser.value?.name.orEmpty())
        followUps.update { l -> if (f.id.isNotEmpty() && l.any { it.id == f.id }) l.map { if (it.id == f.id) f else it } else l + f.copy(id = id()) }
        return Result.success(Unit)
    }

    override suspend fun askForFollowUp(appointment: Appointment, message: String): Result<Unit> {
        val r = FollowUpRequest(id(), appointment.patientId, appointment.personId, appointment.patientName, appointment.id, "",
            appointment.type, message.trim(), _currentUser.value?.name.orEmpty(), now())
        followUpRequests.update { it + r }
        notify(appointment.patientId, Messages.followUpTitle(), Messages.followUpBody(r.message))
        return Result.success(Unit)
    }

    override suspend fun editPersonByStaff(before: Person, after: Person): Result<Unit> {
        if (after.name.isBlank()) return Result.failure(IllegalArgumentException("Please enter the patient's name."))
        if (personChanges(before, after).isEmpty()) return Result.success(Unit)
        // Only the patient fields: the account and link details stay as they were.
        people.update { l -> l.map { if (it.id == before.id) after.copy(id = it.id, accountId = it.accountId, addedByStaff = it.addedByStaff, createdAt = it.createdAt, mergedInto = it.mergedInto) else it } }
        val newName = after.name.trim()
        if (before.name.trim() != newName) {
            appointments.update { l -> l.map { if (it.personId == before.id && it.patientName.trim() == before.name.trim()) it.copy(patientName = newName) else it } }
        }
        return Result.success(Unit)
    }

    override suspend fun planDeletePerson(person: Person): Result<DeletePlan> {
        if (_currentUser.value?.admin != true) return Result.failure(IllegalStateException("Only an Admin can delete a patient."))
        val ids = listOf(person.id) + people.value.filter { it.mergedInto == person.id }.map { it.id }
        val others = people.value.filter { it.accountId == person.accountId && person.accountId.isNotBlank() && it.id !in ids && it.mergedInto.isBlank() }.map { it.name }
        val whole = person.accountId.isNotBlank() && others.isEmpty() && users.value.firstOrNull { it.uid == person.accountId }?.role == Role.PATIENT
        val records = appointments.value.filter { it.personId in ids }.map { "appointments" to it.id } +
            reports.value.filter { it.personId in ids }.map { "reports" to it.id } +
            followUpRequests.value.filter { it.personId in ids }.map { "followUpRequests" to it.id } +
            followUps.value.filter { it.personId in ids }.map { "followUps" to it.id } +
            therapyPlans.value.filter { it.personId in ids }.map { "therapyPlans" to it.id }
        return Result.success(DeletePlan(
            name = person.name, profileIds = ids, otherProfiles = others, records = records,
            accountUid = if (whole) person.accountId else "", accountEmail = if (whole) users.value.first { it.uid == person.accountId }.email else "",
        ))
    }

    override suspend fun deletePerson(plan: DeletePlan): Result<Unit> {
        if (_currentUser.value?.admin != true) return Result.failure(IllegalStateException("Only an Admin can delete a patient."))
        fun gone(c: String) = plan.records.filter { it.first == c }.map { it.second }.toSet()
        appointments.update { l -> l.filter { it.id !in gone("appointments") } }
        reports.update { l -> l.filter { it.id !in gone("reports") } }
        followUpRequests.update { l -> l.filter { it.id !in gone("followUpRequests") } }
        followUps.update { l -> l.filter { it.id !in gone("followUps") } }
        therapyPlans.update { l -> l.filter { it.id !in gone("therapyPlans") } }
        people.update { l -> l.filter { it.id !in plan.profileIds } }
        if (plan.accountUid.isNotBlank()) users.update { l -> l.filter { it.uid != plan.accountUid } }
        return Result.success(Unit)
    }

    // The demo keeps teleconsultations, follow-up questions and messages to all patients; the rest are empty here.
    override fun testItems(kind: TestKind): Flow<List<TestItem>> = when (kind) {
        TestKind.CONSULT -> consults.map { l -> l.map { TestItem(kind, it.id, "${it.patientName} with ${it.doctorName.ifBlank { "a doctor" }}", if (it.isOpen) "Open" else "Closed", it.createdAt) } }
        TestKind.FOLLOW_UP -> followUpRequests.map { l -> l.map { TestItem(kind, it.id, TestItems.short(it.message), it.patientName, it.createdAt) } }
        TestKind.BROADCAST -> notifications.map { l -> l.filter { it.userId.isEmpty() && !it.link.startsWith("notice/") }.map { TestItem(kind, it.id, TestItems.short(it.title.ifBlank { it.body }), "", it.createdAt) } }
        else -> kotlinx.coroutines.flow.flowOf(emptyList<TestItem>())
    }.map { TestItems.newestFirst(it) }

    override suspend fun deleteTestItem(item: TestItem): Result<Unit> {
        if (_currentUser.value?.admin != true) return Result.failure(IllegalStateException("Only an Admin can delete test items."))
        when (item.kind) {
            TestKind.CONSULT -> { consults.update { l -> l.filter { it.id != item.id } }; messages.remove(item.id) }
            TestKind.FOLLOW_UP -> { followUpRequests.update { l -> l.filter { it.id != item.id } }; followUpReplies.remove(item.id) }
            TestKind.BROADCAST -> notifications.update { l -> l.filter { it.id != item.id } }
            else -> Unit
        }
        return Result.success(Unit)
    }

    override suspend fun saveScanDetails(appointment: Appointment, person: Person): Result<Unit> {
        val p = if (person.id.isBlank()) person.copy(id = id(), accountId = appointment.patientId, createdAt = now()) else person
        people.update { l -> if (l.any { it.id == p.id }) l.map { if (it.id == p.id) p else it } else l + p }
        appointments.update { l ->
            l.map {
                if (it.id != appointment.id) it
                else it.copy(
                    personId = p.id, patientName = p.name.ifBlank { it.patientName },
                    diagnosis = appointment.diagnosis, indication = appointment.indication, referrerName = appointment.referrerName,
                    referrerRank = appointment.referrerRank, referrerSpeciality = appointment.referrerSpeciality,
                    previousScanId = appointment.previousScanId, source = appointment.source, priorityReason = appointment.priorityReason,
                    petCategory = appointment.petCategory,
                )
            }
        }
        return Result.success(Unit)
    }

    override suspend fun attachRequisition(appointment: Appointment, requisition: LocalFile): Result<Unit> {
        val url = keep(requisition)
        appointments.update { l -> l.map { if (it.id == appointment.id) it.copy(requisitionUrl = url, requisitionName = requisition.name) else it } }
        return Result.success(Unit)
    }

    override suspend fun addScanPatient(person: Person, appointment: Appointment, requisition: LocalFile?): Result<Unit> {
        if (appointment.isPlanned) Rules.validateDate(appointment.dateTime, holidays.value)?.let { return Result.failure(IllegalArgumentException(it)) }
        val p = if (person.id.isBlank()) person.copy(id = id(), accountId = "", addedByStaff = true, createdAt = now()) else person
        if (person.id.isBlank()) people.update { it + p }
        val a = appointment.copy(
            requisitionUrl = requisition?.let { keep(it) }.orEmpty(), requisitionName = requisition?.name.orEmpty(),
            id = id(), patientId = p.accountId, personId = p.id, patientName = p.name, createdAt = now(),
            status = if (appointment.isPlanned) AppointmentStatus.CONFIRMED else AppointmentStatus.REQUESTED,
        )
        appointments.update { it + a }
        if (a.isPlanned) notify(a.patientId, Messages.scheduledTitle(a.type), Messages.scheduledBody(a.type, a.dateTime))
        if (a.isPlanned) Messages.wardNote(a)?.let { (t, b) -> notify(a.patientId, t, b) }
        return Result.success(Unit)
    }

    override suspend fun changeTime(appointment: Appointment, newDateTime: Long): Result<Unit> {
        appointments.update { l -> l.map { if (it.id == appointment.id) it.copy(dateTime = newDateTime, patientConfirmedAt = 0L) else it } }
        notify(appointment.patientId, Messages.timeChangedTitle(), Messages.timeChangedBody(appointment, newDateTime))
        return Result.success(Unit)
    }

    override suspend fun unplanAppointment(appointment: Appointment, reason: String): Result<Unit> {
        if (!appointment.isPlanned) return Result.success(Unit)
        if (appointment.isScan && appointment.dateTime > now()) openSlotFor(appointment)
        appointments.update { l ->
            l.map { if (it.id == appointment.id) it.copy(dateTime = 0L, status = AppointmentStatus.REQUESTED, queueNumber = 0, patientConfirmedAt = 0L) else it }
        }
        notify(appointment.patientId, Messages.unplannedTitle(), Messages.unplannedBody(appointment, reason))
        return Result.success(Unit)
    }

    override suspend fun addPersonByStaff(person: Person): Result<Unit> {
        if (person.name.isBlank()) return Result.failure(IllegalArgumentException("Please enter the patient's name."))
        people.update { it + person.copy(id = id(), accountId = "", addedByStaff = true, createdAt = now()) }
        return Result.success(Unit)
    }

    override suspend fun moveAppointment(appointment: Appointment, newDateTime: Long, reason: String): Result<Unit> {
        Rules.validateDate(newDateTime, holidays.value)?.let { return Result.failure(IllegalArgumentException(it)) }
        if (appointment.dateTime > now()) openSlotFor(appointment)
        appointments.update { l -> l.map { if (it.id == appointment.id) it.copy(dateTime = newDateTime, patientConfirmedAt = 0L) else it } }
        notify(appointment.patientId, Messages.movedTitle(), Messages.movedBody(appointment, newDateTime, reason))
        Messages.wardNote(appointment)?.let { (t, b) -> notify(appointment.patientId, t, b) }
        return Result.success(Unit)
    }

    private val followUpRequests = MutableStateFlow(
        listOf(
            FollowUpRequest("fr1", "p1", "pe1", demoPatient.name, "a2", "", ServiceType.BONE_SCAN,
                "Please send your latest PSA report and tell us how your back pain is.", "PET/CT reporting app", now() - 3_600_000L),
        )
    )
    private val followUpReplies = mutableMapOf<String, MutableStateFlow<List<FollowUpReply>>>()
    private fun replies(id: String) = followUpReplies.getOrPut(id) { MutableStateFlow(emptyList()) }

    override fun followUpRequests(user: UserProfile): Flow<List<FollowUpRequest>> =
        followUpRequests.map { l -> l.filter { user.role == Role.STAFF || it.patientId == user.uid }.sortedByDescending { maxOf(it.createdAt, it.lastReplyAt) } }

    override fun followUpReplies(requestId: String): Flow<List<FollowUpReply>> = replies(requestId)

    override suspend fun replyFollowUp(user: UserProfile, request: FollowUpRequest, text: String, file: LocalFile?): Result<Unit> {
        val staff = user.role == Role.STAFF
        val r = FollowUpReply(id(), user.uid, if (staff) user.name else request.patientName.ifBlank { user.name }, staff, text.trim(),
            file?.let { keep(it) }.orEmpty(), file?.name.orEmpty(), file?.mime.orEmpty(), now())
        replies(request.id).update { it + r }
        followUpRequests.update { l ->
            l.map {
                if (it.id != request.id) it
                else it.copy(lastReplyAt = r.createdAt, lastReplyBy = user.uid,
                    status = if (!staff && it.status == FollowUpRequestStatus.OPEN) FollowUpRequestStatus.ANSWERED else it.status)
            }
        }
        if (staff) notify(request.patientId, Messages.followUpReplyTitle(), Messages.followUpReplyBody(r.text))
        return Result.success(Unit)
    }

    override suspend fun setFollowUpStatus(request: FollowUpRequest, status: FollowUpRequestStatus): Result<Unit> {
        followUpRequests.update { l -> l.map { if (it.id == request.id) it.copy(status = status) else it } }
        return Result.success(Unit)
    }

    // ---------- Teleconsultation ----------
    override fun consults(user: UserProfile): Flow<List<Consult>> =
        consults.map { l -> l.filter { it.patientId == user.uid || it.doctorUid == user.uid }.sortedByDescending { it.lastMessageAt } }

    override fun consultMessages(consultId: String): Flow<List<ConsultMessage>> = msgs(consultId)

    private fun addMessage(c: Consult, m: ConsultMessage) {
        msgs(c.id).update { it + m }
        consults.update { l -> l.map { if (it.id == c.id) it.copy(lastMessageAt = m.createdAt, lastMessageBy = m.fromUid, lastMessagePreview = Messages.preview(m.kind, m.text, m.fileName)) else it } }
    }

    override suspend fun startConsult(user: UserProfile, person: Person, doctor: Doctor, preferredDate: Long, question: String, attachments: List<LocalFile>): Result<String> {
        if (!doctor.canTeleconsult) return Result.failure(IllegalStateException("${doctor.name} is not taking teleconsultations yet."))
        val c = Consult(id(), user.uid, person.id, person.name, person.summary, doctor.id, doctor.uid, doctor.name, preferredDate, question,
            ConsultStatus.OPEN, now(), lastMessageAt = now(), lastMessageBy = user.uid)
        consults.update { it + c }
        addMessage(c, ConsultMessage(id(), user.uid, person.name, false, MessageKind.TEXT, question, createdAt = now()))
        attachments.forEach { f -> addMessage(c, ConsultMessage(id(), user.uid, person.name, false, MessageKind.FILE, "", keep(f), f.name, f.mime, createdAt = now())) }
        return Result.success(c.id)
    }

    override suspend fun sendConsultMessage(user: UserProfile, consult: Consult, kind: MessageKind, text: String, file: LocalFile?, durationSec: Int, advice: Advice?): Result<Unit> {
        if (consults.value.firstOrNull { it.id == consult.id }?.isOpen != true) return Result.failure(IllegalStateException("This teleconsultation is closed."))
        val doctor = user.uid == consult.doctorUid
        addMessage(consult, ConsultMessage(id(), user.uid, if (doctor) consult.doctorName else consult.patientName, doctor, kind, text,
            file?.let { keep(it) } ?: "", file?.name.orEmpty(), file?.mime.orEmpty(), durationSec, advice, now()))
        if (doctor) Messages.doctorReplied(consult, kind).let { (t, b) -> notify(consult.patientId, t, b) }
        return Result.success(Unit)
    }

    override suspend fun closeConsult(user: UserProfile, consult: Consult): Result<Unit> {
        consults.update { l -> l.map { if (it.id == consult.id) it.copy(status = ConsultStatus.CLOSED, closedAt = now(), closedBy = user.uid) else it } }
        if (user.uid == consult.doctorUid) Messages.consultClosed(consult).let { (t, b) -> notify(consult.patientId, t, b) }
        return Result.success(Unit)
    }

    override suspend fun switchConsultDoctor(user: UserProfile, consult: Consult, doctor: Doctor): Result<String> {
        if (!doctor.canTeleconsult) return Result.failure(IllegalStateException("${doctor.name} is not taking teleconsultations yet."))
        val fresh = consult.copy(id = id(), doctorId = doctor.id, doctorUid = doctor.uid, doctorName = doctor.name, createdAt = now(),
            status = ConsultStatus.OPEN, closedAt = 0, closedBy = "", movedToDoctorName = "", preferredDate = Dates.millis(Dates.today()))
        consults.update { l ->
            l.map { if (it.id == consult.id) it.copy(status = ConsultStatus.CLOSED, closedAt = now(), closedBy = user.uid, movedToDoctorName = doctor.name) else it } + fresh
        }
        msgs(consult.id).value.filter { it.fromUid == consult.patientId }.forEach { addMessage(fresh, it.copy(id = id())) }
        return Result.success(fresh.id)
    }

    override suspend fun linkDoctor(user: UserProfile, doctor: Doctor): Result<Unit> {
        doctors.update { l -> l.map { if (it.id == doctor.id) it.copy(uid = user.uid) else if (it.uid == user.uid) it.copy(uid = "") else it } }
        return Result.success(Unit)
    }

    // ---------- Therapy cycles ----------
    override fun therapyPlans(user: UserProfile): Flow<List<TherapyPlan>> = scoped(therapyPlans, user) { it.patientId }

    override suspend fun saveTherapyPlan(plan: TherapyPlan): Result<Unit> {
        val old = therapyPlans.value.firstOrNull { it.id == plan.id }
        val p0 = plan.copy(id = plan.id.ifBlank { id() }, updatedAt = now(), updatedBy = _currentUser.value?.name.orEmpty())
        val cycles = p0.cycles.map { c ->
            TherapySync.sync(p0, c, old?.cycles?.firstOrNull { it.number == c.number },
                create = { a -> val nid = id(); appointments.update { it + a.copy(id = nid, createdAt = now()) }; nid },
                update = { aid, change -> appointments.update { l -> l.map { if (it.id == aid) change(it) else it } } },
                notify = { t, b -> notify(p0.patientId, t, b) },
            )
        }
        val saved = p0.copy(cycles = cycles)
        therapyPlans.update { l -> if (l.any { it.id == saved.id }) l.map { if (it.id == saved.id) saved else it } else l + saved }
        return Result.success(Unit)
    }

    override suspend fun askTherapyUpdate(plan: TherapyPlan): Result<Unit> {
        Messages.therapyAsk(plan).let { (t, b) -> notify(plan.patientId, t, b) }
        return Result.success(Unit)
    }

    override suspend fun sendUpdate(user: UserProfile, kind: DocKind, note: String): Result<Unit> {
        documents.update { it + PatientDocument(id(), user.uid, user.name, kind, kind.label, "", note, now(), false) }
        return Result.success(Unit)
    }

    override suspend fun addHoliday(date: Long, name: String): Result<Unit> {
        val holiday = Holiday(id(), Dates.startOfDay(date), name)
        holidays.update { it + holiday }
        notifications.update { l -> l.filterNot { it.reopens(holiday) } }
        tellEveryone(HolidayNews.closed(date, name))
        return Result.success(Unit)
    }

    override suspend fun removeHoliday(id: String): Result<Unit> {
        val gone = holidays.value.firstOrNull { it.id == id } ?: return Result.success(Unit)
        holidays.update { l -> l.filterNot { it.id == id } }
        notifications.update { l -> l.filterNot { n -> n.announces(gone) && holidays.value.none { n.announces(it) } } }
        if (HolidayNews.shouldSayOpen(gone, holidays.value)) tellEveryone(HolidayNews.open(gone))
        return Result.success(Unit)
    }

    private fun tellEveryone(message: Pair<String, String>) =
        notifications.update { it + AppNotification(id(), "", message.first, message.second, now(), false) }
}

/** Booking rules shared by both backends. */
object Rules {
    /** Returns an error message, or null when the date can be booked. */
    fun validateDate(dateTime: Long, holidays: List<Holiday>): String? {
        val d = Dates.toLocalDate(dateTime)
        if (d.isBefore(Dates.today())) return "Please choose a future date."
        if (d.dayOfWeek == DayOfWeek.SUNDAY) return "The department is closed on Sundays."
        holidays.firstOrNull { Dates.toLocalDate(it.date) == d }?.let { return "The department is closed on ${Dates.date(it.date)} (${it.name})." }
        return null
    }

    /** A planned future scan whose time becomes free can be offered to someone else. */
    /**
     * The waiting requests whose patients would be told about a freed slot: same scan, not planned yet, with the
     * app, one per patient, never the patient whose time it was. Same as slotRecipients in web/src/model.ts.
     */
    fun slotRecipients(slot: OpenSlot, appointments: List<Appointment>): List<Appointment> {
        val sourcePatient = appointments.firstOrNull { it.id == slot.sourceAppointmentId }?.patientId.orEmpty()
        return appointments.filter {
            it.type == slot.type && !it.isPlanned && it.status == AppointmentStatus.REQUESTED && it.patientId.isNotBlank() &&
                it.id != slot.sourceAppointmentId && it.patientId != sourcePatient
        }.distinctBy { it.patientId }
    }

    fun freesSlot(a: Appointment): Boolean =
        a.isScan && a.isPlanned && a.dateTime > System.currentTimeMillis() &&
            (a.status == AppointmentStatus.CONFIRMED || a.status == AppointmentStatus.REQUESTED)

    fun applyApprovedRequest(a: Appointment, r: ChangeRequest): Appointment = when (r.kind) {
        // Scans go back to the planning queue; the department picks the new date.
        RequestKind.RESCHEDULE -> if (a.isScan) a.copy(dateTime = 0L, status = AppointmentStatus.REQUESTED, queueNumber = 0) else {
            val oldTime = Dates.toLocalDateTime(a.dateTime).toLocalTime()
            val newTime = if (r.preferredDate > 0) Dates.millis(Dates.toLocalDate(r.preferredDate), oldTime) else a.dateTime
            a.copy(dateTime = newTime, status = AppointmentStatus.CONFIRMED)
        }
        RequestKind.UNABLE_TO_COME, RequestKind.CANCEL -> a.copy(status = AppointmentStatus.CANCELLED)
        RequestKind.CHANGE_DOCTOR -> a.copy(doctorId = r.newDoctorId, doctorName = r.newDoctorName)
    }
}

/** Text of notifications sent to patients. Written to sound like a caring person, not a system. */
/** Why Notify was refused: the slot was already notified (by whom, when) or is no longer free. */
fun alreadyNotified(slot: OpenSlot): String =
    if (slot.notifiedAt > 0) "Patients were already told" + (if (slot.notifiedByName.isNotBlank()) " by ${slot.notifiedByName}" else "") + " at ${Dates.time(slot.notifiedAt)}."
    else "This slot is no longer waiting to be notified."

object Messages {
    fun reportRestored(r: Report): Pair<String, String> {
        val whose = if (r.patientName.isNotBlank()) "${r.patientName}'s " else "Your "
        return "Your report is back" to "$whose${r.title} report is back in the app, as you asked. You can open it any time from Reports."
    }
    fun scheduledTitle(type: ServiceType) =
        if (type.category == ServiceCategory.THERAPY) "Your therapy date is set" else "We've booked a time for you"
    fun scheduledBody(type: ServiceType, dateTime: Long) =
        "${type.label} on ${Dates.dateTime(dateTime)}. We've added a few simple steps to help you prepare. We'll be ready for you."

    fun statusMessage(a: Appointment, status: AppointmentStatus): Pair<String, String>? = when (status) {
        AppointmentStatus.CONFIRMED -> if (!a.isPlanned) null else "You're all set" to
            "Your ${a.type.label} on ${Dates.dateTime(a.dateTime)} is confirmed. If anything changes, just let us know in the app."
        AppointmentStatus.CHECKED_IN -> "Welcome, you're checked in" to
            "Your token number is ${a.queueNumber}. Please relax, we'll call you shortly."
        AppointmentStatus.COMPLETED -> "Your scan is done" to
            "Thank you for coming in. ${forWhom(a)}${a.type.label} was completed successfully. Your report will be uploaded here as soon as it's ready."
        AppointmentStatus.REPORT_READY -> "Your report is ready" to
            "${forWhom(a)}${a.type.label} report is ready to view in the app. ${collectNote(a.type)}"
        AppointmentStatus.CANCELLED -> "We're sorry, your appointment was cancelled" to
            "Your ${a.type.label}${if (a.isPlanned) " on " + Dates.date(a.dateTime) else " request"} couldn't go ahead. Your care still matters to us. Whenever you're ready, tap Find a new time and we'll make room for you."
        AppointmentStatus.NO_SHOW -> "We missed you today" to
            "We hope you're okay. Whenever you're ready, you can pick a new time in the app."
        else -> null
    }

    const val WARD_TITLE = "Please tell your ward's nursing officer"
    const val WARD_BODY = "Your date with us is now confirmed. Please also tell the nursing officer of your ward about this date, so they can get you ready and send you to us on time."

    /** Patients admitted in a ward (or ICU) are also asked to tell the ward's nursing officer about the date. Fixed text, so the patient app can translate it. */
    fun wardNote(a: Appointment): Pair<String, String>? =
        if (a.source == PatientSource.WARD || a.source == PatientSource.ICU) WARD_TITLE to WARD_BODY else null

    private fun forWhom(a: Appointment) = if (a.patientName.isNotBlank()) "${a.patientName}'s " else "Your "

    /** Patients must still collect the ink-signed hard copy; gamma scans come with images. */
    fun collectNote(type: ServiceType?) =
        "Please collect the ink-signed hard copy of the report" +
            (if (type?.category == ServiceCategory.GAMMA) ", with images," else "") + " from the department."

    const val FOLLOW_UP_DEFAULT = "How are you doing? Please send us your histopathology report or any new test results, and tell us how you're feeling."

    fun followUpTitle() = "A quick follow-up from us"
    fun followUpBody(message: String) = "$message You can reply or send documents in the app under Follow-up."
    fun followUpReplyTitle() = "A reply from the department"
    fun followUpReplyBody(text: String) = "${text.ifBlank { "We've sent you a file." }} You can see it in the app under Follow-up."

    /** Same text as Messages.slotOpened in web/src/model.ts. */
    fun slotOpenedTitle() = "A time has opened up for you"
    fun slotOpenedBody(slot: OpenSlot) = slotOpenedBody(Appointment(type = slot.type, dateTime = slot.dateTime))
    fun slotOpenedBody(freed: Appointment) =
        "A ${freed.type.label} time on ${Dates.dateTime(freed.dateTime)} is now free. If you'd like it, open the app and tap “Yes, I'd like this time”. If not, there's nothing to do; we'll plan your date as usual."
    /** Same text as Messages.timeChanged in web/src/model.ts. */
    fun timeChangedTitle() = "Your reporting time has changed"
    fun timeChangedBody(a: Appointment, newDateTime: Long) =
        "Please come at ${Dates.time(newDateTime)} on ${Dates.date(newDateTime)} for your ${a.type.label} (the date is the same). We're sorry for the change."
    /** Same text as Messages.appointmentUnplanned in web/src/model.ts. */
    fun unplannedTitle() = "Your scan date will be planned again"
    fun unplannedBody(a: Appointment, reason: String) =
        "We've had to take your ${a.type.label} off ${Dates.date(a.dateTime)}." +
            (if (reason.isNotBlank()) " Reason: ${reason.trim().trimEnd('.', ' ')}." else "") +
            " You are still on our list, and we'll send you the new date as soon as it is planned. We're sorry for the change."
    fun movedTitle() = "Your appointment date has changed"
    fun movedBody(a: Appointment, newDateTime: Long, reason: String) =
        "Your ${a.type.label} is now on ${Dates.dateTime(newDateTime)} (it was ${Dates.date(a.dateTime)})." +
            (if (reason.isNotBlank()) " Reason: ${reason.trim().trimEnd('.')}." else "") +
            " We're sorry for any inconvenience. If the new date is difficult, just let us know in the app."

    fun reminder2Days(a: Appointment) = "Your ${a.type.label} is in 2 days" to
        "${Dates.dateTime(a.dateTime)}. Please confirm you can come, or ask to reschedule."

    fun reminder1Day(a: Appointment) = "See you tomorrow" to
        "Your ${a.type.label} is tomorrow at ${Dates.time(a.dateTime)}. Please follow the preparation steps in the app."

    fun doctorReplied(c: Consult, kind: MessageKind) = if (kind == MessageKind.ADVICE)
        "${c.doctorName} sent you advice" to "Your doctor has written investigations, medicines or advice for you. Please open your teleconsultation to read it."
    else "${c.doctorName} replied" to "You have a new message in your teleconsultation. Tap Teleconsult to read it."

    fun consultClosed(c: Consult) = "Your teleconsultation is complete" to
        "${c.doctorName} has closed this teleconsultation. If you need advice again, you can book a new one anytime. Take care."

    private fun needed(p: TherapyPlan) = if (p.investigationsNeeded.isNotBlank()) " (${p.investigationsNeeded})" else ""

    fun therapyPlanned(p: TherapyPlan, c: TherapyCycle) = "Your therapy date is set" to
        "${p.type.label}, cycle ${c.number} of ${p.totalCycles}, on ${Dates.dateTime(c.date)}. Before it, please send your recent investigations${needed(p)} in Send documents, and tell us how you're feeling in My therapy."

    fun therapyMoved(p: TherapyPlan, c: TherapyCycle, oldDate: Long) = "Your therapy date has changed" to
        "${p.type.label}, cycle ${c.number}, is now on ${Dates.dateTime(c.date)} (it was ${Dates.date(oldDate)}). We're sorry for any inconvenience. Please let us know if the new date is difficult for you."

    fun therapyStopped(p: TherapyPlan, c: TherapyCycle) = "About your therapy cycle ${c.number}" to
        if (c.status == CycleStatus.POSTPONED) "Cycle ${c.number} of your ${p.type.label} has been postponed. We'll let you know the new date soon. Your care continues, and you can reach us anytime."
        else "Cycle ${c.number} of your ${p.type.label} won't go ahead as planned. Your doctor will talk with you about the next steps."

    fun therapyAsk(p: TherapyPlan) = "Before your next therapy cycle" to
        "Please send your recent investigations${needed(p)} in Send documents, and tell us how you're feeling in My therapy."

    fun preview(kind: MessageKind, text: String, fileName: String) = when (kind) {
        MessageKind.VOICE -> "Voice note"
        MessageKind.ADVICE -> "Advice and prescription"
        MessageKind.FILE -> fileName.ifBlank { "File" }
        MessageKind.TEXT -> text.take(80)
    }

    fun requestResolved(r: ChangeRequest, approve: Boolean, note: String): Pair<String, String> {
        val extra = if (note.isNotBlank()) " A note from us: $note" else ""
        return if (approve) {
            "Done, we've updated it for you" to (if (r.kind == RequestKind.CHANGE_DOCTOR) "You'll now see ${r.newDoctorName} for your ${r.appointmentLabel}.$extra"
                else "Your ${r.kind.label.lowercase()} request for ${r.appointmentLabel} has been taken care of.$extra")
        } else {
            "About your request" to "We couldn't arrange your ${r.kind.label.lowercase()} request for ${r.appointmentLabel} this time, and we're sorry.$extra Please call us and we'll work it out together."
        }
    }
}

/** Keeps a therapy cycle's appointment in step with the plan, and tells the patient what changed. */
object TherapySync {
    inline fun sync(
        plan: TherapyPlan, c: TherapyCycle, before: TherapyCycle?,
        create: (Appointment) -> String,
        update: (String, (Appointment) -> Appointment) -> Unit,
        notify: (String, String) -> Unit,
    ): TherapyCycle {
        val notes = "Cycle ${c.number} of ${plan.totalCycles}" + if (c.note.isNotBlank()) ". ${c.note}" else ""
        return when (c.status) {
            CycleStatus.PLANNED -> when {
                c.date <= 0L -> c
                c.appointmentId.isBlank() -> {
                    val id = create(
                        Appointment("", plan.patientId, plan.patientName, plan.type, c.date, "", AppointmentStatus.CONFIRMED, notes, 0, 0L,
                            personId = plan.personId)
                    )
                    Messages.therapyPlanned(plan, c).let { (t, b) -> notify(t, b) }
                    c.copy(appointmentId = id)
                }
                before != null && before.date != c.date -> {
                    update(c.appointmentId) { it.copy(dateTime = c.date, status = AppointmentStatus.CONFIRMED, notes = notes, patientConfirmedAt = 0L) }
                    if (before.date > 0) Messages.therapyMoved(plan, c, before.date).let { (t, b) -> notify(t, b) }
                    else Messages.therapyPlanned(plan, c).let { (t, b) -> notify(t, b) }
                    c
                }
                before != null && before.status != CycleStatus.PLANNED -> {
                    update(c.appointmentId) { it.copy(status = AppointmentStatus.CONFIRMED) }
                    Messages.therapyPlanned(plan, c).let { (t, b) -> notify(t, b) }
                    c
                }
                else -> c
            }
            CycleStatus.POSTPONED, CycleStatus.CANCELLED -> {
                if (before?.status != c.status) {
                    if (c.appointmentId.isNotBlank()) update(c.appointmentId) { it.copy(status = AppointmentStatus.CANCELLED) }
                    if (before != null) Messages.therapyStopped(plan, c).let { (t, b) -> notify(t, b) }
                }
                c.copy(appointmentId = "")
            }
            CycleStatus.DONE -> {
                if (c.appointmentId.isNotBlank() && before?.status != CycleStatus.DONE) update(c.appointmentId) { it.copy(status = AppointmentStatus.COMPLETED) }
                c
            }
        }
    }
}
