package com.nmconnect.data

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** Same wording as web/src/personDelete.ts. */
class PersonDeleteTest {
    @Test fun typedNameMatchesLoosely() {
        assertTrue(PersonDelete.nameMatches("  test   one ", "Test One"))
        assertFalse(PersonDelete.nameMatches("Test", "Test One"))
        assertFalse(PersonDelete.nameMatches("", ""))
    }

    @Test fun describesWhatGoes() {
        val plan = DeletePlan(
            name = "Test One", profileIds = listOf("p1", "r1"), accountUid = "u1", accountEmail = "t@x.in",
            records = listOf("appointments" to "a1", "reports" to "r1", "followUpRequests" to "q1"),
            replies = listOf("q1" to "x"), files = listOf("fs://f1"), notifications = listOf("n1", "n2"),
        )
        assertEquals(
            listOf(
                "2 patient records", "1 scan or visit", "1 report", "1 follow-up question with 1 reply",
                "1 stored file (PDFs and photos)", "2 app messages", "their app account record (t@x.in)",
            ),
            PersonDelete.describe(plan),
        )
    }
}
