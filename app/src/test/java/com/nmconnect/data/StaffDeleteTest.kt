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

class CustomTitleTest {
    @Test fun listedKeysUseLabelsCustomTitlesStayAsTyped() {
        assertEquals("Technologist", StaffRoles.label("TECHNOLOGIST"))
        assertEquals("Medical physicist", StaffRoles.label("Medical physicist"))
        assertEquals("HOD", StaffRoles.label("HOD"))
        assertEquals("Dr. Rao · Head of Department", StaffRoles.withTitle("Dr. Rao", "Head of Department"))
    }

    @Test fun typedTitleIsTidied() {
        assertEquals("Medical physicist", StaffRoles.cleanCustom("  Medical   physicist "))
        assertEquals(40, StaffRoles.cleanCustom("x".repeat(60)).length)
    }
}
