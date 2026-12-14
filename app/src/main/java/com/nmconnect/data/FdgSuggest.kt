package com.nmconnect.data

import java.time.DayOfWeek
import java.time.LocalDate
import java.time.LocalTime
import java.time.temporal.ChronoUnit

/**
 * Auto-suggested dates for FDG PET-CT (round 9). Pure: reads the waiting list and the booked days and
 * returns a suggested day and time for each waiting patient. Nothing is saved until staff confirm.
 * Same rules as web/src/fdgSuggest.ts (both have unit tests with the same cases).
 */
object FdgSuggest {
    /** Two pools share the day: OPD, and ward + ICU. */
    enum class Pool(val label: String) { OPD("OPD"), WARD("Ward / ICU") }

    const val PER_DAY = 6
    const val HORIZON_DAYS = 120
    const val URGENT_POINTS = 50
    const val DISCHARGE_SOON_POINTS = 25
    const val DISCHARGE_SOON_DAYS = 7
    const val MAX_WAIT_POINTS = 30

    fun tierPoints(category: String): Int = when (category) {
        "FRESH" -> 40
        "RECURRENCE" -> 30
        "FOLLOW_UP" -> 10
        else -> 20 // INTERIM, or not set
    }

    data class Suggestion(
        val appointmentId: String,
        val pool: Pool,
        val score: Int,
        /** Why this score, in words: "ICU first", "Fresh case +40", "Waiting 6 days +6". */
        val reasons: List<String>,
        /** Suggested day, or null when no day fits (see [problem]). */
        val day: LocalDate?,
        /** Suggested reporting time, epoch ms, or 0. */
        val dateTime: Long,
        /** True when the day uses a place released from the other pool (day before the scan). */
        val spill: Boolean,
        val problem: String,
    )

    fun poolOf(a: Appointment) = if (a.source == PatientSource.OPD) Pool.OPD else Pool.WARD

    /** Half the places each; OPD gets the odd one. */
    fun poolCapacity(total: Int): Map<Pool, Int> {
        val opd = (total + 1) / 2
        return mapOf(Pool.OPD to opd, Pool.WARD to total - opd)
    }

    private fun counts(a: Appointment) = a.dateTime > 0 && a.status != AppointmentStatus.CANCELLED && a.status != AppointmentStatus.NO_SHOW
    private fun samePatient(a: Appointment, b: Appointment) = a.id != b.id &&
        if (a.personId.isNotEmpty()) a.personId == b.personId else a.patientId.isNotEmpty() && a.patientId == b.patientId && a.patientName == b.patientName

    private fun day(ms: Long) = Dates.toLocalDate(ms)

    /** Priority score within a pool. Higher goes first. */
    fun score(a: Appointment, today: LocalDate): Pair<Int, List<String>> {
        val reasons = mutableListOf<String>()
        val tier = tierPoints(a.petCategory)
        reasons += "${PetCategory.labelOf(a.petCategory).ifEmpty { "Category not set" }} +$tier"
        var s = tier
        val waited = if (a.createdAt > 0) maxOf(0L, ChronoUnit.DAYS.between(day(a.createdAt), today)).toInt() else 0
        val w = minOf(MAX_WAIT_POINTS, waited)
        if (w > 0) { s += w; reasons += "Waiting $waited day${if (waited == 1) "" else "s"} +$w" }
        if (a.priorityReason.isNotBlank()) { s += URGENT_POINTS; reasons += "Urgent: ${a.priorityReason.trim()} +$URGENT_POINTS" }
        if (a.source != PatientSource.OPD && a.dischargeBy > 0 && ChronoUnit.DAYS.between(today, day(a.dischargeBy)) <= DISCHARGE_SOON_DAYS) {
            s += DISCHARGE_SOON_POINTS; reasons += "Discharge ${Dates.date(a.dischargeBy)} +$DISCHARGE_SOON_POINTS"
        }
        return s to reasons
    }

    private fun isFdgDay(sd: ScanDays, d: LocalDate, holidays: Set<LocalDate>) =
        sd.isScanDay(d) && d.dayOfWeek != DayOfWeek.SUNDAY && d !in holidays

    /**
     * - Each day has 6 places (or scanDays.capacity): half OPD, half ward + ICU.
     * - Within a pool: ICU before ward, then by score (category, waiting days, urgent, discharge soon).
     * - Earliest day is tomorrow, or the patient's "not before" date. Skips holidays, closed days, days the
     *   patient can't come and days the patient already has another visit.
     * - Ward/ICU with an expected discharge date: on or before it, otherwise flagged.
     * - Spill-over: from the day before a scan day, free places in one pool may be used by the other.
     */
    fun suggest(
        waiting: List<Appointment>, appointments: List<Appointment>, scanDays: ScanDays, holidays: List<Holiday>,
        today: LocalDate, times: List<LocalTime> = Dates.slots, horizonDays: Int = HORIZON_DAYS,
    ): List<Suggestion> {
        val total = if (scanDays.capacity > 0) scanDays.capacity else PER_DAY
        val cap = poolCapacity(total)
        val holidayDays = holidays.map { day(it.date) }.toSet()
        val tomorrow = today.plusDays(1)
        val used = HashMap<LocalDate, MutableMap<Pool, Int>>()
        val taken = HashMap<LocalDate, MutableSet<Long>>()
        fun usedOn(d: LocalDate) = used.getOrPut(d) { mutableMapOf(Pool.OPD to 0, Pool.WARD to 0) }
        fun takenOn(d: LocalDate) = taken.getOrPut(d) { mutableSetOf() }
        for (a in appointments) {
            if (a.type != ServiceType.PET_CT_FDG || !counts(a) || day(a.dateTime).isBefore(today)) continue
            val d = day(a.dateTime)
            usedOn(d).merge(poolOf(a), 1, Int::plus)
            takenOn(d) += a.dateTime
        }

        data class Item(val a: Appointment, val score: Int, val reasons: List<String>)
        val queue = waiting
            .filter { it.type == ServiceType.PET_CT_FDG && it.status == AppointmentStatus.REQUESTED && it.dateTime == 0L }
            .map { val (s, r) = score(it, today); Item(it, s, r) }
            .sortedWith(
                compareByDescending<Item> { it.a.source == PatientSource.ICU }
                    .thenByDescending { it.score }
                    .thenBy { it.a.createdAt }
                    .thenBy { it.a.id }
            )

        return queue.map { (a, s, reasons) ->
            val pool = poolOf(a)
            val other = if (pool == Pool.OPD) Pool.WARD else Pool.OPD
            val why = listOf(when (a.source) { PatientSource.ICU -> "ICU first"; PatientSource.WARD -> "Ward"; else -> "OPD" }) + reasons
            val start = if (a.notBefore > 0 && day(a.notBefore).isAfter(tomorrow)) day(a.notBefore) else tomorrow
            val limit = if (pool == Pool.WARD && a.dischargeBy > 0) day(a.dischargeBy) else null
            val away = a.unavailableDates.map { day(it) }.toSet()
            val busyDays = appointments.filter { samePatient(a, it) && counts(it) }.map { day(it.dateTime) }.toSet()
            var found: Suggestion? = null
            for (i in 0 until horizonDays) {
                val d = start.plusDays(i.toLong())
                if (limit != null && d.isAfter(limit)) break
                if (!isFdgDay(scanDays, d, holidayDays) || d in away || d in busyDays) continue
                val u = usedOn(d)
                val inPool = u.getValue(pool) < cap.getValue(pool)
                val released = ChronoUnit.DAYS.between(today, d) <= 1 && u.getValue(other) < cap.getValue(other) && u.values.sum() < total
                if (!inPool && !released) continue
                u.merge(pool, 1, Int::plus)
                val t = takenOn(d)
                val at = times.map { Dates.millis(d, it) }.firstOrNull { it !in t } ?: Dates.millis(d, times.last())
                t += at
                found = Suggestion(a.id, pool, s, why, d, at, !inPool, "")
                break
            }
            found ?: Suggestion(
                a.id, pool, s, why, null, 0L, false,
                if (limit != null) "No free ward/ICU place before discharge on ${Dates.date(Dates.millis(limit))}. Plan by hand or open an extra FDG day."
                else "No free ${if (pool == Pool.OPD) "OPD" else "ward/ICU"} place in the next $horizonDays days.",
            )
        }
    }
}
