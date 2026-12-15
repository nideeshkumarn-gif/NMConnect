package com.nmconnect.data

/**
 * "Call when the report is ready": patients on the iPhone (web) app may not notice the in-app alert, so staff
 * phone them instead. Same rule as the web dashboard (web/src/reportCall.ts).
 */
object ReportCall {
    /**
     * The 10-digit mobile to call about [report], or null for anyone else: Android app users, patients without
     * the app, an app not known yet, or no usable mobile. The patient profile's mobile first, else the account's.
     */
    fun mobileFor(report: Report, people: List<Person>, accounts: List<UserProfile>): String? {
        if (report.patientId.isBlank()) return null
        val account = accounts.firstOrNull { it.uid == report.patientId } ?: return null
        if (account.appUsed != "IPHONE" && account.appUsed != "WEB") return null
        val own = people.firstOrNull { it.id.isNotEmpty() && it.id == report.personId }?.mobile.orEmpty()
        val mobile = if (Mobile.isValid(own)) own else account.phone
        return if (Mobile.isValid(mobile)) Mobile.ten(mobile) else null
    }
}
