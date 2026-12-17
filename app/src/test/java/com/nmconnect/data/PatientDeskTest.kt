package com.nmconnect.data

import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** Same cases as web/src/desk.test.ts. */
class PatientDeskTest {
    private val staff = UserProfile(uid = "s1", name = "Dr. K. Rao", role = Role.STAFF)
    private val patient = UserProfile(uid = "p9", name = "Meena Pillai", phone = "9876500000")

    @Test fun waitingQuestionsComeFirstLongestWaitingOnTop() {
        val list = listOf(
            Enquiry("closed", status = EnquiryStatus.CLOSED, lastMessageAt = 9),
            Enquiry("newer", status = EnquiryStatus.OPEN, lastMessageAt = 5),
            Enquiry("answered", status = EnquiryStatus.ANSWERED, lastMessageAt = 8),
            Enquiry("older", status = EnquiryStatus.OPEN, lastMessageAt = 2),
        )
        assertEquals(listOf("older", "newer", "answered", "closed"), Desk.sortForStaff(list).map { it.id })
        assertEquals(2, Desk.waiting(list))
    }

    @Test fun endedNoticesAreNotShown() {
        val all = listOf(PatientNotice("a", "A", createdAt = 1), PatientNotice("b", "B", createdAt = 3, endedAt = 4), PatientNotice("c", "C", createdAt = 2))
        assertEquals(listOf("c", "a"), Desk.live(all).map { it.id })
    }

    @Test fun askReplyAndClose() = runBlocking {
        val store = DemoDeskStore()
        val id = store.ask(patient, null, "Scan availability", "  Is FDG working next week?  ").getOrThrow()
        val q = store.myEnquiries("p9").first().first { it.id == id }
        assertEquals(EnquiryStatus.OPEN, q.status)
        assertEquals("Is FDG working next week?", q.text)
        store.staffReply(staff, q, "Not yet, we will send a notice.").getOrThrow()
        val answered = store.allEnquiries().first().first { it.id == id }
        assertEquals(EnquiryStatus.ANSWERED, answered.status)
        assertEquals("Dr. K. Rao", answered.lastByName)
        assertEquals(2, store.messages(id).first().size)
        store.close("Meena Pillai", answered).getOrThrow()
        assertEquals(EnquiryStatus.CLOSED, store.allEnquiries().first().first { it.id == id }.status)
    }

    @Test fun emptyQuestionOrTitleIsRefused() = runBlocking {
        val store = DemoDeskStore()
        assertTrue(store.ask(patient, null, "", "   ").isFailure)
        assertTrue(store.postNotice(staff, "  ", "text").isFailure)
    }

    @Test fun endingANoticeHidesIt() = runBlocking {
        val store = DemoDeskStore()
        store.postNotice(staff, "FDG PET-CT scans paused", "Isotope not available.").getOrThrow()
        val n = Desk.live(store.notices().first()).first { it.title == "FDG PET-CT scans paused" }
        store.endNotice(staff, n, "Scans have restarted.").getOrThrow()
        assertTrue(Desk.live(store.notices().first()).none { it.id == n.id })
    }
}
