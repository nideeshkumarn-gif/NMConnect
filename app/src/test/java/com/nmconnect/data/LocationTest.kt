package com.nmconnect.data

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** Same cases as web/src/model.location.test.ts. */
class LocationTest {
    @Test fun travelTimeGoesInBrackets() {
        assertEquals("Barrackpore (2 hours)", Person(residence = " Barrackpore ", travelTime = "2 hours").locationText)
    }

    @Test fun showsWhicheverPartIsFilled() {
        assertEquals("Barrackpore", Person(residence = "Barrackpore").locationText)
        assertEquals("(30 min)", Person(travelTime = "30 min").locationText)
        assertEquals("", Person().locationText)
    }

    @Test fun everyGammaScanHasAShortName() {
        ServiceType.entries.filter { it.category == ServiceCategory.GAMMA }.forEach {
            assertTrue(it.name, it.shortLabel.isNotBlank() && it.shortName.length <= it.label.length)
        }
        assertEquals("MPI pharma", ServiceType.MPI_PHARMA.shortName)
        assertEquals("FDG PET-CT", ServiceType.PET_CT_FDG.shortName)
    }
}
