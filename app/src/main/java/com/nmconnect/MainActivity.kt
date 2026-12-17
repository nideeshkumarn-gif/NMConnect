package com.nmconnect

import android.app.KeyguardManager
import android.os.Build
import android.os.Bundle
import android.os.SystemClock
import android.view.WindowManager
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.lifecycleScope
import androidx.lifecycle.repeatOnLifecycle
import com.nmconnect.ui.NMConnectRoot
import com.nmconnect.ui.common.NMTheme
import com.nmconnect.ui.common.SecuritySettings
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

class MainActivity : ComponentActivity() {
    private val locked = mutableStateOf(false)
    /** When the app last went out of view (elapsed time), or 0 when it has just started. */
    private var awayAt = 0L
    private var unlocking = false

    private val unlockLauncher = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
        unlocking = false
        if (result.resultCode == RESULT_OK) locked.value = false
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        applyScreenPrivacy()
        // A fresh start always asks, when the lock is on and someone is signed in.
        locked.value = savedInstanceState?.getBoolean("locked") ?: (SecuritySettings.lockEnabled(this) && signedIn())
        setContent {
            val rtl = com.nmconnect.ui.common.LangSettings.current.rtl
            val appLock by SecuritySettings.appLock.collectAsState()
            LaunchedEffect(appLock) { applyScreenPrivacy() }
            androidx.compose.runtime.CompositionLocalProvider(
                androidx.compose.ui.platform.LocalLayoutDirection provides
                    if (rtl) androidx.compose.ui.unit.LayoutDirection.Rtl else androidx.compose.ui.unit.LayoutDirection.Ltr,
            ) {
                NMTheme {
                    if (locked.value) LockScreen(onUnlock = ::askToUnlock) else NMConnectRoot()
                }
            }
        }
        // Staff app: sign out after a while without use, even while the app stays open on the screen.
        if (SecuritySettings.isStaffApp) lifecycleScope.launch {
            repeatOnLifecycle(Lifecycle.State.STARTED) {
                while (true) {
                    delay(30_000)
                    signOutIfIdle()
                }
            }
        }
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        outState.putBoolean("locked", locked.value)
    }

    override fun onStart() {
        super.onStart()
        applyScreenPrivacy()
        if (signOutIfIdle()) return
        val away = awayAt > 0 && SystemClock.elapsedRealtime() - awayAt > SecuritySettings.AWAY_MS
        if (away && SecuritySettings.lockEnabled(this) && signedIn()) locked.value = true
        if (locked.value && !SecuritySettings.lockEnabled(this)) locked.value = false // the phone's lock was removed
        if (locked.value) askToUnlock()
    }

    override fun onStop() {
        super.onStop()
        if (!unlocking) awayAt = SystemClock.elapsedRealtime()
        if (signedIn() && !locked.value) SecuritySettings.touch()
    }

    private var lastTouchSaved = 0L
    override fun onUserInteraction() {
        super.onUserInteraction()
        if (signOutIfIdle()) return
        val now = SystemClock.elapsedRealtime()
        if (!locked.value && now - lastTouchSaved > 30_000) { lastTouchSaved = now; SecuritySettings.touch() }
    }

    /** Staff app only: signs out when it has not been used for a while. Returns true if it did. */
    private fun signOutIfIdle(): Boolean {
        if (!SecuritySettings.isStaffApp || !signedIn()) return false
        val last = SecuritySettings.lastActive()
        if (last == 0L || System.currentTimeMillis() - last < SecuritySettings.STAFF_IDLE_MS) return false
        SecuritySettings.touch() // so the next check doesn't fire again straight away
        locked.value = false
        lifecycleScope.launch { NMConnectApp.repository.signOut() }
        return true
    }

    private fun signedIn(): Boolean =
        if (BuildConfig.USE_FIREBASE) com.google.firebase.auth.FirebaseAuth.getInstance().currentUser != null
        else NMConnectApp.repository.currentUser.value != null

    /** Blocks screenshots and hides the app's content in the recent-apps view. */
    private fun applyScreenPrivacy() {
        if (SecuritySettings.hideScreen()) window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
        else window.clearFlags(WindowManager.LayoutParams.FLAG_SECURE)
    }

    /**
     * Asks for the fingerprint first (Android 11 and newer), with the phone's PIN, pattern or password as the
     * fallback. Older phones show the phone's own lock screen.
     */
    @Suppress("DEPRECATION")
    private fun askToUnlock() {
        if (unlocking) return
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            val auth = android.hardware.biometrics.BiometricManager.Authenticators.BIOMETRIC_WEAK or
                android.hardware.biometrics.BiometricManager.Authenticators.DEVICE_CREDENTIAL
            val started = runCatching {
                android.hardware.biometrics.BiometricPrompt.Builder(this)
                    .setTitle("NMConnect is locked")
                    .setSubtitle(if (SecuritySettings.isStaffApp) "Unlock to see patients' details" else "Unlock to see your visits and reports")
                    .setAllowedAuthenticators(auth)
                    .build()
                    .authenticate(android.os.CancellationSignal(), mainExecutor, object : android.hardware.biometrics.BiometricPrompt.AuthenticationCallback() {
                        override fun onAuthenticationSucceeded(result: android.hardware.biometrics.BiometricPrompt.AuthenticationResult) {
                            unlocking = false
                            locked.value = false
                        }

                        override fun onAuthenticationError(errorCode: Int, errString: CharSequence) {
                            unlocking = false // stays locked; the Unlock button asks again
                        }
                    })
            }.isSuccess
            if (started) { unlocking = true; return }
        }
        val km = getSystemService(KEYGUARD_SERVICE) as KeyguardManager
        val intent = km.createConfirmDeviceCredentialIntent("NMConnect is locked", "Unlock to see patients' details")
        if (intent == null) { locked.value = false; return } // no screen lock on this phone any more
        unlocking = true
        unlockLauncher.launch(intent)
    }
}

@Composable
private fun LockScreen(onUnlock: () -> Unit) {
    Surface(Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
        Column(
            Modifier.fillMaxSize().safeDrawingPadding().padding(32.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp, Alignment.CenterVertically),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            com.nmconnect.ui.common.CareIllustration(Modifier.size(96.dp))
            Text("NMConnect is locked", style = MaterialTheme.typography.headlineSmall, textAlign = TextAlign.Center)
            Text(
                "Use your fingerprint, or the phone's PIN or pattern, to open it. This keeps " +
                    (if (SecuritySettings.isStaffApp) "patients' details" else "your visits and reports") + " private.",
                style = MaterialTheme.typography.bodyMedium, textAlign = TextAlign.Center,
            )
            Button(onClick = onUnlock, modifier = Modifier.fillMaxWidth().height(52.dp)) { Text("Unlock") }
        }
    }
}
