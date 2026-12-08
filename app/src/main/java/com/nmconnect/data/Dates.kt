package com.nmconnect.data

import java.time.Instant
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.LocalTime
import java.time.ZoneId
import java.time.format.DateTimeFormatter

object Dates {
    private val zone: ZoneId get() = ZoneId.systemDefault()
    private val dateFmt = DateTimeFormatter.ofPattern("EEE, d MMM yyyy")
    private val timeFmt = DateTimeFormatter.ofPattern("h:mm a")

    fun toLocalDate(millis: Long): LocalDate = Instant.ofEpochMilli(millis).atZone(zone).toLocalDate()
    fun toLocalDateTime(millis: Long): LocalDateTime = Instant.ofEpochMilli(millis).atZone(zone).toLocalDateTime()
    fun millis(date: LocalDate, time: LocalTime = LocalTime.MIDNIGHT): Long =
        date.atTime(time).atZone(zone).toInstant().toEpochMilli()

    fun today(): LocalDate = LocalDate.now(zone)
    fun startOfDay(millis: Long): Long = millis(toLocalDate(millis))

    fun date(millis: Long): String = toLocalDate(millis).format(dateFmt)
    fun time(millis: Long): String = toLocalDateTime(millis).format(timeFmt)
    fun dateTime(millis: Long): String = "${date(millis)} · ${time(millis)}"

    /** Convert a UTC-midnight value from the Material date picker to a local date. */
    fun fromPickerUtc(utcMillis: Long): LocalDate = Instant.ofEpochMilli(utcMillis).atZone(ZoneId.of("UTC")).toLocalDate()

    val slots: List<LocalTime> = listOf(
        LocalTime.of(8, 30), LocalTime.of(9, 30), LocalTime.of(10, 30), LocalTime.of(11, 30),
        LocalTime.of(12, 30), LocalTime.of(14, 0), LocalTime.of(15, 0),
    )

    fun slotLabel(t: LocalTime): String = t.format(timeFmt)
}
