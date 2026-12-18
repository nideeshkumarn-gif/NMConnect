package com.nmconnect.data

import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/** The fingerprint check closes the app when the manifest doesn't ask for USE_BIOMETRIC (0.2.47's Appearance crash). */
class ManifestTest {
    @Test
    fun asksForFingerprintPermission() {
        val manifest = listOf("src/main/AndroidManifest.xml", "app/src/main/AndroidManifest.xml").map(::File).first { it.exists() }.readText()
        assertTrue(manifest.contains("android.permission.USE_BIOMETRIC"))
    }
}
