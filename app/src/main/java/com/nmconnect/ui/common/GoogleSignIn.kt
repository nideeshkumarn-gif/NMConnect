package com.nmconnect.ui.common

import android.app.Activity
import android.content.Context
import android.content.ContextWrapper
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AccountCircle
import androidx.compose.material3.Button
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.credentials.CredentialManager
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.GetCredentialException
import androidx.credentials.exceptions.NoCredentialException
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import com.nmconnect.BuildConfig
import com.nmconnect.data.Mobile
import com.nmconnect.data.Person
import com.nmconnect.ui.AppViewModel

/** What Google gives us after the patient picks an account. */
data class GoogleToken(val idToken: String, val displayName: String?)

/**
 * "Continue with Google" for the patient app, using Android's Credential Manager.
 *
 * It needs the Google provider switched on in the Firebase console, the app's SHA-1 fingerprints added
 * there, and a fresh google-services.json (which then carries the "web client id" read below). Until
 * then the button simply doesn't show, so nothing breaks.
 */
object GoogleSignIn {
    /** The OAuth web client id that the Google services plugin writes from google-services.json, if there is one. */
    fun webClientId(context: Context): String? {
        val res = context.resources.getIdentifier("default_web_client_id", "string", context.packageName)
        return if (res == 0) null else context.getString(res).takeIf { it.isNotBlank() }
    }

    fun available(context: Context): Boolean = BuildConfig.USE_FIREBASE && webClientId(context) != null

    suspend fun idToken(activity: Activity): Result<GoogleToken> = runCatching {
        val clientId = webClientId(activity) ?: error("Google sign-in isn't set up yet. Please sign in with email.")
        val request = GetCredentialRequest.Builder()
            .addCredentialOption(GetSignInWithGoogleOption.Builder(clientId).build())
            .build()
        val credential = CredentialManager.create(activity).getCredential(activity, request).credential
        if (credential is CustomCredential && credential.type == GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL) {
            val google = GoogleIdTokenCredential.createFrom(credential.data)
            GoogleToken(google.idToken, google.displayName)
        } else error("Google sign-in didn't work. Please try again, or sign in with email.")
    }

    /** Plain words for a failed Google sign-in; null when the patient simply closed the account chooser. */
    fun problem(e: Throwable): String? {
        val m = e.message.orEmpty()
        return when {
            e is GetCredentialCancellationException -> null
            e is NoCredentialException -> "There's no Google account on this phone. Add one in the phone's Settings, or sign in with email."
            e is GetCredentialException -> "Google sign-in didn't work. Please try again, or sign in with email."
            e is com.google.firebase.FirebaseNetworkException || "network" in m.lowercase() ->
                "We couldn't reach the server. Please check your internet and try again."
            "OPERATION_NOT_ALLOWED" in m || "not enabled" in m.lowercase() ->
                "Google sign-in isn't switched on yet. Please sign in with email for now."
            e is com.google.firebase.auth.FirebaseAuthInvalidUserException -> "This account is switched off. Please call the department."
            m.isBlank() -> "Google sign-in didn't work. Please try again, or sign in with email."
            else -> m
        }
    }
}

private fun Context.activity(): Activity? {
    var c: Context? = this
    while (c is ContextWrapper) {
        if (c is Activity) return c
        c = c.baseContext
    }
    return null
}

/** The "or" line and the Google button, under the email sign-in. Hidden until Google sign-in is set up. */
@Composable
fun GoogleSignInButton(vm: AppViewModel, busy: Boolean) {
    val context = LocalContext.current
    val available = remember { GoogleSignIn.available(context) }
    if (!available) return
    Row(Modifier.fillMaxWidth().padding(vertical = 4.dp), verticalAlignment = Alignment.CenterVertically) {
        HorizontalDivider(Modifier.weight(1f))
        Text("  or  ", color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
        HorizontalDivider(Modifier.weight(1f))
    }
    OutlinedButton(
        onClick = { context.activity()?.let { vm.signInWithGoogle(it) } },
        enabled = !busy,
        modifier = Modifier.fillMaxWidth().height(52.dp),
    ) {
        Icon(Icons.Filled.AccountCircle, contentDescription = null, modifier = Modifier.size(20.dp))
        Spacer(Modifier.width(8.dp))
        Text("Continue with Google", maxLines = 1)
    }
    Muted("Use the Google account on this phone. No password to remember.")
}

/** After a first Google sign-in: name and mobile number, then the patient is in. */
@Composable
fun GoogleProfileStep(vm: AppViewModel, busy: Boolean, googleName: String) {
    var name by rememberSaveable { mutableStateOf(googleName) }
    var mobile by rememberSaveable { mutableStateOf("") }
    var hospitalId by rememberSaveable { mutableStateOf("") }
    var consent by rememberSaveable { mutableStateOf(false) }

    Text("Almost there", style = MaterialTheme.typography.titleLarge, textAlign = TextAlign.Center)
    Muted("You're signed in with Google. Tell us who you are so the department can find your visits and reports.")
    OutlinedTextField(name, { name = it }, label = { Text("Your name") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
    OutlinedTextField(mobile, { mobile = Mobile.typed(it) }, label = { Text("Mobile number (10 digits)") },
        modifier = Modifier.fillMaxWidth(), singleLine = true, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
        isError = Mobile.isBad(mobile),
        supportingText = { if (Mobile.isBad(mobile)) Text(Mobile.problem(mobile)) })
    OutlinedTextField(hospitalId, { hospitalId = it }, label = { Text("Hospital ID / UHID (if you have one)") },
        modifier = Modifier.fillMaxWidth(), singleLine = true)
    Muted("You can add the patient's other details, and family members, after this.")
    PrivacyConsentRow(consent) { consent = it }
    Button(
        onClick = { vm.completeGoogleProfile(Person(name = name.trim(), mobile = Mobile.ten(mobile), hospitalId = hospitalId.trim())) },
        enabled = !busy && consent && name.isNotBlank() && Mobile.isValid(mobile),
        modifier = Modifier.fillMaxWidth().height(52.dp),
    ) { Text("Get started") }
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.Center) {
        TextButton(onClick = { vm.cancelGoogleSignUp() }, enabled = !busy) { Text("Not now") }
    }
}
