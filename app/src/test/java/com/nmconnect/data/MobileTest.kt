package com.nmconnect.data

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** Same cases as web/src/mobile.test.ts. */
class MobileTest {
    @Test fun anyWayOfWritingItBecomesTenDigits() {
        for (m in listOf("+91 98450 12345", "+919845012345", "919845012345", "09845012345", "098450-12345", "98450 12345", "9845012345", "+91-98450-12345", "0091 98450 12345"))
            assertEquals(m, "9845012345", Mobile.ten(m))
        assertEquals("", Mobile.ten(""))
        assertEquals("98450", Mobile.ten("98450"))
    }

    @Test fun typedBoxKeepsTenDigits() {
        assertEquals("9845012345", Mobile.typed("+91 98450 12345"))
        assertEquals("98450", Mobile.typed("098450"))
        assertEquals("9845012345", Mobile.typed("9845012345678"))
        assertEquals("9123456789", Mobile.typed("9123456789"))
        assertEquals("984501234", Mobile.typed("91984501234"))
        assertEquals("9845012", Mobile.typed("+91 98450 12"))
        assertEquals("", Mobile.typed("+91"))
    }

    @Test fun saysGentlyWhatIsWrong() {
        assertEquals("", Mobile.problem("9845012345"))
        assertEquals("", Mobile.problem("+91 98450 12345"))
        assertTrue(Mobile.problem("").contains("10-digit"))
        assertEquals("", Mobile.problem("", required = false))
        assertTrue(Mobile.problem("98450").contains("5 so far"))
        assertTrue(Mobile.problem("5845012345").contains("starts with 6, 7, 8 or 9"))
        assertTrue(Mobile.isValid("9845012345"))
        assertFalse(Mobile.isBad(""))
        assertTrue(Mobile.isBad("12"))
    }

    @Test fun oldPlus91RecordsMatchNewOnes() {
        assertTrue(Mobile.same("+91 90000 01101", "9000001101"))
        assertFalse(Mobile.same("", ""))
        assertFalse(Mobile.same("98450", "98450"))
    }

    @Test fun plus91OnlyInsideLinks() {
        assertEquals("tel:+919845012345", Mobile.telLink("98450 12345"))
        assertEquals("https://wa.me/919845012345", Mobile.whatsAppLink("+91 98450 12345"))
        assertEquals("7449660070", Mobile.show("+91 74496 60070"))
        assertEquals("033 2222 3333", Mobile.show("033 2222 3333"))
        assertEquals("tel:+917449660070", Mobile.callLink("7449660070"))
        assertEquals("tel:03322223333", Mobile.callLink("033 2222 3333"))
    }

    @Test fun reportReadyLinkTypesTheMessage() {
        val link = Mobile.reportReadyLink("+91 98450 12345", " Anita Sharma ", true, "Nuclear Medicine")
        org.junit.Assert.assertTrue(link.startsWith("https://wa.me/919845012345?text=Dear%20Anita%20Sharma%2C%20your%20report%20is%20ready."))
        org.junit.Assert.assertTrue("NMConnect" in link)
        org.junit.Assert.assertFalse("NMConnect" in Mobile.reportReadyLink("9845012345", "A", false, "NM"))
    }
}
