package com.nmconnect.ui.common

import android.app.Activity
import android.content.Context
import android.hardware.biometrics.BiometricManager
import android.hardware.biometrics.BiometricPrompt
import android.os.Build
import android.os.CancellationSignal
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyPermanentlyInvalidatedException
import android.security.keystore.KeyProperties
import android.util.Base64
import androidx.annotation.RequiresApi
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * Sign in with a fingerprint instead of typing the password (Android 10 or newer, with a fingerprint saved on the phone).
 *
 * After a password sign-in the app offers it once. The email and password are then kept on this phone only, encrypted
 * with a key held in the phone's secure hardware (Android Keystore) that opens only after a strong fingerprint check.
 * The key is wiped by the phone when fingerprints are added or removed, so a new fingerprint can't open it; the person
 * then signs in with the password once and can turn it on again. Nothing is sent anywhere: the password goes to
 * Firebase exactly as if it had been typed.
 */
object FingerprintSignIn {
    private const val PREFS = "fingerprint"
    private const val KEY_ALIAS = "nmconnect_fingerprint_signin"

    private var appContext: Context? = null
    private val _savedEmail = MutableStateFlow<String?>(null)
    /** The email that can be signed in with a fingerprint on this phone, or null. */
    val savedEmail: StateFlow<String?> = _savedEmail.asStateFlow()

    fun init(context: Context) {
        appContext = context.applicationContext
        _savedEmail.value = prefs()?.getString("email", null)?.takeIf { it.isNotBlank() && prefs()?.getString("data", null) != null }
    }

    private fun prefs() = appContext?.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    /** True when this phone can do it: Android 10 or newer with a strong fingerprint (or face) check set up. Needs USE_BIOMETRIC in the manifest. */
    fun available(context: Context): Boolean {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return false
        // Never let this check close the app (a phone that refuses the question simply doesn't offer it).
        return runCatching {
            val bm = context.getSystemService(BiometricManager::class.java) ?: return false
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                bm.canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_STRONG) == BiometricManager.BIOMETRIC_SUCCESS
            } else {
                @Suppress("DEPRECATION")
                bm.canAuthenticate() == BiometricManager.BIOMETRIC_SUCCESS
            }
        }.getOrDefault(false)
    }

    /** The person said "Not now" for this email: don't offer again after each sign-in (they can turn it on in Settings). */
    fun declined(email: String): Boolean = prefs()?.getStringSet("declined", emptySet())?.contains(email.trim().lowercase()) == true

    fun decline(email: String) {
        val set = prefs()?.getStringSet("declined", emptySet()).orEmpty() + email.trim().lowercase()
        prefs()?.edit()?.putStringSet("declined", set)?.apply()
    }

    /** Removes the saved sign-in and its key. */
    fun forget() {
        prefs()?.edit()?.remove("email")?.remove("iv")?.remove("data")?.apply()
        _savedEmail.value = null
        runCatching { KeyStore.getInstance("AndroidKeyStore").apply { load(null) }.deleteEntry(KEY_ALIAS) }
    }

    /**
     * Asks for a fingerprint, then saves [email] and [password] for next time. [onDone] gets null on success,
     * an explanation if it couldn't be turned on, or "" if the person cancelled.
     */
    fun turnOn(activity: Activity, email: String, password: String, onDone: (String?) -> Unit) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q || !available(activity)) {
            onDone("Fingerprint sign-in needs Android 10 or newer, with a fingerprint saved in the phone's settings.")
            return
        }
        val cipher = runCatching {
            forget()
            Cipher.getInstance("AES/GCM/NoPadding").apply { init(Cipher.ENCRYPT_MODE, newKey()) }
        }.getOrElse { onDone("Sorry, this phone couldn't set up fingerprint sign-in."); return }
        prompt(activity, cipher, "Use your fingerprint to sign in", "Touch the sensor to turn it on for $email", onDone) { c ->
            val data = c.doFinal(pack(email.trim(), password))
            prefs()?.edit()
                ?.putString("email", email.trim())
                ?.putString("iv", Base64.encodeToString(c.iv, Base64.NO_WRAP))
                ?.putString("data", Base64.encodeToString(data, Base64.NO_WRAP))
                ?.apply()
            _savedEmail.value = email.trim()
            val declined = prefs()?.getStringSet("declined", emptySet()).orEmpty() - email.trim().lowercase()
            prefs()?.edit()?.putStringSet("declined", declined)?.apply()
            onDone(null)
        }
    }

    /**
     * Asks for a fingerprint and gives back the saved email and password through [onOpened].
     * [onProblem] gets an explanation, or "" when the person chose "Use password" or cancelled.
     */
    fun open(activity: Activity, onOpened: (email: String, password: String) -> Unit, onProblem: (String) -> Unit) {
        val p = prefs()
        val email = p?.getString("email", null)
        val iv = p?.getString("iv", null)
        val data = p?.getString("data", null)
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q || email == null || iv == null || data == null) { onProblem("Fingerprint sign-in isn't set up on this phone."); return }
        if (!available(activity)) { onProblem("No fingerprint is saved on this phone any more. Please sign in with your password."); return }
        val cipher = try {
            val key = existingKey() ?: throw KeyPermanentlyInvalidatedException()
            Cipher.getInstance("AES/GCM/NoPadding").apply {
                init(Cipher.DECRYPT_MODE, key, GCMParameterSpec(128, Base64.decode(iv, Base64.NO_WRAP)))
            }
        } catch (e: KeyPermanentlyInvalidatedException) {
            forget()
            onProblem("The fingerprints on this phone have changed, so fingerprint sign-in was turned off. Please sign in with your password; you can turn it on again after.")
            return
        } catch (e: Exception) {
            forget()
            onProblem("Fingerprint sign-in stopped working on this phone. Please sign in with your password; you can turn it on again after.")
            return
        }
        prompt(activity, cipher, "Sign in to ${activity.getString(com.nmconnect.R.string.app_name)}", email, onProblem) { c ->
            val (e, pw) = unpack(c.doFinal(Base64.decode(data, Base64.NO_WRAP)))
            onOpened(e, pw)
        }
    }

    /** Email and password as bytes: the email, a line break, then the password (an email has no line break). */
    private fun pack(email: String, password: String) = "$email\n$password".toByteArray(Charsets.UTF_8)
    private fun unpack(bytes: ByteArray): Pair<String, String> {
        val s = String(bytes, Charsets.UTF_8)
        return s.substringBefore('\n') to s.substringAfter('\n')
    }

    @RequiresApi(Build.VERSION_CODES.Q)
    private fun prompt(
        activity: Activity, cipher: Cipher, title: String, subtitle: String,
        onProblem: (String) -> Unit, onOk: (Cipher) -> Unit,
    ) {
        val executor = activity.mainExecutor
        val builder = BiometricPrompt.Builder(activity).setTitle(title).setSubtitle(subtitle)
            .setNegativeButton("Use password", executor) { _, _ -> onProblem("") }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) builder.setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_STRONG)
        val callback = object : BiometricPrompt.AuthenticationCallback() {
            override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) {
                val c = result.cryptoObject?.cipher
                if (c == null) { onProblem("Sorry, that didn't work. Please try again."); return }
                runCatching { onOk(c) }.onFailure { onProblem("Sorry, that didn't work. Please sign in with your password.") }
            }

            override fun onAuthenticationError(errorCode: Int, errString: CharSequence) {
                // "Use password" is reported to the negative button's listener, not here.
                val quiet = errorCode == BiometricPrompt.BIOMETRIC_ERROR_USER_CANCELED ||
                    errorCode == BiometricPrompt.BIOMETRIC_ERROR_CANCELED
                onProblem(if (quiet) "" else errString.toString())
            }
        }
        runCatching { builder.build().authenticate(BiometricPrompt.CryptoObject(cipher), CancellationSignal(), executor, callback) }
            .onFailure { onProblem("Sorry, the fingerprint check couldn't start on this phone.") }
    }

    private fun existingKey(): SecretKey? =
        KeyStore.getInstance("AndroidKeyStore").apply { load(null) }.getKey(KEY_ALIAS, null) as? SecretKey

    @RequiresApi(Build.VERSION_CODES.Q)
    private fun newKey(): SecretKey {
        val spec = KeyGenParameterSpec.Builder(KEY_ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256)
            .setUserAuthenticationRequired(true)
            // A fingerprint added later can't open it: the phone wipes the key and the person uses the password once.
            .setInvalidatedByBiometricEnrollment(true)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) spec.setUserAuthenticationParameters(0, KeyProperties.AUTH_BIOMETRIC_STRONG)
        return KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore").run {
            init(spec.build())
            generateKey()
        }
    }
}
