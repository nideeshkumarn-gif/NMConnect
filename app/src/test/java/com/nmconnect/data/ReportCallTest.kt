package com.nmconnect.data

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class ReportCallTest {
    private fun account(app: String, phone: String = "9845012345") = UserProfile("u1", "A", "", phone, Role.PATIENT, "", appUsed = app)

    @Test fun iPhoneAndWebAppUsersGetACall() {
        assertEquals("9845012345", ReportCall.mobileFor(Report(patientId = "u1"), emptyList(), listOf(account("IPHONE"))))
        assertEquals("9845012345", ReportCall.mobileFor(Report(patientId = "u1"), emptyList(), listOf(account("WEB"))))
    }

    @Test fun notAndroidUnknownOrWithoutTheApp() {
        assertNull(ReportCall.mobileFor(Report(patientId = "u1"), emptyList(), listOf(account("ANDROID"))))
        assertNull(ReportCall.mobileFor(Report(patientId = "u1"), emptyList(), listOf(account(""))))
        assertNull(ReportCall.mobileFor(Report(patientId = ""), emptyList(), listOf(account("IPHONE"))))
    }

    @Test fun profileMobileFirstAndMustBeUsable() {
        val p = Person(id = "p1", mobile = "+91 90000 01101")
        assertEquals("9000001101", ReportCall.mobileFor(Report(patientId = "u1", personId = "p1"), listOf(p), listOf(account("IPHONE"))))
        assertNull(ReportCall.mobileFor(Report(patientId = "u1"), emptyList(), listOf(account("IPHONE", "12345"))))
    }
}
