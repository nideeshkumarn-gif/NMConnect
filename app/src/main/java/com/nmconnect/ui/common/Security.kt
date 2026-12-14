package com.nmconnect.ui.common

import android.app.KeyguardManager
import android.content.Context
import com.nmconnect.BuildConfig
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import java.io.File

/**
 * Privacy settings kept on the phone.
 * - App lock: the phone's own screen lock (PIN, pattern or fingerprint) is asked when the app opens and after a
 *   minute away. Optional in the patient app; always on in the staff app when the phone has a screen lock.
 * - Staff app: signs out after [STAFF_IDLE_MS] without use; screenshots and the recent-apps preview are blocked.
 * - After sign-out, the offline copy of the data and any shared files are removed.
 */
object SecuritySettings {
    private const val PREFS = "security"
    const val AWAY_MS = 60_000L
    const val STAFF_IDLE_MS = 30 * 60_000L

    val isStaffApp: Boolean get() = BuildConfig.AUDIENCE == "STAFF"

    private val _appLock = MutableStateFlow(false)
    /** The patient's choice. The staff app ignores it and always locks (see [lockEnabled]). */
    val appLock: StateFlow<Boolean> = _appLock.asStateFlow()
    private var appContext: Context? = null

    fun init(context: Context) {
        appContext = context.applicationContext
        _appLock.value = prefs()?.getBoolean("appLock", false) ?: false
    }

    private fun prefs() = appContext?.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    fun setAppLock(on: Boolean) {
        _appLock.value = on
        prefs()?.edit()?.putBoolean("appLock", on)?.apply()
    }

    /** True if the phone has a PIN, pattern, password or fingerprint lock set up. */
    fun phoneHasLock(context: Context): Boolean =
        (context.getSystemService(Context.KEYGUARD_SERVICE) as? KeyguardManager)?.isDeviceSecure == true

    fun lockEnabled(context: Context): Boolean = phoneHasLock(context) && (isStaffApp || _appLock.value)

    /** Screenshots and the recent-apps preview are hidden in the staff app, and in the patient app when locked. */
    fun hideScreen(): Boolean = isStaffApp || _appLock.value

    // ---- Last use (staff idle sign-out). Saved, so it also works after the phone closed the app. ----
    fun lastActive(): Long = prefs()?.getLong("lastActive", 0L) ?: 0L
    fun touch() { prefs()?.edit()?.putLong("lastActive", System.currentTimeMillis())?.apply() }

    // ---- Clearing data after sign-out ----
    fun clearDataOnNextStart() { prefs()?.edit()?.putBoolean("clearData", true)?.apply() }
    fun takeClearDataFlag(context: Context): Boolean {
        val p = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val v = p.getBoolean("clearData", false)
        if (v) p.edit().putBoolean("clearData", false).apply()
        return v
    }

    /** Removes files the app saved to open or share (reports, worklists, photos, voice notes). */
    fun deleteCachedFiles() {
        val dir = appContext?.cacheDir ?: return
        File(dir, "shared").deleteRecursively()
        dir.listFiles()?.filter { it.name.startsWith("voice_") || it.name == "play.m4a" }?.forEach { it.delete() }
    }
}

/** Password rule for new accounts, the same as the web apps (web/src/password.ts). Returns a hint, or null if fine. */
object Passwords {
    private val COMMON = setOf(
        "password", "password1", "password123", "12345678", "123456789", "1234567890", "qwerty123", "abc12345", "abcd1234",
        "iloveyou1", "welcome1", "welcome123", "admin123", "india123", "india@123", "passw0rd", "11111111", "00000000",
    )

    private val WORDS = listOf("river", "mango", "lotus", "cedar", "amber", "pearl", "tiger", "maple", "coral", "mint", "olive", "plum", "sage", "jade", "ruby", "lime")

    /** A starting password an Admin gives a new colleague, e.g. "Lotus-7342-mint" (same as web/src/password.ts). */
    fun starting(): String {
        val r = java.security.SecureRandom()
        val w1 = WORDS[r.nextInt(WORDS.size)]
        val w2 = WORDS[r.nextInt(WORDS.size)]
        return "${w1.replaceFirstChar { it.uppercase() }}-${1000 + r.nextInt(9000)}-$w2"
    }

    fun hint(password: String, email: String = ""): String? {
        if (password.length < 8) return "Please use at least 8 characters."
        if (password.none { it.isLetter() } || password.none { it.isDigit() }) return "Please mix letters and at least one number."
        val p = password.lowercase()
        if (p in COMMON) return "That password is very common. Please choose another."
        val name = email.trim().lowercase().substringBefore("@")
        if (name.length >= 4 && name in p) return "Please don't use your email name in the password."
        return null
    }
}
