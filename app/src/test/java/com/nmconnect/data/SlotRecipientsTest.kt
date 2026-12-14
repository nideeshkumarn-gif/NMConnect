package com.nmconnect.data

import org.junit.Assert.assertEquals
import org.junit.Test

/** Same case as web/src/slotNotify.test.ts. */
class SlotRecipientsTest {
    private fun appt(id: String, patientId: String, type: ServiceType = ServiceType.BONE_SCAN, dateTime: Long = 0L, status: AppointmentStatus = AppointmentStatus.REQUESTED) =
        Appointment(id = id, patientId = patientId, patientName = id, type = type, dateTime = dateTime, status = status)

    @Test
    fun tellsEachWaitingPatientWithTheAppOnceNeverTheFreedPatient() {
        val list = listOf(
            appt("src", "p0"),
            appt("a1", "p1"), appt("a2", "p1"),
            appt("a3", ""),
            appt("a4", "p4", type = ServiceType.THYROID_SCAN),
            appt("a5", "p5", dateTime = 1L, status = AppointmentStatus.CONFIRMED),
            appt("a6", "p0"),
            appt("a7", "p7"),
        )
        val slot = OpenSlot(id = "s", type = ServiceType.BONE_SCAN, sourceAppointmentId = "src", status = SlotStatus.NEW)
        assertEquals(listOf("a1", "a7"), Rules.slotRecipients(slot, list).map { it.id })
    }
}
