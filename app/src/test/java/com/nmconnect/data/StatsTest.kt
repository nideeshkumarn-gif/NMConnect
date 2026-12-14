package com.nmconnect.data

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.LocalDate
import java.time.LocalTime

/** Same cases as web/src/stats.test.ts, so the app and the web page give the same numbers. */
class StatsTest {
    private fun at(y: Int, m: Int, d: Int, h: Int = 9) = Dates.millis(LocalDate.of(y, m, d), LocalTime.of(h, 0))
    private val dec = Stats.Range(LocalDate.of(2026, 12, 1), LocalDate.of(2026, 12, 14))
    private val asha = Person(id = "p1", name = "Asha Rana", sex = Sex.FEMALE, age = 50, category = PersonCategory.VETERAN, hospitalId = "NM-1", mobile = "9000000001")
    private fun Stats.Result.row(id: String, label: String) = tables.first { it.id == id }.rows.first { it.label == label }

    @Test fun helpers() {
        assertEquals(3.0, Stats.median(listOf(5, 1, 3))!!, 0.0)
        assertEquals(2.5, Stats.median(listOf(1, 2, 3, 4))!!, 0.0)
        assertEquals(9.0, Stats.within90(listOf(1, 2, 3, 4, 5, 6, 7, 8, 9, 30))!!, 0.0)
        assertEquals(2, Stats.daysBetween(at(2026, 12, 7, 23), at(2026, 12, 9, 1)))
        assertEquals("3.5", Stats.days(3.5)); assertEquals("4", Stats.days(4.0)); assertEquals("–", Stats.days(null))
    }

    @Test fun presets() {
        val wed = LocalDate.of(2026, 12, 16)
        assertEquals(Stats.Range(LocalDate.of(2026, 12, 14), wed), Stats.preset(Stats.Preset.WEEK, wed))
        assertEquals(Stats.Range(LocalDate.of(2026, 11, 1), LocalDate.of(2026, 11, 30)), Stats.preset(Stats.Preset.LAST_MONTH, wed))
    }

    @Test fun countsInsideThePeriod() {
        val appts = listOf(
            Appointment(id = "a1", type = ServiceType.BONE_SCAN, personId = "p1", patientName = "Asha Rana", dateTime = at(2026, 12, 3), createdAt = at(2026, 11, 29), status = AppointmentStatus.REPORT_READY),
            Appointment(id = "a2", type = ServiceType.PET_CT_FDG, personId = "p2", patientName = "Om Das", dateTime = at(2026, 12, 4), createdAt = at(2026, 12, 1), status = AppointmentStatus.COMPLETED,
                petCategory = "FRESH", source = PatientSource.WARD, referrerSpeciality = "Oncology"),
            Appointment(id = "a3", type = ServiceType.BONE_SCAN, personId = "p2", dateTime = at(2026, 12, 5), status = AppointmentStatus.NO_SHOW),
            Appointment(id = "a4", type = ServiceType.BONE_SCAN, personId = "p1", dateTime = at(2026, 11, 20), status = AppointmentStatus.COMPLETED),
            Appointment(id = "a5", type = ServiceType.BONE_SCAN, personId = "p1", dateTime = 0, createdAt = at(2026, 12, 2), status = AppointmentStatus.REQUESTED),
        )
        val people = listOf(asha, Person(id = "p2", name = "Om Das", sex = Sex.MALE, category = PersonCategory.SERVICE, age = 70))
        val s = Stats.compute(Stats.Input(appointments = appts, people = people), dec, at(2026, 12, 14))
        assertEquals("2", s.tiles[0].value)
        assertEquals(listOf("3", "2", "1", "0"), s.row("types", "All").values)
        assertEquals(listOf("1", "1", "0", "0"), s.row("types", "FDG PET-CT").values)
        assertEquals(listOf("1", "1"), s.row("category", "Veteran").values)
        assertEquals(listOf("1", "1"), s.row("sexage", "Age 65 and over").values)
        assertEquals(listOf("2", "3.5", "3.5", "4"), s.row("wait", "All scans").values)
        assertEquals(listOf("1", "100%"), s.row("petcat", "Fresh case").values)
        assertTrue(s.tables.first { it.id == "wait" }.note.contains("1 request, the oldest 12 days"))
        assertEquals(listOf("3", "1", "33%", "0", "0%"), s.row("dna", "All").values)
    }

    @Test fun reports() {
        val appts = listOf(Appointment(id = "a1", type = ServiceType.BONE_SCAN, personId = "p1", dateTime = at(2026, 12, 3), status = AppointmentStatus.REPORT_READY))
        val reps = listOf(
            Report(id = "r1", appointmentId = "a1", personId = "p1", patientName = "Asha Rana", readyAt = at(2026, 12, 5, 15), patientId = "u1", openedAt = at(2026, 12, 6), collectedAt = at(2026, 12, 9)),
            Report(id = "r2", personId = "p1", readyAt = at(2026, 12, 6, 15)),
        )
        val s = Stats.compute(Stats.Input(appointments = appts, reports = reps, people = listOf(asha)), dec)
        assertEquals(listOf("2", "100%", "2"), s.row("reports", "Reports ready").values)
        assertEquals(listOf("1", "100%", "1"), s.row("reports", "Opened by the patient in the app").values)
        assertEquals(listOf("1", "50%", "4"), s.row("reports", "Hard copy collected").values)
        assertEquals("NM-1", s.row("reports", "Hard copy collected").items[0].hid)
    }

    @Test fun csvHasNoNames() {
        val appts = listOf(Appointment(id = "a1", type = ServiceType.BONE_SCAN, personId = "p1", patientName = "Asha Rana", dateTime = at(2026, 12, 3), status = AppointmentStatus.COMPLETED))
        val s = Stats.compute(Stats.Input(appointments = appts, people = listOf(asha)), dec)
        val csv = Stats.csv(s)
        assertTrue(csv.contains("Scans, therapy and OPD by type"))
        assertFalse(csv.contains("Asha")); assertFalse(csv.contains("9000000001")); assertFalse(Stats.html(s, "Dr X").contains("Asha"))
        assertTrue(Stats.drillCsv("Bone", s.row("types", "All").items).contains("Asha Rana,NM-1"))
    }

    @Test fun chartByDayOrMonth() {
        assertFalse(Stats.compute(Stats.Input(), dec).byMonth)
        assertEquals(12, Stats.compute(Stats.Input(), Stats.Range(LocalDate.of(2026, 1, 1), LocalDate.of(2026, 12, 14))).bars.size)
    }

    @Test fun onlyDoctorsAndAdminsOpenRows() {
        assertTrue(Stats.canSeePatients(UserProfile(staffRole = "DOCTOR")))
        assertTrue(Stats.canSeePatients(UserProfile(staffRole = "RECEPTION", admin = true)))
        assertFalse(Stats.canSeePatients(UserProfile(staffRole = "TECHNOLOGIST")))
    }
}
