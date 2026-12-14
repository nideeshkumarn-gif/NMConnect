package com.nmconnect.data

import java.time.DayOfWeek
import java.time.LocalDate
import java.time.format.DateTimeFormatter
import java.time.temporal.ChronoUnit
import java.util.Locale
import kotlin.math.ceil
import kotlin.math.roundToInt

/**
 * Department statistics for the staff app's Statistics screen. Same heads and sums as the web dashboard
 * (web/src/stats.ts): keep the two in step. Worked out on the phone from the lists staff can already read, so
 * nothing new is stored and the Firestore rules do not change. Numbers carry no names; each row keeps the patients
 * behind it ([StatRow.items]) only so a doctor or Admin can open it.
 */
object Stats {
    /** [from] first day, [to] last day, both included. */
    data class Range(val from: LocalDate, val to: LocalDate) {
        val fromMs: Long get() = Dates.millis(from)
        val toMs: Long get() = Dates.millis(to.plusDays(1))
        val label: String get() = if (from == to) fmt(from) else "${fmt(from)} to ${fmt(to)}"
        private fun fmt(d: LocalDate) = d.format(DateTimeFormatter.ofPattern("d MMM yyyy", Locale.ENGLISH))
    }

    enum class Preset(val label: String) { TODAY("Today"), WEEK("This week"), MONTH("This month"), LAST_MONTH("Last month"), YEAR("This year"), CUSTOM("Custom") }

    fun preset(p: Preset, today: LocalDate = Dates.today()): Range = when (p) {
        Preset.TODAY, Preset.CUSTOM -> Range(today, today)
        Preset.WEEK -> Range(today.with(DayOfWeek.MONDAY), today)
        Preset.MONTH -> Range(today.withDayOfMonth(1), today)
        Preset.LAST_MONTH -> today.withDayOfMonth(1).minusMonths(1).let { Range(it, it.plusMonths(1).minusDays(1)) }
        Preset.YEAR -> Range(today.withDayOfYear(1), today)
    }

    data class DrillItem(val name: String, val hid: String, val what: String, val whenMs: Long)
    data class StatRow(val label: String, val values: List<String>, val level: Int = 0, val items: List<DrillItem> = emptyList())
    data class StatTable(val id: String, val title: String, val columns: List<String>, val rows: List<StatRow>, val note: String = "")
    data class StatTile(val label: String, val value: String, val sub: String = "", val items: List<DrillItem> = emptyList())
    data class Bar(val label: String, val start: LocalDate, val pet: Int, val gamma: Int, val other: Int) { val total get() = pet + gamma + other }
    data class Result(val range: Range, val tiles: List<StatTile>, val tables: List<StatTable>, val bars: List<Bar>, val byMonth: Boolean)

    data class Input(
        val appointments: List<Appointment> = emptyList(),
        val reports: List<Report> = emptyList(),
        val people: List<Person> = emptyList(),
        val changeRequests: List<ChangeRequest> = emptyList(),
        val openSlots: List<OpenSlot> = emptyList(),
        val followUps: List<FollowUp> = emptyList(),
        val followUpRequests: List<FollowUpRequest> = emptyList(),
        val therapyPlans: List<TherapyPlan> = emptyList(),
        /** Only the signed-in doctor's own teleconsults: the rules keep the rest private. */
        val myConsults: List<Consult> = emptyList(),
    )

    /** Doctors and Admins may open a number to see the patients behind it; the rest of the staff see numbers only. */
    fun canSeePatients(u: UserProfile?) = u != null && (u.admin || u.staffRole == "DOCTOR")

    fun isDone(a: Appointment) = a.status == AppointmentStatus.COMPLETED || a.status == AppointmentStatus.REPORT_READY
    private fun isScan(t: ServiceType) = t.category == ServiceCategory.PET || t.category == ServiceCategory.GAMMA
    private fun isUrgent(a: Appointment) = a.source != PatientSource.OPD || a.priorityReason.isNotBlank()
    fun daysBetween(a: Long, b: Long): Int = ChronoUnit.DAYS.between(Dates.toLocalDate(a), Dates.toLocalDate(b)).toInt()

    fun median(xs: List<Int>): Double? {
        if (xs.isEmpty()) return null
        val s = xs.sorted(); val m = s.size / 2
        return if (s.size % 2 == 1) s[m].toDouble() else (s[m - 1] + s[m]) / 2.0
    }
    fun average(xs: List<Int>): Double? = if (xs.isEmpty()) null else xs.sum().toDouble() / xs.size
    fun within90(xs: List<Int>): Double? {
        if (xs.isEmpty()) return null
        val s = xs.sorted()
        return s[minOf(s.size - 1, ceil(0.9 * s.size).toInt() - 1)].toDouble()
    }
    /** Days with at most one decimal; "–" when there is nothing to measure. */
    fun days(d: Double?): String = when {
        d == null -> "–"
        d == Math.floor(d) -> d.toLong().toString()
        else -> String.format(Locale.ENGLISH, "%.1f", d)
    }
    fun pct(n: Int, of: Int): String = if (of == 0) "–" else "${(n * 100.0 / of).roundToInt()}%"

    private val PET_CATS = listOf("FRESH", "INTERIM", "FOLLOW_UP", "RECURRENCE")
    private val CATS = listOf(ServiceCategory.PET, ServiceCategory.GAMMA, ServiceCategory.THERAPY, ServiceCategory.OPD)

    fun compute(input: Input, range: Range, now: Long = System.currentTimeMillis()): Result {
        val from = range.fromMs; val to = range.toMs
        fun inR(ms: Long) = ms > 0 && ms >= from && ms < to
        val byId = input.people.filter { it.id.isNotBlank() }.associateBy { it.id }
        val byAccount = input.people.filter { it.accountId.isNotBlank() && it.relation == Relation.SELF }.associateBy { it.accountId }
        fun personOf(personId: String, patientId: String) = byId[personId] ?: if (patientId.isNotBlank()) byAccount[patientId] else null
        val apptById = input.appointments.associateBy { it.id }
        fun item(personId: String, patientId: String, name: String, what: String, whenMs: Long) = DrillItem(name, personOf(personId, patientId)?.hospitalId.orEmpty(), what, whenMs)
        fun aItem(a: Appointment, what: String = a.type.label) = item(a.personId, a.patientId, a.patientName, what, if (a.dateTime > 0) a.dateTime else a.createdAt)
        fun aRow(label: String, list: List<Appointment>, values: List<Any>, level: Int = 0) = StatRow(label, values.map { it.toString() }, level, list.map { aItem(it) })
        fun patientsIn(list: List<Appointment>) = list.map { it.personId.ifBlank { it.patientId.ifBlank { it.patientName } } }.toSet().size
        fun waits(list: List<Appointment>) = list.filter { it.createdAt > 0 && it.dateTime >= it.createdAt }.map { daysBetween(it.createdAt, it.dateTime) }

        val inPeriod = input.appointments.filter { inR(it.dateTime) }
        val booked = inPeriod.filter { it.status != AppointmentStatus.REQUESTED }
        val done = inPeriod.filter(::isDone)
        val noShow = inPeriod.filter { it.status == AppointmentStatus.NO_SHOW }
        val cancelled = inPeriod.filter { it.status == AppointmentStatus.CANCELLED }
        val newRequests = input.appointments.filter { inR(it.createdAt) }
        val scansDone = done.filter { isScan(it.type) }
        val pet = scansDone.filter { it.type.category == ServiceCategory.PET }
        val repsReady = input.reports.filter { inR(it.readyAt) }
        val turnaround = repsReady.mapNotNull { r -> apptById[r.appointmentId]?.takeIf { it.dateTime > 0 && r.readyAt >= it.dateTime }?.let { daysBetween(it.dateTime, r.readyAt) } }

        val tiles = listOf(
            StatTile("Scans done", "${scansDone.size}", "${pet.size} PET · ${scansDone.count { it.type.category == ServiceCategory.GAMMA }} gamma", scansDone.map { aItem(it) }),
            StatTile("Patients seen", "${patientsIn(done)}", "${done.size} visit${if (done.size == 1) "" else "s"} done"),
            StatTile("New requests", "${newRequests.size}", "${newRequests.count { it.source != PatientSource.OPD }} ward / ICU",
                newRequests.map { item(it.personId, it.patientId, it.patientName, it.type.label, it.createdAt) }),
            StatTile("Reports ready", "${repsReady.size}", median(turnaround)?.let { "median ${days(it)} day${if (it == 1.0) "" else "s"} after the scan" } ?: "none in this period"),
            StatTile("Median wait for a scan", "${days(median(waits(scansDone)))} d", "request to scan day"),
            StatTile("Did not attend", "${noShow.size}", "${pct(noShow.size, booked.size)} of booked", noShow.map { aItem(it) }),
            StatTile("Cancelled / declined", "${cancelled.size}", "${pct(cancelled.size, booked.size)} of booked", cancelled.map { aItem(it) }),
        )

        val tables = mutableListOf<StatTable>()

        // 1. By type.
        fun counts(list: List<Appointment>): List<Int> {
            val b = list.filter { it.status != AppointmentStatus.REQUESTED }
            return listOf(b.size, b.count(::isDone), b.count { it.status == AppointmentStatus.NO_SHOW }, b.count { it.status == AppointmentStatus.CANCELLED })
        }
        val typeRows = mutableListOf<StatRow>()
        for (c in CATS) {
            val list = inPeriod.filter { it.type.category == c }
            typeRows += aRow(c.label, list.filter(::isDone), counts(list))
            for (t in ServiceType.entries.filter { it.category == c }) {
                val lt = list.filter { it.type == t }
                if (lt.any { it.status != AppointmentStatus.REQUESTED }) typeRows += aRow(t.label, lt.filter(::isDone), counts(lt), 1)
            }
        }
        typeRows += aRow("All", done, counts(inPeriod))
        tables += StatTable("types", "Scans, therapy and OPD by type", listOf("Booked", "Done", "Did not attend", "Cancelled"), typeRows,
            "Counted on the visit date. Open a row to see the patients who were done.")

        // 2. OPD, ward, ICU.
        tables += StatTable("source", "OPD, ward and ICU", listOf("Requests", "Scans done", "Median wait (days)"),
            listOf(PatientSource.OPD, PatientSource.WARD, PatientSource.ICU).map { s ->
                val d = scansDone.filter { it.source == s }
                aRow(s.label, d, listOf(newRequests.count { it.source == s && isScan(it.type) }, d.size, days(median(waits(d)))))
            }, "Requests = scan requests received in the period.")

        // 3. Serving / Veteran / Civilian; 4. sex and age.
        fun grouped(label: String, list: List<Appointment>) = aRow(label, list, listOf(list.size, patientsIn(list)))
        val catRows = PersonCategory.entries.map { k -> grouped(k.label, done.filter { personOf(it.personId, it.patientId)?.category == k }) }.toMutableList()
        done.filter { personOf(it.personId, it.patientId) == null }.takeIf { it.isNotEmpty() }?.let { catRows += grouped("Not recorded", it) }
        tables += StatTable("category", "Serving, Veteran and Civilian", listOf("Visits done", "Patients"), catRows)

        val sexAge = Sex.entries.map { s -> grouped(s.label, done.filter { personOf(it.personId, it.patientId)?.sex == s }) }.filter { it.values[0] != "0" }.toMutableList()
        listOf(Triple("under 15", 1, 14), Triple("15 to 44", 15, 44), Triple("45 to 64", 45, 64), Triple("65 and over", 65, 200)).forEach { (label, lo, hi) ->
            sexAge += grouped("Age $label", done.filter { (personOf(it.personId, it.patientId)?.age ?: 0) in lo..hi })
        }
        done.filter { (personOf(it.personId, it.patientId)?.age ?: 0) == 0 }.takeIf { it.isNotEmpty() }?.let { sexAge += grouped("Age not recorded", it) }
        tables += StatTable("sexage", "Sex and age", listOf("Visits done", "Patients"), sexAge)

        // 5. Why PET scans were done.
        val petRows = PET_CATS.map { k -> pet.filter { it.petCategory == k }.let { aRow(PetCategory.labelOf(k), it, listOf(it.size, pct(it.size, pet.size))) } }.toMutableList()
        pet.filter { it.petCategory.isBlank() }.takeIf { it.isNotEmpty() }?.let { petRows += aRow("Not recorded", it, listOf(it.size, pct(it.size, pet.size))) }
        tables += StatTable("petcat", "PET scans: why they were done", listOf("Scans", "Share"), petRows)

        // 6. Referred by speciality.
        val spec = scansDone.groupBy { it.referrerSpeciality.trim().ifBlank { "Not recorded" } }
        val specRows = spec.entries.sortedWith(compareBy<Map.Entry<String, List<Appointment>>> { it.key == "Not recorded" }.thenByDescending { it.value.size })
            .map { (k, l) -> aRow(k, l, listOf(l.size, pct(l.size, scansDone.size))) }
        tables += StatTable("referrers", "Referred by speciality", listOf("Scans done", "Share"), specRows)

        // 7. Waiting time.
        fun waitRow(label: String, list: List<Appointment>, level: Int = 0) = waits(list).let { w -> aRow(label, list, listOf(w.size, days(median(w)), days(average(w)), days(within90(w))), level) }
        val nowWaiting = input.appointments.filter { it.status == AppointmentStatus.REQUESTED && it.dateTime == 0L && isScan(it.type) }
        val oldest = nowWaiting.filter { it.createdAt > 0 }.maxOfOrNull { daysBetween(it.createdAt, now) } ?: 0
        tables += StatTable("wait", "Waiting time, request to scan", listOf("Scans", "Median days", "Average days", "9 in 10 within"), listOf(
            waitRow("All scans", scansDone),
            waitRow("PET", pet, 1), waitRow("FDG PET-CT", pet.filter { it.type == ServiceType.PET_CT_FDG }, 1),
            waitRow("Gamma", scansDone.filter { it.type.category == ServiceCategory.GAMMA }, 1),
            waitRow("Ward, ICU or priority", scansDone.filter(::isUrgent)), waitRow("Routine OPD", scansDone.filter { !isUrgent(it) }),
        ), "Waiting for a date now: ${nowWaiting.size} request${if (nowWaiting.size == 1) "" else "s"}" +
            (if (nowWaiting.isNotEmpty()) ", the oldest $oldest day${if (oldest == 1) "" else "s"}" else "") + ".")

        // 8. Reports.
        fun rItem(r: Report, whenMs: Long) = item(r.personId, r.patientId, r.patientName, r.title.ifBlank { ServiceType.entries.firstOrNull { it.name == r.type }?.label ?: "Report" }, whenMs)
        fun rRow(label: String, list: List<Report>, of: Int, d: Double?, whenOf: (Report) -> Long, level: Int = 0) =
            StatRow(label, listOf("${list.size}", pct(list.size, of), days(d)), level, list.map { rItem(it, whenOf(it)) })
        val withApp = repsReady.filter { it.patientId.isNotBlank() }
        val opened = withApp.filter { it.openedAt > 0 }
        val collected = repsReady.filter { it.collectedAt > 0 }
        val awaiting = inPeriod.filter { it.status == AppointmentStatus.COMPLETED && isScan(it.type) }
        tables += StatTable("reports", "Reports: ready, opened and collected", listOf("Count", "Share", "Median days"), listOf(
            rRow("Reports ready", repsReady, repsReady.size, median(turnaround), { it.readyAt }),
            rRow("Opened by the patient in the app", opened, withApp.size, median(opened.map { daysBetween(it.readyAt, it.openedAt) }), { it.openedAt }, 1),
            rRow("Hard copy collected", collected, repsReady.size, median(collected.map { daysBetween(it.readyAt, it.collectedAt) }), { it.collectedAt }, 1),
            rRow("Hard copy not collected yet", repsReady.filter { it.collectedAt == 0L }, repsReady.size, null, { it.readyAt }, 1),
            rRow("Archived out of the app", repsReady.filter { it.archivedAt > 0 }, repsReady.size, null, { it.archivedAt }, 1),
            StatRow("Scans done, report not out yet", listOf("${awaiting.size}", "", ""), 0, awaiting.map { aItem(it) }),
        ), "Median days: scan to report for Reports ready; report to opening or collection below it. Opened is out of patients who have the app.")

        // 9. Did not attend and cancelled.
        fun dnaRow(label: String, list: List<Appointment>): StatRow {
            val b = list.filter { it.status != AppointmentStatus.REQUESTED }
            val ns = b.filter { it.status == AppointmentStatus.NO_SHOW }
            val cx = b.filter { it.status == AppointmentStatus.CANCELLED }
            return StatRow(label, listOf("${b.size}", "${ns.size}", pct(ns.size, b.size), "${cx.size}", pct(cx.size, b.size)), 0,
                (ns + cx).map { aItem(it, "${it.type.label} · ${if (it.status == AppointmentStatus.NO_SHOW) "did not attend" else "cancelled"}") })
        }
        tables += StatTable("dna", "Did not attend and cancelled", listOf("Booked", "Did not attend", "%", "Cancelled", "%"),
            CATS.map { c -> dnaRow(c.label, inPeriod.filter { it.type.category == c }) } + dnaRow("All", inPeriod), "Cancelled includes requests the department declined.")

        // 10. Change requests.
        val crIn = input.changeRequests.filter { inR(it.createdAt) }
        fun crRow(label: String, list: List<ChangeRequest>) = StatRow(label,
            listOf(list.size, list.count { it.status == RequestStatus.APPROVED }, list.count { it.status == RequestStatus.DECLINED }, list.count { it.status == RequestStatus.PENDING }).map { "$it" }, 0,
            list.map { r -> DrillItem(r.patientName, personOf(apptById[r.appointmentId]?.personId.orEmpty(), r.patientId)?.hospitalId.orEmpty(), "${r.kind.label} · ${r.appointmentLabel}", r.createdAt) })
        tables += StatTable("changes", "Patients asking for changes", listOf("Asked", "Approved", "Declined", "Pending"),
            RequestKind.entries.map { k -> crRow(k.label, crIn.filter { it.kind == k }) } + crRow("All", crIn))

        // 11. Freed slots.
        val slotsIn = input.openSlots.filter { inR(it.createdAt) }
        fun sRow(label: String, list: List<OpenSlot>, level: Int = 1) = StatRow(label, listOf("${list.size}", pct(list.size, slotsIn.size)), level,
            list.map { DrillItem(it.claimedByName.ifBlank { "–" }, "", it.type.label, it.dateTime) })
        val told = slotsIn.sumOf { it.notifiedCount }
        tables += StatTable("slots", "Freed slots", listOf("Slots", "Share"), listOf(
            sRow("Freed by a cancellation", slotsIn, 0),
            sRow("Notified to waiting patients", slotsIn.filter { it.notifiedAt > 0 }),
            sRow("Asked for by a patient", slotsIn.filter { it.claimedBy.isNotBlank() || it.status == SlotStatus.CLAIMED || it.status == SlotStatus.FILLED }),
            sRow("Filled", slotsIn.filter { it.status == SlotStatus.FILLED }),
            sRow("Withdrawn", slotsIn.filter { it.status == SlotStatus.WITHDRAWN }),
            sRow("Never notified", slotsIn.filter { it.status == SlotStatus.NEW }),
        ), "$told patient${if (told == 1) " was" else "s were"} told about a freed slot.")

        // 12. Follow-ups.
        val fqIn = input.followUpRequests.filter { inR(it.createdAt) }
        fun fq(label: String, list: List<FollowUpRequest>, level: Int = 0) = StatRow(label, listOf("${list.size}"), level, list.map { item(it.personId, it.patientId, it.patientName, it.type.label, it.createdAt) })
        fun fu(label: String, list: List<FollowUp>, whenOf: (FollowUp) -> Long, level: Int = 0) = StatRow(label, listOf("${list.size}"), level, list.map { item(it.personId, it.patientId, it.patientName, it.type.label, whenOf(it)) })
        val due = input.followUps.filter { inR(it.nextDate) }
        val todayStart = Dates.startOfDay(now)
        tables += StatTable("followups", "Follow-ups", listOf("Count"), listOf(
            fq("Questions sent to patients", fqIn),
            fq("Answered", fqIn.filter { it.status == FollowUpRequestStatus.ANSWERED || it.lastReplyAt > 0 }, 1),
            fq("Still waiting for a reply", fqIn.filter { it.status == FollowUpRequestStatus.OPEN && it.lastReplyAt == 0L }, 1),
            fu("Follow-ups due in the period", due, { it.nextDate }),
            fu("Still open and overdue", due.filter { it.status == FollowUpStatus.OPEN && it.nextDate < todayStart }, { it.nextDate }, 1),
            fu("Follow-up records updated", input.followUps.filter { inR(it.updatedAt) }, { it.updatedAt }),
            fu("Closed", input.followUps.filter { it.status == FollowUpStatus.CLOSED && inR(it.updatedAt) }, { it.updatedAt }, 1),
            fu("Started by the reporting apps", input.followUps.filter { it.source == "REPORTER" && inR(it.updatedAt) }, { it.updatedAt }, 1),
        ))

        // 13. Teleconsults (own) and OPD.
        val tcIn = input.myConsults.filter { inR(it.createdAt) }
        fun tc(label: String, list: List<Consult>, level: Int = 0) = StatRow(label, listOf("${list.size}"), level, list.map { item(it.personId, it.patientId, it.patientName, "Teleconsult", it.createdAt) })
        val opd = inPeriod.filter { it.type == ServiceType.OPD_CONSULT }
        val opdAsked = newRequests.filter { it.type == ServiceType.OPD_CONSULT }
        tables += StatTable("consults", "Teleconsults and OPD", listOf("Count"), listOf(
            tc("Teleconsults asked of you", tcIn),
            tc("Closed", tcIn.filter { it.status == ConsultStatus.CLOSED }, 1),
            tc("Still open", tcIn.filter { it.status == ConsultStatus.OPEN }, 1),
            tc("Moved to another doctor", tcIn.filter { it.movedToDoctorName.isNotBlank() }, 1),
            aRow("OPD visits done", opd.filter(::isDone), listOf(opd.count(::isDone))),
            aRow("OPD visits asked for in the period", opdAsked, listOf(opdAsked.size)),
        ), "Teleconsults are private to each doctor, so only your own are counted.")

        // 14. Therapy cycles.
        val cyc = input.therapyPlans.flatMap { p -> p.cycles.filter { inR(it.date) }.map { p to it } }
        fun tRow(label: String, list: List<Pair<TherapyPlan, TherapyCycle>>) = StatRow(label,
            listOf(CycleStatus.DONE, CycleStatus.PLANNED, CycleStatus.POSTPONED, CycleStatus.CANCELLED).map { s -> "${list.count { it.second.status == s }}" }, 0,
            list.map { (p, c) -> item(p.personId, p.patientId, p.patientName, "${p.type.label} · cycle ${c.number} · ${c.status.label.lowercase()}", c.date) })
        tables += StatTable("therapy", "Therapy cycles", listOf("Done", "Planned", "Postponed", "Cancelled"),
            listOf(ServiceType.LU177_PSMA, ServiceType.LU177_DOTATATE, ServiceType.I131_THERAPY).map { t -> tRow(t.label, cyc.filter { it.first.type == t }) } + tRow("All", cyc),
            "Counted on the cycle date in Therapy planning.")

        // 15. Busiest weekdays and days.
        val perDay = done.groupBy { Dates.toLocalDate(it.dateTime) }
        val wdRows = DayOfWeek.entries.mapNotNull { w ->
            val ds = perDay.filterKeys { it.dayOfWeek == w }
            val list = ds.values.flatten()
            if (w == DayOfWeek.SUNDAY && list.isEmpty()) null
            else aRow(w.name.take(1) + w.name.substring(1, 3).lowercase(), list, listOf(ds.size, list.size, if (ds.isEmpty()) "–" else days((list.size * 10.0 / ds.size).roundToInt() / 10.0)))
        }
        tables += StatTable("weekdays", "Busiest weekdays", listOf("Days worked", "Visits done", "Per day"), wdRows)
        val top = perDay.entries.sortedWith(compareByDescending<Map.Entry<LocalDate, List<Appointment>>> { it.value.size }.thenBy { it.key }).take(5)
        tables += StatTable("topdays", "Busiest days", listOf("Visits done", "PET", "Gamma"), top.map { (d, l) ->
            aRow(Dates.date(Dates.millis(d)), l, listOf(l.size, l.count { it.type.category == ServiceCategory.PET }, l.count { it.type.category == ServiceCategory.GAMMA }))
        })

        // Chart: per day, or per month for long periods.
        val span = ChronoUnit.DAYS.between(range.from, range.to) + 1
        val byMonth = span > 62
        fun bar(label: String, start: LocalDate, l: List<Appointment>) = Bar(label, start, l.count { it.type.category == ServiceCategory.PET }, l.count { it.type.category == ServiceCategory.GAMMA }, l.count { !isScan(it.type) })
        val bars = mutableListOf<Bar>()
        if (!byMonth) {
            var d = range.from
            while (!d.isAfter(range.to)) {
                val l = perDay[d].orEmpty()
                if (d.dayOfWeek != DayOfWeek.SUNDAY || l.isNotEmpty()) bars += bar(d.format(DateTimeFormatter.ofPattern("d MMM", Locale.ENGLISH)), d, l)
                d = d.plusDays(1)
            }
        } else {
            var m = range.from.withDayOfMonth(1)
            while (!m.isAfter(range.to)) {
                val l = done.filter { Dates.toLocalDate(it.dateTime).let { x -> x.year == m.year && x.month == m.month } }
                bars += bar(m.format(DateTimeFormatter.ofPattern("MMM yy", Locale.ENGLISH)), m, l)
                m = m.plusMonths(1)
            }
        }
        return Result(range, tiles, tables, bars, byMonth)
    }

    private fun cell(s: String) = if (s.any { it == ',' || it == '"' || it == '\n' || it == '\r' }) "\"" + s.replace("\"", "\"\"") + "\"" else s
    private fun csv(rows: List<List<String>>) = "﻿" + rows.joinToString("\r\n") { r -> r.joinToString(",") { cell(it) } } + "\r\n"

    /** All the numbers as one CSV (opens in Excel). No patient names. */
    fun csv(s: Result, made: Long = System.currentTimeMillis()): String {
        val rows = mutableListOf(listOf("NMConnect statistics"), listOf("Period", s.range.label), listOf("Made", Dates.dateTime(made)), emptyList(), listOf("Summary"))
        s.tiles.forEach { rows += listOf(it.label, it.value, it.sub) }
        s.tables.forEach { t ->
            rows += emptyList<String>(); rows += listOf(t.title); rows += listOf("") + t.columns
            t.rows.forEach { r -> rows += listOf((if (r.level > 0) "   " else "") + r.label) + r.values }
            if (t.note.isNotBlank()) rows += listOf(t.note)
        }
        rows += emptyList<String>(); rows += listOf(if (s.byMonth) "Month" else "Day", "PET", "Gamma", "Other")
        s.bars.forEach { rows += listOf(it.label, "${it.pet}", "${it.gamma}", "${it.other}") }
        return csv(rows)
    }

    /** The patients behind one row, for a doctor or Admin who opened it (taking it out of the app goes in the audit log). */
    fun drillCsv(title: String, items: List<DrillItem>): String =
        csv(listOf(listOf(title), listOf("Patient", "Hospital ID", "What", "Date")) + items.map { listOf(it.name, it.hid, it.what, if (it.whenMs > 0) Dates.date(it.whenMs) else "") })

    fun fileName(r: Range) = "NMConnect-statistics_${r.from}_to_${r.to}.csv"

    /** A plain printable page of the numbers (no names), for Android's print / Save as PDF. */
    fun html(s: Result, by: String, made: Long = System.currentTimeMillis()): String {
        fun esc(x: String) = x.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
        val sb = StringBuilder()
        sb.append("<html><head><meta charset='utf-8'><style>body{font-family:sans-serif;font-size:10pt}h1{font-size:14pt;margin:0;text-align:center}" +
            "h2{font-size:11pt;margin:2pt 0;text-align:center;font-weight:600}p.m{text-align:center;color:#444;font-size:8.5pt;margin:0 0 8pt}" +
            "h3{font-size:10.5pt;margin:10pt 0 3pt;border-bottom:1.2pt solid #000}table{width:100%;border-collapse:collapse}" +
            "td,th{border:0.6pt solid #999;padding:2pt 4pt;text-align:right}td:first-child,th:first-child{text-align:left}th{background:#eee;font-size:8.5pt}" +
            "section{page-break-inside:avoid}.n{font-size:8.5pt;color:#333}</style></head><body>")
        sb.append("<h1>Department of Nuclear Medicine</h1><h2>Statistics · ${esc(s.range.label)}</h2><p class='m'>Printed ${esc(Dates.dateTime(made))} by ${esc(by)}</p>")
        sb.append("<section><h3>Summary</h3><table>")
        s.tiles.forEach { sb.append("<tr><td>${esc(it.label)}</td><td>${esc(it.value)}</td><td style='text-align:left'>${esc(it.sub)}</td></tr>") }
        sb.append("</table></section>")
        s.tables.forEach { t ->
            sb.append("<section><h3>${esc(t.title)}</h3><table><tr><th></th>")
            t.columns.forEach { sb.append("<th>${esc(it)}</th>") }
            sb.append("</tr>")
            t.rows.forEach { r ->
                sb.append("<tr><td${if (r.level > 0) " style='padding-left:12pt'" else ""}>${esc(r.label)}</td>")
                r.values.forEach { sb.append("<td>${esc(it)}</td>") }
                sb.append("</tr>")
            }
            sb.append("</table>")
            if (t.note.isNotBlank()) sb.append("<div class='n'>${esc(t.note)}</div>")
            sb.append("</section>")
        }
        return sb.append("</body></html>").toString()
    }
}
