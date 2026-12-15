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

    @Test fun openAgainOnlyForAComingWeekday() {
        val today = LocalDate.of(2026, 12, 15)
        fun day(d: Int) = Holiday("x", Dates.millis(LocalDate.of(2026, 12, d)), "Adm day")
        assertEquals(true, HolidayNews.shouldSayOpen(day(21), emptyList(), today))
        assertEquals(false, HolidayNews.shouldSayOpen(day(21), listOf(day(21)), today))
        assertEquals(false, HolidayNews.shouldSayOpen(day(14), emptyList(), today))
        assertEquals(false, HolidayNews.shouldSayOpen(day(20), emptyList(), today))
    }

    @Test fun openAgainIsHiddenOnceClosedAgain() {
        val h = Holiday("x", Dates.millis(LocalDate.of(2026, 12, 21)), "Adm day")
        val (title, body) = HolidayNews.open(h)
        val list = listOf(AppNotification("o", "", title, body))
        assertEquals(1, list.withoutRemovedHolidays(emptyList()).size)
        assertEquals(0, list.withoutRemovedHolidays(listOf(h)).size)
    }
}
