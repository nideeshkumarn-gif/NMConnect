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
    }

    companion object {
        lateinit var repository: Repository
            private set
    }
}
