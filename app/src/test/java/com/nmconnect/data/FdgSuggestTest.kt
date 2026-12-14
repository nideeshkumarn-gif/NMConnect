package com.nmconnect.data

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.LocalDate
import java.time.LocalTime

/** Same cases as web/src/fdgSuggest.test.ts. Mon 14 Dec 2026; FDG runs Mon / Wed / Fri. */
class FdgSuggestTest {
    private fun day(d: Int) = LocalDate.of(2026, 12, d)
    private val MON = day(14); private val TUE = day(15); private val WED = day(16)
    private val THU = day(17); private val FRI = day(18); private val MON2 = day(21)
    private val fdg = ScanDays(ServiceType.PET_CT_FDG, listOf(1, 3, 5))
    private var n = 0

    private fun appt(
        source: PatientSource = PatientSource.OPD, cat: String = "", reason: String = "", created: LocalDate = MON,
        type: ServiceType = ServiceType.PET_CT_FDG, dateTime: Long = 0L, status: AppointmentStatus = AppointmentStatus.REQUESTED,
        personId: String? = null, dischargeBy: LocalDate? = null, notBefore: LocalDate? = null, away: List<LocalDate> = emptyList(),
    ): Appointment {
        n++
        return Appointment(
            id = "a%03d".format(n), patientId = "u$n", patientName = "P$n", type = type, dateTime = dateTime, status = status,
            createdAt = Dates.millis(created), personId = personId ?: "p$n", source = source, priorityReason = reason, petCategory = cat,
            dischargeBy = dischargeBy?.let { Dates.millis(it) } ?: 0L, notBefore = notBefore?.let { Dates.millis(it) } ?: 0L,
            unavailableDates = away.map { Dates.millis(it) },
        )
    }
    private fun booked(d: LocalDate, source: PatientSource = PatientSource.OPD, status: AppointmentStatus = AppointmentStatus.CONFIRMED,
                       type: ServiceType = ServiceType.PET_CT_FDG, time: LocalTime = LocalTime.of(8, 30)) =
        appt(source = source, type = type, dateTime = Dates.millis(d, time), status = status)

    private fun run(
        waiting: List<Appointment>, others: List<Appointment> = emptyList(), today: LocalDate = MON,
        scanDays: ScanDays = fdg, holidays: List<Holiday> = emptyList(), rules: FdgSuggest.Rules? = null,
    ) = FdgSuggest.suggest(waiting, waiting + others, scanDays, holidays, today, rules = rules).associateBy { it.appointmentId }

    @Test fun threeOpdAndThreeWardPerDay() {
        val opd = List(4) { appt() }
        val ward = List(3) { appt(source = PatientSource.WARD) }
        val s = run(opd + ward)
        assertEquals(listOf(WED, WED, WED, FRI), opd.map { s.getValue(it.id).day })
        assertEquals(listOf(WED, WED, WED), ward.map { s.getValue(it.id).day })
        assertTrue(s.values.none { it.spill })
    }

    @Test fun releasesUnusedPlacesTheDayBefore() {
        val opd = List(4) { appt() }
        val ward = appt(source = PatientSource.WARD)
        val s = run(opd + ward, today = TUE)
        assertEquals(listOf(WED, WED, WED, WED), opd.map { s.getValue(it.id).day })
        assertTrue(s.getValue(opd[3].id).spill)
        assertEquals(WED, s.getValue(ward.id).day)
    }

    @Test fun noReleaseMoreThanADayAhead() {
        val opd = List(4) { appt() }
        assertEquals(FRI, run(opd).getValue(opd[3].id).day)
    }

    @Test fun icuBeforeWardWhateverTheScore() {
        val ward = List(3) { appt(source = PatientSource.WARD, cat = "FRESH", reason = "Staging before surgery") }
        val icu = appt(source = PatientSource.ICU, cat = "FOLLOW_UP")
        val s = run(ward + icu)
        assertEquals(WED, s.getValue(icu.id).day)
        assertEquals(listOf(WED, WED, FRI), ward.map { s.getValue(it.id).day!! }.sorted())
    }

    @Test fun ordersByCategory() {
        val f = appt(cat = "FOLLOW_UP"); val r = appt(cat = "RECURRENCE"); val i = appt(cat = "INTERIM"); val fr = appt(cat = "FRESH")
        val s = run(listOf(f, r, i, fr))
        assertEquals(listOf(WED, WED, WED), listOf(fr, r, i).map { s.getValue(it.id).day })
        assertEquals(FRI, s.getValue(f.id).day)
    }

    @Test fun waitingDaysAndUrgent() {
        assertEquals(23, FdgSuggest.score(appt(cat = "FOLLOW_UP", created = day(1)), MON).first)
        assertEquals(40, FdgSuggest.score(appt(cat = "FRESH"), MON).first)
        assertEquals(60, FdgSuggest.score(appt(cat = "FOLLOW_UP", reason = "Oncologist asked"), MON).first)
        assertEquals(50, FdgSuggest.score(appt(created = MON.minusDays(100)), MON).first)
    }

    @Test fun neverAfterDischarge() {
        val full = List(3) { booked(WED, source = PatientSource.WARD) }
        val thu = appt(source = PatientSource.WARD, dischargeBy = THU)
        val fri = appt(source = PatientSource.WARD, dischargeBy = FRI)
        val s = run(listOf(thu, fri), full)
        assertNull(s.getValue(thu.id).day)
        assertTrue(s.getValue(thu.id).problem.contains("before discharge"))
        assertEquals(FRI, s.getValue(fri.id).day)
    }

    @Test fun skipsHolidaysUnavailableNotBeforeAndClashes() {
        val a = appt(away = listOf(FRI))
        val b = appt(notBefore = THU)
        val c = appt()
        val clash = appt(personId = c.personId, type = ServiceType.BONE_SCAN, dateTime = Dates.millis(WED, LocalTime.of(10, 0)), status = AppointmentStatus.CONFIRMED)
        val s = run(listOf(a, b, c), listOf(clash), holidays = listOf(Holiday("h", Dates.millis(WED), "Holiday")))
        assertEquals(MON2, s.getValue(a.id).day)
        assertEquals(FRI, s.getValue(b.id).day)
        assertEquals(FRI, s.getValue(c.id).day)
        val closed = run(listOf(appt()), scanDays = fdg.copy(closedDates = listOf(Dates.millis(WED))))
        assertEquals(FRI, closed.values.first().day)
    }

    @Test fun usesExtraDays() {
        val s = run(listOf(appt()), scanDays = fdg.copy(extraDates = listOf(Dates.millis(TUE))))
        assertEquals(TUE, s.values.first().day)
    }

    @Test fun countsBookedIgnoresCancelled() {
        val others = listOf(booked(WED), booked(WED), booked(WED, status = AppointmentStatus.CANCELLED), booked(WED, type = ServiceType.PET_CT_PSMA))
        val a = appt(); val b = appt()
        val s = run(listOf(a, b), others)
        assertEquals(listOf(WED, FRI), listOf(a, b).map { s.getValue(it.id).day })
    }

    @Test fun dateOnlyEveryoneAt830() {
        val a = appt(); val b = appt()
        val s = run(listOf(a, b), listOf(booked(WED)))
        assertEquals(Dates.millis(WED, LocalTime.of(8, 30)), s.getValue(a.id).dateTime)
        assertEquals(Dates.millis(WED, LocalTime.of(8, 30)), s.getValue(b.id).dateTime)
    }

    @Test fun plainWordReasons() {
        val a = appt(source = PatientSource.ICU, cat = "FRESH", reason = "surgery next week", dischargeBy = FRI, created = day(13))
        assertEquals(
            listOf("ICU, goes first", "Priority: urgent (surgery next week)", "Fresh case, waiting 1 day", "Going home ${Dates.date(Dates.millis(FRI))}"),
            run(listOf(a)).getValue(a.id).reasons,
        )
    }

    @Test fun customLimitSplitsInHalf() {
        assertEquals(mapOf(FdgSuggest.Pool.OPD to 3, FdgSuggest.Pool.WARD to 3), FdgSuggest.poolCapacity(6))
        assertEquals(mapOf(FdgSuggest.Pool.OPD to 3, FdgSuggest.Pool.WARD to 2), FdgSuggest.poolCapacity(5))
        val opd = List(4) { appt() }
        val s = run(opd, scanDays = fdg.copy(capacity = 8))
        assertEquals(listOf(WED, WED, WED, WED), opd.map { s.getValue(it.id).day })
    }

    @Test fun ignoresOtherScansAndPlanned() {
        assertTrue(run(listOf(appt(type = ServiceType.BONE_SCAN), booked(WED))).isEmpty())
    }

    // Settings → FDG planning (round 18).
    @Test fun usesPlacesSetByAdmin() {
        val rules = FdgSuggest.rulesFrom(mapOf("opdPerDay" to 4L, "wardPerDay" to 2L))
        val opd = List(5) { appt() }
        val ward = List(3) { appt(source = PatientSource.WARD) }
        val s = run(opd + ward, rules = rules)
        assertEquals(listOf(WED, WED, WED, WED, FRI), opd.map { s.getValue(it.id).day })
        assertEquals(listOf(WED, WED, FRI), ward.map { s.getValue(it.id).day })
    }

    @Test fun sharingCanBeOffOrEarlier() {
        val opd = List(4) { appt() }
        val off = run(opd, today = TUE, rules = FdgSuggest.rulesFrom(mapOf("spillOver" to false)))
        assertEquals(FRI, off.getValue(opd[3].id).day)
        val early = run(opd, rules = FdgSuggest.rulesFrom(mapOf("spillDaysBefore" to 2L)))
        assertEquals(WED, early.getValue(opd[3].id).day)
        assertTrue(early.getValue(opd[3].id).spill)
    }

    @Test fun usesAdminPointsAndTime() {
        val rules = FdgSuggest.rulesFrom(mapOf("followUp" to 60L, "perWaitDay" to 2L, "maxWaitPoints" to 10L, "urgent" to 5L, "reportTime" to "09:15"))
        val fr = appt(cat = "FRESH"); val r = appt(cat = "RECURRENCE"); val i = appt(cat = "INTERIM"); val f = appt(cat = "FOLLOW_UP")
        val s = run(listOf(fr, r, i, f), rules = rules)
        assertEquals(WED, s.getValue(f.id).day)
        assertEquals(FRI, s.getValue(i.id).day)
        assertEquals(Dates.millis(WED, LocalTime.of(9, 15)), s.getValue(f.id).dateTime)
        assertEquals(70, FdgSuggest.score(appt(cat = "FOLLOW_UP", created = day(1)), MON, rules).first)
        assertEquals(69, FdgSuggest.score(appt(cat = "FOLLOW_UP", created = day(12), reason = "x"), MON, rules).first)
    }

    @Test fun icuCanBeTreatedLikeWard() {
        val ward = List(3) { appt(source = PatientSource.WARD, cat = "FRESH") }
        val icu = appt(source = PatientSource.ICU, cat = "FOLLOW_UP")
        val s = run(ward + icu, rules = FdgSuggest.rulesFrom(mapOf("icuFirst" to false)))
        assertEquals(FRI, s.getValue(icu.id).day)
        assertTrue(s.getValue(icu.id).reasons.first() != "ICU, goes first")
    }

    @Test fun defaultsOldLimitAndRanges() {
        assertEquals(FdgSuggest.Rules(), FdgSuggest.rulesFrom(null))
        val old = FdgSuggest.rulesFrom(null, fdg.copy(capacity = 5))
        assertEquals(3 to 2, old.opdPerDay to old.wardPerDay)
        val mixed = FdgSuggest.rulesFrom(mapOf("opdPerDay" to 2L), fdg.copy(capacity = 8))
        assertEquals(2 to 3, mixed.opdPerDay to mixed.wardPerDay)
        val bad = FdgSuggest.rulesFrom(mapOf("opdPerDay" to -4L, "urgent" to 9999L, "reportTime" to "25:00", "fresh" to "x", "spillOver" to "no"))
        assertEquals(listOf<Any>(0, 200, "08:30", 40, true), listOf<Any>(bad.opdPerDay, bad.urgent, bad.reportTime, bad.fresh, bad.spillOver))
        assertEquals("OPD places 3 → 4; Share unused places on → off",
            FdgSuggest.describeChanges(FdgSuggest.Rules(), FdgSuggest.Rules(opdPerDay = 4, spillOver = false)))
    }
}
