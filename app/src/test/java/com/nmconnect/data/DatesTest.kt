package com.nmconnect.data

import org.junit.Assert.assertEquals
import org.junit.Test
import java.time.LocalDate

/** Numeric dates are always day first (dd/mm/yyyy), same as web/src/dates.test.ts. */
class DatesTest {
    @Test fun numericDatesAreDayFirst() {
        assertEquals("31/01/2027", Dates.dmy(LocalDate.of(2027, 1, 31)))
        assertEquals("05/12/2026", Dates.dmy(LocalDate.of(2026, 12, 5)))
    }

    @Test fun pickedDayEndsDayFirst() {
        assertEquals(true, Dates.pickedDay(LocalDate.of(2027, 1, 31)).endsWith(", 31/01/2027"))
    }

    @Test fun datePickerTypesDayFirst() {
        // The picker's typed date follows this locale's short date: day, month, year.
        val pattern = java.text.DateFormat.getDateInstance(java.text.DateFormat.SHORT, Dates.dayFirstLocale) as java.text.SimpleDateFormat
        assertEquals(true, pattern.toPattern().startsWith("dd/MM/"))
    }
}
