package com.nmconnect

import android.app.Application
import com.nmconnect.data.DemoRepository
import com.nmconnect.data.FirebaseRepository
import com.nmconnect.data.Repository

class NMConnectApp : Application() {
    override fun onCreate() {
        super.onCreate()
        com.nmconnect.ui.common.ThemeSettings.init(this)
        repository = if (BuildConfig.USE_FIREBASE) FirebaseRepository() else DemoRepository()
        // Reminders run on the phone itself (no server functions on the free plan).
        // Also runs in the staff app, so a doctor hears about new teleconsultation messages.
        com.nmconnect.reminders.Reminders.schedule(this)
    }

    companion object {
        lateinit var repository: Repository
            private set
    }
}
