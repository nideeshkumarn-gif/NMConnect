package com.nmconnect

import android.app.Application
import com.nmconnect.data.DemoRepository
import com.nmconnect.data.FirebaseRepository
import com.nmconnect.data.Repository

class NMConnectApp : Application() {
    override fun onCreate() {
        super.onCreate()
        com.nmconnect.ui.common.ThemeSettings.init(this)
        // Language choice is for the patient app only; the staff app stays in English.
        if (BuildConfig.AUDIENCE != "STAFF") com.nmconnect.ui.common.LangSettings.init(this)
        com.nmconnect.ui.common.PrivacySettings.init(this)
        com.nmconnect.ui.common.SecuritySettings.init(this)
        com.nmconnect.ui.common.FingerprintSignIn.init(this)
        if (BuildConfig.USE_FIREBASE) setUpDatabasePrivacy()
        repository = if (BuildConfig.USE_FIREBASE) FirebaseRepository() else DemoRepository()
        // Reminders run on the phone itself (no server functions on the free plan).
        // Also runs in the staff app, so a doctor hears about new teleconsultation messages.
        com.nmconnect.reminders.Reminders.schedule(this)
    }

    /**
     * Staff app: patient lists are kept in memory only, never on the phone's storage.
     * Both apps: after a sign-out, the offline copy of the data is wiped at the next start
     * (Firestore can only clear it before it is first used).
     */
    private fun setUpDatabasePrivacy() {
        val db = com.google.firebase.firestore.FirebaseFirestore.getInstance()
        val staff = com.nmconnect.ui.common.SecuritySettings.isStaffApp
        if (staff) {
            db.firestoreSettings = com.google.firebase.firestore.FirebaseFirestoreSettings.Builder()
                .setLocalCacheSettings(com.google.firebase.firestore.MemoryCacheSettings.newBuilder().build())
                .build()
        }
        // Staff: always remove anything an older version stored on the phone.
        if (com.nmconnect.ui.common.SecuritySettings.takeClearDataFlag(this) || staff) {
            runCatching { db.clearPersistence() }
        }
    }

    companion object {
        lateinit var repository: Repository
            internal set // set by the app at start; screenshot tests set the demo data
    }
}
