package com.nmconnect.data

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class TestItemsTest {
    @Test fun broadcastListKeepsOnlyMessagesToEveryoneThatAreNotANoticesOwn() {
        assertNull(TestItems.item(TestKind.BROADCAST, "n1", mapOf("userId" to "p1", "title" to "Your report")))
        assertNull(TestItems.item(TestKind.BROADCAST, "n2", mapOf("userId" to "", "title" to "FDG paused", "link" to "notice/x")))
        assertEquals("Closed on Christmas", TestItems.item(TestKind.BROADCAST, "n3", mapOf("userId" to "", "body" to "Closed on Christmas"))?.title)
    }

    @Test fun listsNewestFirstAndShortensLongText() {
        val a = TestItems.item(TestKind.ENQUIRY, "a", mapOf("text" to "Is FDG working?", "patientName" to "Test Patient", "createdAt" to 1L))!!
        val b = TestItems.item(TestKind.POST, "b", mapOf("text" to "x".repeat(100), "kind" to "QUESTION", "authorName" to "Dr A", "createdAt" to 2L))!!
        assertEquals(listOf("b", "a"), TestItems.newestFirst(listOf(a, b)).map { it.id })
        assertEquals(78, b.title.length)
        assertEquals("Question by Dr A", b.who)
    }

    @Test fun auditDetailSaysWhatWentWithIt() {
        val item = TestItem(TestKind.FOLLOW_UP, "f", "Send your PSA", "Test Patient")
        assertEquals(
            "Follow-up question \"Send your PSA\" (Test Patient) deleted as a test item, with 1 reply, 2 notifications",
            TestItems.auditDetail(item, messages = 1, notifications = 2),
        )
        assertEquals("Deleted a test item", AuditLog.label("DELETE_ITEM"))
    }

    @Test fun notificationLinks() {
        assertEquals("notice/n", TestItems.notificationLink(TestKind.NOTICE, "n"))
        assertEquals("", TestItems.notificationLink(TestKind.CONSULT, "c"))
    }
}
