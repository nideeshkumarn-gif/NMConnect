package com.nmconnect.data

import com.nmconnect.BuildConfig
import com.nmconnect.ui.common.AppUpdate
import org.junit.Assert.assertTrue
import org.junit.Test

/** The More / Manage page shows the installed version, so people can say which one they have. */
class AppVersionTest {
    @Test
    fun labelNamesTheInstalledVersion() {
        val label = AppUpdate.versionLabel()
        assertTrue(label, label.startsWith("NMConnect"))
        assertTrue(label, label.endsWith("version " + BuildConfig.VERSION_NAME))
    }
}
