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
    /** Every FDG patient is asked to come in the morning; the suggestion never spreads them over the day. */
    val DEFAULT_TIME: LocalTime = LocalTime.of(8, 30)

    fun tierPoints(category: String, r: Rules = Rules()): Int = when (category) {
        "FRESH" -> r.fresh
        "RECURRENCE" -> r.recurrence
        "INTERIM" -> r.interim
        "FOLLOW_UP" -> r.followUp
        else -> r.notSet
    }

    /** Firestore settings/fdgPlanning (Admin writes, staff read). */
    const val SETTINGS_ID = "fdgPlanning"

    /**
     * Values an Admin can change in Settings → FDG planning (round 18). Same names, defaults and limits as the
     * web (FdgRules in web/src/fdgSuggest.ts).
     */
    data class Rules(
        val opdPerDay: Int = 3, val wardPerDay: Int = 3,
        val fresh: Int = 40, val recurrence: Int = 30, val interim: Int = 20, val notSet: Int = 20, val followUp: Int = 10,
        val perWaitDay: Int = 1, val maxWaitPoints: Int = 30, val urgent: Int = 50,
        val dischargeSoonDays: Int = 7, val dischargeSoon: Int = 25,
        val icuFirst: Boolean = true, val spillOver: Boolean = true, val spillDaysBefore: Int = 1,
        /** "08:30" */
        val reportTime: String = "08:30", val horizonDays: Int = HORIZON_DAYS,
    ) {
        val time: LocalTime get() = LocalTime.parse(reportTime)
        fun toMap(): Map<String, Any> = mapOf(
            "opdPerDay" to opdPerDay, "wardPerDay" to wardPerDay, "fresh" to fresh, "recurrence" to recurrence, "interim" to interim,
            "notSet" to notSet, "followUp" to followUp, "perWaitDay" to perWaitDay, "maxWaitPoints" to maxWaitPoints, "urgent" to urgent,
            "dischargeSoonDays" to dischargeSoonDays, "dischargeSoon" to dischargeSoon, "icuFirst" to icuFirst, "spillOver" to spillOver,
            "spillDaysBefore" to spillDaysBefore, "reportTime" to reportTime, "horizonDays" to horizonDays,
        )
    }

    /** Allowed range of each number, so a typo can't break planning. */
    val LIMITS: Map<String, IntRange> = mapOf(
        "opdPerDay" to 0..30, "wardPerDay" to 0..30, "fresh" to 0..200, "recurrence" to 0..200, "interim" to 0..200, "notSet" to 0..200,
        "followUp" to 0..200, "perWaitDay" to 0..10, "maxWaitPoints" to 0..200, "urgent" to 0..200, "dischargeSoonDays" to 0..30,
        "dischargeSoon" to 0..200, "spillDaysBefore" to 1..7, "horizonDays" to 14..365,
    )

    val LABELS: Map<String, String> = linkedMapOf(
        "opdPerDay" to "OPD places", "wardPerDay" to "Ward/ICU places", "fresh" to "Fresh case", "recurrence" to "Recurrence",
        "interim" to "Interim response", "notSet" to "Category not set", "followUp" to "Follow-up", "perWaitDay" to "Points per waiting day",
        "maxWaitPoints" to "Most waiting points", "urgent" to "Urgent", "dischargeSoonDays" to "Going home within (days)",
        "dischargeSoon" to "Going home soon", "icuFirst" to "ICU first", "spillOver" to "Share unused places",
        "spillDaysBefore" to "Share from (days before)", "reportTime" to "Reporting time", "horizonDays" to "Look ahead (days)",
    )

    private val TIME_RE = Regex("^([01]\\d|2[0-3]):([0-5]\\d)$")

    /**
     * Rules in force: the saved settings (missing or bad values fall back to the defaults). With nothing saved, an
     * old scanDays capacity for FDG still splits half and half, as before round 18.
     */
    fun rulesFrom(saved: Map<String, Any?>?, scanDays: ScanDays? = null): Rules {
        val r = saved ?: emptyMap()
        val d = Rules().toMap()
        fun int(k: String): Int {
            val v = r[k]
            val x = when (v) { is Number -> v.toDouble(); is String -> v.trim().toDoubleOrNull(); else -> null }
            val range = LIMITS.getValue(k)
            return if (x == null || x.isNaN()) d[k] as Int else Math.round(x).toInt().coerceIn(range)
        }
        var out = Rules(
            int("opdPerDay"), int("wardPerDay"), int("fresh"), int("recurrence"), int("interim"), int("notSet"), int("followUp"),
            int("perWaitDay"), int("maxWaitPoints"), int("urgent"), int("dischargeSoonDays"), int("dischargeSoon"),
            (r["icuFirst"] as? Boolean) ?: true, (r["spillOver"] as? Boolean) ?: true, int("spillDaysBefore"),
            (r["reportTime"] as? String)?.takeIf { TIME_RE.matches(it) } ?: "08:30", int("horizonDays"),
        )
        if (r["opdPerDay"] == null && r["wardPerDay"] == null && scanDays != null && scanDays.capacity > 0) {
            val c = poolCapacity(scanDays.capacity)
            out = out.copy(opdPerDay = c.getValue(Pool.OPD), wardPerDay = c.getValue(Pool.WARD))
        }
        return out
    }

    /** What changed, for the access log: "OPD places 3 → 4; Urgent 50 → 60". */
    fun describeChanges(before: Rules, after: Rules): String {
        val b = before.toMap(); val a = after.toMap()
        fun show(v: Any?) = when (v) { true -> "on"; false -> "off"; else -> v.toString() }
        return LABELS.keys.filter { b[it] != a[it] }.joinToString("; ") { "${LABELS[it]} ${show(b[it])} → ${show(a[it])}" }
    }

    data class Suggestion(
        val appointmentId: String,
        val pool: Pool,
        val score: Int,
        /** Why, in plain words: "ICU, goes first", "Priority: urgent (surgery next week)", "Fresh case, waiting 1 day". */
        val reasons: List<String>,
        /** Suggested day, or null when no day fits (see [problem]). */
        val day: LocalDate?,
        /** The day at the default reporting time (8:30 AM), epoch ms, or 0. Staff may pick another time. */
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
    fun score(a: Appointment, today: LocalDate, r: Rules = Rules()): Pair<Int, List<String>> {
        val reasons = mutableListOf<String>()
        val tier = tierPoints(a.petCategory, r)
        var line = PetCategory.labelOf(a.petCategory).ifEmpty { "Category not set" }
        var s = tier
        val waited = if (a.createdAt > 0) maxOf(0L, ChronoUnit.DAYS.between(day(a.createdAt), today)).toInt() else 0
        val w = minOf(r.maxWaitPoints, waited * r.perWaitDay)
        s += w
        if (waited > 0) line += ", waiting $waited day${if (waited == 1) "" else "s"}"
        if (a.priorityReason.isNotBlank()) { s += r.urgent; reasons += "Priority: urgent (${a.priorityReason.trim()})" }
        reasons += line
        if (a.source != PatientSource.OPD && a.dischargeBy > 0 && ChronoUnit.DAYS.between(today, day(a.dischargeBy)) <= r.dischargeSoonDays) {
            s += r.dischargeSoon; reasons += "Going home ${Dates.date(a.dischargeBy)}"
        }
        return s to reasons
    }

    private fun isFdgDay(sd: ScanDays, d: LocalDate, holidays: Set<LocalDate>) =
        sd.isScanDay(d) && d.dayOfWeek != DayOfWeek.SUNDAY && d !in holidays

    /**
     * - Each day has places for OPD and for ward + ICU (Settings → FDG planning; default 3 + 3).
     * - Within a pool: ICU before ward (unless switched off), then by score (category, waiting days, urgent, discharge soon).
     * - Earliest day is tomorrow, or the patient's "not before" date. Skips holidays, closed days, days the
     *   patient can't come and days the patient already has another visit.
     * - Ward/ICU with an expected discharge date: on or before it, otherwise flagged.
     * - Spill-over (can be switched off): from the day before a scan day (or more days, if set), free places in one pool may be used by the other.
     */
    fun suggest(
        waiting: List<Appointment>, appointments: List<Appointment>, scanDays: ScanDays, holidays: List<Holiday>,
        today: LocalDate, horizonDays: Int? = null, rules: Rules? = null,
    ): List<Suggestion> {
        val r = rules ?: rulesFrom(null, scanDays)
        val horizon = horizonDays ?: r.horizonDays
        val cap = mapOf(Pool.OPD to r.opdPerDay, Pool.WARD to r.wardPerDay)
        val total = r.opdPerDay + r.wardPerDay
        val holidayDays = holidays.map { day(it.date) }.toSet()
        val tomorrow = today.plusDays(1)
        val used = HashMap<LocalDate, MutableMap<Pool, Int>>()
        fun usedOn(d: LocalDate) = used.getOrPut(d) { mutableMapOf(Pool.OPD to 0, Pool.WARD to 0) }
        for (a in appointments) {
            if (a.type != ServiceType.PET_CT_FDG || !counts(a) || day(a.dateTime).isBefore(today)) continue
            val d = day(a.dateTime)
            usedOn(d).merge(poolOf(a), 1, Int::plus)
        }

        data class Item(val a: Appointment, val score: Int, val reasons: List<String>)
        val queue = waiting
            .filter { it.type == ServiceType.PET_CT_FDG && it.status == AppointmentStatus.REQUESTED && it.dateTime == 0L }
            .map { val (s, why) = score(it, today, r); Item(it, s, why) }
            .sortedWith(
                compareByDescending<Item> { r.icuFirst && it.a.source == PatientSource.ICU }
                    .thenByDescending { it.score }
                    .thenBy { it.a.createdAt }
                    .thenBy { it.a.id }
            )

        return queue.map { (a, s, reasons) ->
            val pool = poolOf(a)
            val other = if (pool == Pool.OPD) Pool.WARD else Pool.OPD
            val why = (if (r.icuFirst && a.source == PatientSource.ICU) listOf("ICU, goes first") else emptyList()) + reasons
            val start = if (a.notBefore > 0 && day(a.notBefore).isAfter(tomorrow)) day(a.notBefore) else tomorrow
            val limit = if (pool == Pool.WARD && a.dischargeBy > 0) day(a.dischargeBy) else null
            val away = a.unavailableDates.map { day(it) }.toSet()
            val busyDays = appointments.filter { samePatient(a, it) && counts(it) }.map { day(it.dateTime) }.toSet()
            var found: Suggestion? = null
            for (i in 0 until horizon) {
                val d = start.plusDays(i.toLong())
                if (limit != null && d.isAfter(limit)) break
                if (!isFdgDay(scanDays, d, holidayDays) || d in away || d in busyDays) continue
                val u = usedOn(d)
                val inPool = u.getValue(pool) < cap.getValue(pool)
                val released = r.spillOver && ChronoUnit.DAYS.between(today, d) <= r.spillDaysBefore && u.getValue(other) < cap.getValue(other) && u.values.sum() < total
                if (!inPool && !released) continue
                u.merge(pool, 1, Int::plus)
                found = Suggestion(a.id, pool, s, why, d, Dates.millis(d, r.time), !inPool, "")
                break
            }
            found ?: Suggestion(
                a.id, pool, s, why, null, 0L, false,
                if (cap.getValue(pool) == 0 && !r.spillOver) "No ${if (pool == Pool.OPD) "OPD" else "ward/ICU"} places are set for FDG days (Settings → FDG planning)."
                else if (limit != null) "No free ward/ICU place before discharge on ${Dates.date(Dates.millis(limit))}. Plan by hand or open an extra FDG day."
                else "No free ${if (pool == Pool.OPD) "OPD" else "ward/ICU"} place in the next $horizon days.",
            )
        }
    }
}
