package com.nmconnect.data

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.LocalDateTime
import java.time.ZoneId

class AuditLogTest {
    private val zone = ZoneId.systemDefault()
    private fun at(y: Int, mo: Int, d: Int, h: Int, mi: Int) = LocalDateTime.of(y, mo, d, h, mi).atZone(zone).toInstant().toEpochMilli()
    private val visit = Appointment(patientName = "Samir Kumar Chatterjee", type = ServiceType.BONE_SCAN, dateTime = at(2026, 12, 18, 9, 30))

    @Test fun datesAreDayFirstWithTheTime() {
        assertEquals("18/12/2026, 9:30 AM", AuditLog.stamp(at(2026, 12, 18, 9, 30)))
        assertEquals("05/01/2027, 2:00 PM", AuditLog.stamp(at(2027, 1, 5, 14, 0)))
        assertEquals("05/01/2027, 12:05 AM", AuditLog.stamp(at(2027, 1, 5, 0, 5)))
        assertEquals("no date yet", AuditLog.stamp(0L))
    }

    @Test fun eachDetailStartsWithThePatient() {
        val moved = AuditLog.moved(visit, at(2026, 12, 21, 10, 30), "machine service")
        assertTrue(moved, moved.startsWith("Samir Kumar Chatterjee: "))
        assertTrue(moved, moved.endsWith("moved from 18/12/2026, 9:30 AM to 21/12/2026, 10:30 AM. Reason: machine service"))
        assertFalse(AuditLog.moved(visit, at(2026, 12, 21, 10, 30)).contains("Reason"))
        assertTrue(AuditLog.unplanned(visit).endsWith("taken off 18/12/2026, 9:30 AM"))
        assertTrue(AuditLog.status(visit, AppointmentStatus.CHECKED_IN).endsWith(", now Checked in"))
        assertFalse(AuditLog.status(visit, AppointmentStatus.CANCELLED).contains("now"))
        assertEquals("CANCEL", AuditLog.statusAction(AppointmentStatus.CANCELLED))
        assertEquals("STATUS", AuditLog.statusAction(AppointmentStatus.NO_SHOW))
        assertEquals(
            "Asha Roy: Reschedule (Bone scan), approved",
            AuditLog.answered(ChangeRequest(patientName = "Asha Roy", appointmentLabel = "Bone scan", kind = RequestKind.RESCHEDULE), true),
        )
    }

    @Test fun everyActionHasWords() {
        listOf("ADD_PATIENT", "BOOK", "WAITLIST", "CHANGE_DATE", "CHANGE_TIME", "UNPLAN", "CANCEL", "STATUS", "ANSWER_REQUEST", "VIEW_FILE")
            .forEach { assertTrue(it, AuditLog.labels.containsKey(it)) }
        assertEquals("SOMETHING_NEW", AuditLog.label("SOMETHING_NEW"))
    }
}
