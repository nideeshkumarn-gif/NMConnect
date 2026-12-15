package com.nmconnect.data

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Test

class StaffDeleteTest {
    private val wrong = StaffMember("s8", "Anil Joseph", "TECHNOLOGIST", "anil.joseph@gmial.com", neverSignedIn = true)

    @Test fun neverSignedInEntryCanBeDeleted() {
        assertEquals("", wrong.deleteBlock("s1"))
        assertEquals("", wrong.copy(role = "FORMER_STAFF").deleteBlock("s1"))
    }

    @Test fun selfAdminsAndUsedLoginsAreKept() {
        assertNotEquals("", wrong.deleteBlock("s8"))
        assertNotEquals("", wrong.copy(admin = true).deleteBlock("s1"))
        assertNotEquals("", wrong.copy(neverSignedIn = false).deleteBlock("s1"))
        assertNotEquals("", wrong.copy(role = "PATIENT").deleteBlock("s1"))
    }
}
