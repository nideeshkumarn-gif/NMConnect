package com.nmconnect.data

import org.junit.Assert.assertEquals
import org.junit.Test
import java.time.LocalDate

class HolidayMessageTest {
    private val xmas = Holiday("h1", Dates.millis(LocalDate.of(2026, 12, 25)), "Christmas")
    private fun note(id: String, body: String, userId: String = "") = AppNotification(id, userId, "A small heads-up", body)

    @Test fun removedHolidayMessagesAreHidden() {
        val list = listOf(
            note("kept", "We're closed on Fri, 25 Dec 2026 (Christmas)."),
            note("removed", "We're closed on Mon, 21 Dec 2026 (Adm day)."),
            note("mine", "We're closed on Mon, 21 Dec 2026 (Adm day).", userId = "p1"),
        )
        assertEquals(listOf("kept", "mine"), list.withoutRemovedHolidays(listOf(xmas)).map { it.id })
    }

    @Test fun septemberSpelledEitherWayMatches() {
        val h = Holiday("h2", Dates.millis(LocalDate.of(2026, 9, 4)), "Adm day")
        for (month in listOf("Sep", "Sept"))
            assertEquals(1, listOf(note("n", "We're closed on Fri, 4 $month 2026 (Adm day).")).withoutRemovedHolidays(listOf(h)).size)
    }
}
