package com.nmconnect.ui

import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.ime
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.background
import androidx.compose.ui.draw.clip
import androidx.compose.foundation.layout.width
import android.app.Activity
import android.content.Context
import android.content.ContextWrapper
import androidx.compose.ui.platform.LocalContext
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.Logout
import androidx.compose.material.icons.filled.Fingerprint
import androidx.compose.material.icons.filled.Notifications
import androidx.compose.material.icons.filled.Visibility
import androidx.compose.material.icons.filled.VisibilityOff
import androidx.compose.material3.Badge
import androidx.compose.material3.BadgedBox
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.navigation.NavHostController
import androidx.navigation.compose.currentBackStackEntryAsState
import com.nmconnect.data.Role
import com.nmconnect.ui.common.InfoCard
import com.nmconnect.ui.common.Muted
import com.nmconnect.ui.common.emptyState
import com.nmconnect.ui.patient.PatientApp
import com.nmconnect.ui.staff.StaffApp

@Composable
fun NMConnectRoot(vm: AppViewModel = viewModel()) {
    val user by vm.user.collectAsStateWithLifecycle()
    val role = user?.role
    // A full-screen surface so text and backgrounds always use the chosen light / dark colours.
    androidx.compose.material3.Surface(Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
    when {
        role == null -> AuthScreen(vm)
        role != appAudience -> WrongAppScreen(vm, role)
        user?.mustChangePassword == true -> com.nmconnect.ui.common.FirstPasswordScreen(vm, user?.name.orEmpty(), user?.email.orEmpty())
        role == Role.PATIENT -> PatientApp(vm)
        else -> StaffApp(vm)
    }
    if (role == appAudience && user?.mustChangePassword != true) FingerprintOffer(vm)
    // Crop and adjust: drawn over the whole app (not in a pop-up), so it always fits between the phone's bars.
    com.nmconnect.ui.common.ImageEditorHost()
    }
}

/** Which kind of user this build is for: the patient app or the staff app (see productFlavors). */
val appAudience: Role = if (com.nmconnect.BuildConfig.AUDIENCE == "STAFF") Role.STAFF else Role.PATIENT

@Composable
private fun WrongAppScreen(vm: AppViewModel, role: Role) {
    Column(
        Modifier.fillMaxSize().safeDrawingPadding().padding(32.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp, Alignment.CenterVertically),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Text(
            if (role == Role.STAFF) "This app is for patients" else "This app is for department staff",
            style = MaterialTheme.typography.headlineSmall, textAlign = TextAlign.Center,
        )
        Text(
            if (role == Role.STAFF) "Please use the NMConnect Staff app on a department phone."
            else "Please download the NMConnect patient app by scanning the QR code at the department.",
            textAlign = TextAlign.Center, color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        Button(onClick = { vm.signOut() }) { Text("Sign out") }
    }
}

data class Tab(val route: String, val label: String, val icon: ImageVector)

/** Opens a top-level page with only Home under it, so Back and the Home tab always lead Home. */
fun goToTab(nav: NavHostController, route: String, home: String) {
    if (route == home) {
        if (!nav.popBackStack(home, inclusive = false)) nav.navigate(home) { launchSingleTop = true }
        return
    }
    nav.navigate(route) {
        popUpTo(home) { inclusive = false }
        launchSingleTop = true
    }
}

/**
 * Shared frame for the patient and staff apps: top bar, bottom tabs, snackbar messages.
 * The app draws edge to edge, so the window does not shrink for the keyboard by itself: the frame ends above the
 * keyboard ([imePadding]) and the tabs step aside while typing. Every page scrolls, so the field being typed in
 * (and everything under it) can be seen and reached above the keyboard.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AppFrame(
    vm: AppViewModel,
    nav: NavHostController,
    tabs: List<Tab>,
    titles: Map<String, String>,
    unread: Int,
    onNotifications: () -> Unit,
    content: @Composable (PaddingValues) -> Unit,
) {
    val snackbar = remember { SnackbarHostState() }
    val message by vm.message.collectAsStateWithLifecycle()
    val busy by vm.busy.collectAsStateWithLifecycle()
    LaunchedEffect(message) {
        message?.let { snackbar.showSnackbar(it); vm.clearMessage() }
    }
    val entry by nav.currentBackStackEntryAsState()
    val route = entry?.destination?.route?.substringBefore("/") ?: tabs.first().route
    val isTab = tabs.any { it.route == route }
    // The keyboard's real height, not isImeVisible: that reads true until the window first reports its insets.
    val typing = androidx.compose.foundation.layout.WindowInsets.ime.getBottom(androidx.compose.ui.platform.LocalDensity.current) > 0

    Scaffold(
        modifier = Modifier.imePadding(),
        topBar = {
            TopAppBar(
                title = { Text(com.nmconnect.ui.common.tr(titles[route] ?: "NMConnect"), style = MaterialTheme.typography.titleLarge) },
                colors = androidx.compose.material3.TopAppBarDefaults.topAppBarColors(containerColor = MaterialTheme.colorScheme.background),
                navigationIcon = {
                    if (!isTab) IconButton(onClick = { nav.popBackStack() }) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Back") }
                },
                actions = {
                    if (busy) CircularProgressIndicator(Modifier.padding(end = 8.dp).size(24.dp))
                    com.nmconnect.ui.common.ShareAppButton()
                    IconButton(onClick = onNotifications) {
                        BadgedBox(badge = { if (unread > 0) Badge { Text("$unread") } }) {
                            Icon(Icons.Filled.Notifications, "Notifications")
                        }
                    }
                    IconButton(onClick = { vm.signOut() }) { Icon(Icons.AutoMirrored.Filled.Logout, "Sign out") }
                },
            )
        },
        bottomBar = {
            if (isTab && !typing) NavigationBar(containerColor = MaterialTheme.colorScheme.surfaceContainer) {
                tabs.forEach { t ->
                    NavigationBarItem(
                        selected = route == t.route,
                        onClick = {
                            goToTab(nav, t.route, tabs.first().route)
                        },
                        icon = { Icon(t.icon, null) },
                        label = { Text(com.nmconnect.ui.common.tr(t.label)) },
                    )
                }
            }
        },
        snackbarHost = { SnackbarHost(snackbar) },
        content = content,
    )
}

@Composable
private fun AuthScreen(vm: AppViewModel) {
    val busy by vm.busy.collectAsStateWithLifecycle()
    val message by vm.message.collectAsStateWithLifecycle()
    val step by vm.phoneStep.collectAsStateWithLifecycle()
    val isPatientApp = appAudience == Role.PATIENT
    val registering by vm.registering.collectAsStateWithLifecycle()

    Column(
        Modifier.fillMaxSize().safeDrawingPadding().verticalScroll(rememberScrollState()).padding(24.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Spacer(Modifier.height(24.dp))
        com.nmconnect.ui.common.CareIllustration(Modifier.size(88.dp))
        val (title, subtitle) = when {
            !isPatientApp -> "NMConnect Staff" to "Department of Nuclear Medicine"
            registering || step == AppViewModel.PhoneStep.PROFILE -> "Create your account" to "Nuclear Medicine"
            else -> "NMConnect" to "Department of Nuclear Medicine"
        }
        Text(title, style = MaterialTheme.typography.headlineMedium, textAlign = TextAlign.Center)
        Text(subtitle, style = MaterialTheme.typography.bodyLarge, color = MaterialTheme.colorScheme.onSurfaceVariant, textAlign = TextAlign.Center)
        Spacer(Modifier.height(4.dp))

        if (vm.repo.isDemo) {
            InfoCard(highlight = true) {
                Text("Just trying it out?", fontWeight = FontWeight.SemiBold)
                Muted(
                    if (isPatientApp && com.nmconnect.BuildConfig.PATIENT_PHONE_LOGIN) "Sample data only, kept on this phone. Use mobile ${com.nmconnect.data.DemoRepository.DEMO_PATIENT_PHONE} (or any number to try signing up) and code ${com.nmconnect.data.DemoRepository.DEMO_OTP}. Do not enter real patient details."
                    else if (isPatientApp) "Sample data only, kept on this phone. Sign in as patient@demo with any password, or create a new account. Do not enter real patient details."
                    else "Sample data only, kept on this phone. Sign in as staff@demo with any password."
                )
            }
        }

        when {
            !isPatientApp -> StaffEmailSignIn(vm, busy)
            com.nmconnect.BuildConfig.PATIENT_PHONE_LOGIN -> PatientPhoneSignIn(vm, step, busy)
            else -> {
                val googleName by vm.googleNewName.collectAsStateWithLifecycle()
                val googleClosed by vm.googleClosed.collectAsStateWithLifecycle()
                val newWithGoogle = googleName
                val welcomeBack = googleClosed
                if (newWithGoogle != null && welcomeBack != null) com.nmconnect.ui.common.WelcomeBackStep(vm, busy, welcomeBack)
                else if (newWithGoogle != null) com.nmconnect.ui.common.GoogleProfileStep(vm, busy, newWithGoogle)
                else {
                    PatientEmailSignIn(vm, busy)
                    com.nmconnect.ui.common.GoogleSignInButton(vm, busy)
                }
            }
        }

        message?.let { Text(it, color = MaterialTheme.colorScheme.primary, textAlign = TextAlign.Center) }
    }
}

private fun Context.findActivity(): Activity? {
    var c: Context? = this
    while (c is ContextWrapper) {
        if (c is Activity) return c
        c = c.baseContext
    }
    return null
}

@Composable
private fun PatientPhoneSignIn(vm: AppViewModel, step: AppViewModel.PhoneStep, busy: Boolean) {
    val context = LocalContext.current
    val sentTo by vm.phone.collectAsStateWithLifecycle()
    var number by rememberSaveable { mutableStateOf("") }
    var code by rememberSaveable { mutableStateOf("") }
    var name by rememberSaveable { mutableStateOf("") }
    var hospitalId by rememberSaveable { mutableStateOf("") }
    var consent by rememberSaveable { mutableStateOf(false) }
    var triedProfile by rememberSaveable { mutableStateOf(false) }

    when (step) {
        AppViewModel.PhoneStep.PHONE -> {
            // 10 digits only; the SMS service needs +91, which is added out of sight.
            OutlinedTextField(number, { number = com.nmconnect.data.Mobile.typed(it) },
                label = { Text("Your 10-digit mobile number") }, singleLine = true, modifier = Modifier.fillMaxWidth(),
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number))
            Muted("We'll send you a one-time code by SMS. No password to remember.")
            Button(
                onClick = { context.findActivity()?.let { vm.sendOtp(it, com.nmconnect.data.Mobile.e164(number)) } },
                enabled = !busy && com.nmconnect.data.Mobile.isValid(number),
                modifier = Modifier.fillMaxWidth(),
            ) { Text("Send me a code") }
        }
        AppViewModel.PhoneStep.CODE -> {
            Text("Enter the 6-digit code we sent to ${com.nmconnect.data.Mobile.ten(sentTo)}", style = MaterialTheme.typography.titleMedium, textAlign = TextAlign.Center)
            OutlinedTextField(code, { code = it.filter { c -> c.isDigit() }.take(6) },
                label = { Text("Code") }, singleLine = true, modifier = Modifier.fillMaxWidth(),
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword))
            Button(onClick = { vm.verifyOtp(code) }, enabled = !busy && code.length == 6, modifier = Modifier.fillMaxWidth()) {
                Text("Continue")
            }
            androidx.compose.foundation.layout.Row {
                TextButton(onClick = { code = ""; vm.changeNumber() }) { Text("Change number") }
                TextButton(onClick = { context.findActivity()?.let { vm.sendOtp(it, sentTo) } }, enabled = !busy) { Text("Send again") }
            }
        }
        AppViewModel.PhoneStep.PROFILE -> {
            OutlinedTextField(name, { name = com.nmconnect.data.Names.titleCase(it) }, label = { Text("Your name") }, modifier = Modifier.fillMaxWidth(), singleLine = true,
                isError = triedProfile && name.isBlank(), supportingText = if (triedProfile && name.isBlank()) { { Text("Please enter your name.") } } else null)
            OutlinedTextField(hospitalId, { hospitalId = it }, label = { Text("Hospital ID / UHID (if you have one)") },
                modifier = Modifier.fillMaxWidth(), singleLine = true)
            com.nmconnect.ui.common.PrivacyConsentRow(consent) { consent = it }
            Button(
                onClick = { triedProfile = true; if (consent && name.isNotBlank()) vm.completeProfile(name.trim(), hospitalId.trim()) },
                enabled = !busy,
                modifier = Modifier.fillMaxWidth(),
            ) { Text("Get started") }
            if (triedProfile && !consent) Text(com.nmconnect.ui.common.TICK_TO_AGREE, color = MaterialTheme.colorScheme.error)
        }
    }
}

@Composable
private fun PatientEmailSignIn(vm: AppViewModel, busy: Boolean) {
    val registering by vm.registering.collectAsStateWithLifecycle()
    var name by rememberSaveable { mutableStateOf("") }
    var mobile by rememberSaveable { mutableStateOf("") }
    var email by rememberSaveable { mutableStateOf(if (vm.repo.isDemo) "patient@demo" else "") }
    var password by rememberSaveable { mutableStateOf("") }
    var consent by rememberSaveable { mutableStateOf(false) }
    var showReset by rememberSaveable { mutableStateOf(false) }
    var tried by rememberSaveable { mutableStateOf(false) }

    if (registering) {
        OutlinedTextField(name, { name = com.nmconnect.data.Names.titleCase(it) }, label = { Text("Your name") }, modifier = Modifier.fillMaxWidth(), singleLine = true,
            isError = tried && name.isBlank(), supportingText = if (tried && name.isBlank()) { { Text("Please enter your name.") } } else null)
        val mobileRed = com.nmconnect.data.Mobile.isBad(mobile) || (tried && !com.nmconnect.data.Mobile.isValid(mobile))
        OutlinedTextField(mobile, { mobile = com.nmconnect.data.Mobile.typed(it) }, label = { Text("Mobile number (10 digits)") },
            modifier = Modifier.fillMaxWidth(), singleLine = true, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
            isError = mobileRed,
            supportingText = if (mobileRed) { { Text(com.nmconnect.data.Mobile.problem(mobile)) } } else null)
        Muted("That's all for now. You can add the patient's details, and family members, after signing in.")
    }
    OutlinedTextField(email, { email = it }, label = { Text("Email") }, modifier = Modifier.fillMaxWidth(), singleLine = true,
        isError = registering && tried && email.isBlank(),
        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email))
    PasswordField(password, { password = it }, if (registering) "Choose a password (8+ characters, letters and a number)" else "Password")
    val pwHint = if (registering && password.isNotEmpty()) com.nmconnect.ui.common.Passwords.hint(password, email) else null
    if (pwHint != null) Muted(pwHint)

    if (registering) {
        com.nmconnect.ui.common.PrivacyConsentRow(consent) { consent = it }
        Button(
            onClick = {
                tried = true
                val ok = consent && name.isNotBlank() && com.nmconnect.data.Mobile.isValid(mobile) && email.isNotBlank() &&
                    com.nmconnect.ui.common.Passwords.hint(password, email) == null
                if (ok) vm.register(email.trim(), password, com.nmconnect.data.Person(name = name.trim(), mobile = com.nmconnect.data.Mobile.ten(mobile)))
            },
            enabled = !busy,
            modifier = Modifier.fillMaxWidth(),
        ) { Text("Create my account") }
        if (tried) {
            val pwProblem = com.nmconnect.ui.common.Passwords.hint(password, email)
            if (name.isBlank() || !com.nmconnect.data.Mobile.isValid(mobile) || email.isBlank()) Text(com.nmconnect.ui.common.FILL_RED_BOXES, color = MaterialTheme.colorScheme.error)
            if (pwProblem != null) Text(pwProblem, color = MaterialTheme.colorScheme.error)
            if (!consent) Text(com.nmconnect.ui.common.TICK_TO_AGREE, color = MaterialTheme.colorScheme.error)
        }
        TextButton(onClick = { vm.setRegistering(false) }) { Text("I already have an account") }
    } else {
        androidx.compose.foundation.layout.Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.End) {
            TextButton(onClick = { showReset = true }, enabled = email.isNotBlank()) { Text("Forgot password?", maxLines = 1, softWrap = false) }
        }
        Button(onClick = { vm.signIn(email, password) }, enabled = !busy && email.isNotBlank(), modifier = Modifier.fillMaxWidth().height(52.dp)) {
            Text("Sign in")
        }
        FingerprintSignInButton(vm, busy)
        androidx.compose.material3.OutlinedButton(onClick = { vm.setRegistering(true) }, modifier = Modifier.fillMaxWidth().height(52.dp)) {
            Text("Create an account", maxLines = 1)
        }
        if (showReset) {
            androidx.compose.material3.AlertDialog(
                onDismissRequest = { showReset = false },
                title = { Text("Reset your password") },
                text = { Text("We'll email a link to $email so you can choose a new password.") },
                confirmButton = { TextButton(onClick = { vm.resetPassword(email); showReset = false }) { Text("Send link") } },
                dismissButton = { TextButton(onClick = { showReset = false }) { Text("Cancel") } },
            )
        }
    }
}

@Composable
private fun StaffEmailSignIn(vm: AppViewModel, busy: Boolean) {
    var email by rememberSaveable { mutableStateOf(if (vm.repo.isDemo) "staff@demo" else "") }
    var password by rememberSaveable { mutableStateOf("") }
    var showReset by rememberSaveable { mutableStateOf(false) }
    Text("Staff sign in", style = MaterialTheme.typography.titleMedium)
    OutlinedTextField(email, { email = it }, label = { Text("Email") }, modifier = Modifier.fillMaxWidth(), singleLine = true,
        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email))
    PasswordField(password, { password = it }, "Password")
    androidx.compose.foundation.layout.Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.End) {
        TextButton(onClick = { showReset = true }, enabled = email.isNotBlank()) { Text("Forgot password?", maxLines = 1, softWrap = false) }
    }
    Button(onClick = { vm.signIn(email, password) }, enabled = !busy && email.isNotBlank(), modifier = Modifier.fillMaxWidth()) {
        Text("Sign in")
    }
    FingerprintSignInButton(vm, busy)
    Muted("Accounts are set up by the department administrator. Forgot your password? Type your email and tap Forgot password, or ask an Admin to send you a reset email.")
    if (showReset) {
        androidx.compose.material3.AlertDialog(
            onDismissRequest = { showReset = false },
            title = { Text("Reset your password") },
            text = { Text("We'll email a link to ${email.trim()} so you can choose a new password.") },
            confirmButton = { TextButton(onClick = { vm.resetPassword(email); showReset = false }) { Text("Send link") } },
            dismissButton = { TextButton(onClick = { showReset = false }) { Text("Cancel") } },
        )
    }
}

@Composable
fun NotificationsScreen(vm: AppViewModel, padding: PaddingValues, onOpen: ((String) -> Unit)? = null) {
    val list by vm.notifications.collectAsStateWithLifecycle()
    androidx.compose.foundation.lazy.LazyColumn(
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
        modifier = Modifier.padding(padding),
    ) {
        emptyState(list.isEmpty(), "All quiet for now. We'll let you know when there's news.")
        items(list, key = { it.id }) { n ->
            InfoCard(highlight = !n.read, onClick = {
                if (!n.read) vm.markRead(n.id)
                if (n.link.isNotBlank()) onOpen?.invoke(n.link)
            }) {
                Text(com.nmconnect.ui.common.tr(n.title), fontWeight = FontWeight.SemiBold)
                Text(com.nmconnect.ui.common.tr(n.body), style = MaterialTheme.typography.bodyMedium)
                Muted(com.nmconnect.data.Dates.dateTime(n.createdAt))
            }
        }
    }
}

@Composable
fun AppearanceScreen(padding: PaddingValues, vm: AppViewModel) {
    val mode by com.nmconnect.ui.common.ThemeSettings.mode.collectAsStateWithLifecycle()
    val palette by com.nmconnect.ui.common.ThemeSettings.palette.collectAsStateWithLifecycle()
    androidx.compose.foundation.lazy.LazyColumn(
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
        modifier = Modifier.padding(padding),
    ) {
        item { com.nmconnect.ui.common.SectionTitle("Light or dark") }
        item {
            com.nmconnect.ui.common.ChoiceChips(com.nmconnect.ui.common.ThemeMode.entries, mode, { it.label }) {
                com.nmconnect.ui.common.ThemeSettings.setMode(it)
            }
        }
        item { com.nmconnect.ui.common.SectionTitle("Colour theme") }
        items(com.nmconnect.ui.common.Palette.entries) { p ->
            InfoCard(highlight = p == palette, onClick = { com.nmconnect.ui.common.ThemeSettings.setPalette(p) }) {
                androidx.compose.foundation.layout.Row(verticalAlignment = Alignment.CenterVertically) {
                    listOf(p.primary, p.secondary, p.primaryContainer).forEach { c ->
                        androidx.compose.foundation.layout.Box(
                            Modifier.padding(end = 6.dp).size(28.dp)
                                .then(Modifier.clip(androidx.compose.foundation.shape.CircleShape))
                                .then(Modifier.background(c))
                        )
                    }
                    Spacer(Modifier.width(10.dp))
                    Text(p.label, style = MaterialTheme.typography.titleMedium, modifier = Modifier.weight(1f))
                    if (p == palette) Text("✓", color = MaterialTheme.colorScheme.primary, style = MaterialTheme.typography.titleLarge)
                }
            }
        }
        item { Muted("Your choice is saved on this phone.") }
        item { com.nmconnect.ui.common.SectionTitle("App lock") }
        item { AppLockCard() }
        item { com.nmconnect.ui.common.SectionTitle("Fingerprint sign-in") }
        item { FingerprintCard(vm) }
    }
}

/** Patient app: turn the lock on or off. Staff app: explains that it is always on. */
@Composable
private fun AppLockCard() {
    val context = androidx.compose.ui.platform.LocalContext.current
    val on by com.nmconnect.ui.common.SecuritySettings.appLock.collectAsStateWithLifecycle()
    val hasLock = com.nmconnect.ui.common.SecuritySettings.phoneHasLock(context)
    val staff = com.nmconnect.ui.common.SecuritySettings.isStaffApp
    InfoCard(highlight = staff || on) {
        when {
            !hasLock -> {
                Text("Set a screen lock on your phone first", fontWeight = FontWeight.SemiBold)
                Muted("NMConnect uses your phone's own PIN, pattern or fingerprint. Add one in the phone's Settings → Security, then come back here.")
            }
            staff -> {
                Text("Always on in the staff app ✓", fontWeight = FontWeight.SemiBold)
                Muted("Your phone's PIN, pattern or fingerprint is asked when the app opens and after a minute away. Screenshots are blocked, and you are signed out after 30 minutes without use.")
            }
            else -> {
                androidx.compose.foundation.layout.Row(verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text("Lock NMConnect", fontWeight = FontWeight.SemiBold)
                        Muted("Ask for your phone's PIN, pattern or fingerprint when the app opens and after a minute away. It also hides the app in the recent-apps view and blocks screenshots.")
                    }
                    androidx.compose.material3.Switch(on, { com.nmconnect.ui.common.SecuritySettings.setAppLock(it) })
                }
            }
        }
    }
}

/** Password box with a show / hide eye button. */
@Composable
fun PasswordField(value: String, onChange: (String) -> Unit, label: String) {
    var visible by rememberSaveable { mutableStateOf(false) }
    OutlinedTextField(
        value, onChange, label = { Text(label) }, modifier = Modifier.fillMaxWidth(), singleLine = true,
        visualTransformation = if (visible) androidx.compose.ui.text.input.VisualTransformation.None else PasswordVisualTransformation(),
        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password),
        trailingIcon = {
            IconButton(onClick = { visible = !visible }) {
                Icon(
                    if (visible) Icons.Filled.VisibilityOff else Icons.Filled.Visibility,
                    if (visible) "Hide password" else "Show password",
                )
            }
        },
    )
}

/**
 * "Sign in with fingerprint" under the password box, when this phone has a saved fingerprint sign-in.
 * It asks for the fingerprint by itself once when the sign-in page opens (for example after the staff app's
 * 30-minute sign-out); "Use password" closes it.
 */
@Composable
private fun FingerprintSignInButton(vm: AppViewModel, busy: Boolean) {
    val context = LocalContext.current
    val saved by com.nmconnect.ui.common.FingerprintSignIn.savedEmail.collectAsStateWithLifecycle()
    val email = saved ?: return
    if (!com.nmconnect.ui.common.FingerprintSignIn.available(context)) return
    var problem by remember { mutableStateOf("") }
    val ask = {
        context.findActivity()?.let { activity ->
            problem = ""
            com.nmconnect.ui.common.FingerprintSignIn.open(activity, { e, pw -> vm.signInWithFingerprint(e, pw) }, { problem = it })
        }
        Unit
    }
    var askedOnce by rememberSaveable { mutableStateOf(false) }
    androidx.compose.runtime.LaunchedEffect(email) {
        if (!askedOnce) { askedOnce = true; ask() }
    }
    androidx.compose.material3.OutlinedButton(onClick = ask, enabled = !busy, modifier = Modifier.fillMaxWidth().height(52.dp)) {
        Icon(Icons.Filled.Fingerprint, null)
        Spacer(Modifier.width(8.dp))
        Text("Sign in with fingerprint", maxLines = 1)
    }
    Muted("As $email")
    if (problem.isNotBlank()) Text(problem, color = MaterialTheme.colorScheme.error, textAlign = TextAlign.Center)
}

/** After a password sign-in: "Sign in with your fingerprint next time?" Asked once per email; Settings can turn it on later. */
@Composable
private fun FingerprintOffer(vm: AppViewModel) {
    val context = LocalContext.current
    val offer by vm.fingerprintOffer.collectAsStateWithLifecycle()
    val saved by com.nmconnect.ui.common.FingerprintSignIn.savedEmail.collectAsStateWithLifecycle()
    val (email, password) = offer ?: return
    val fp = com.nmconnect.ui.common.FingerprintSignIn
    if (!fp.available(context) || saved.equals(email, ignoreCase = true) || fp.declined(email) || email.isBlank()) {
        androidx.compose.runtime.LaunchedEffect(offer) { vm.clearFingerprintOffer() }
        return
    }
    var problem by remember(offer) { mutableStateOf("") }
    androidx.compose.material3.AlertDialog(
        onDismissRequest = {},
        icon = { Icon(Icons.Filled.Fingerprint, null) },
        title = { Text("Sign in with your fingerprint next time?") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("No need to type your password: touch the fingerprint sensor to sign in as $email.")
                Muted(
                    "Turn this on only on your own phone. Anyone whose fingerprint is saved on this phone could then sign in as you." +
                        (if (saved != null) " It replaces the fingerprint sign-in for $saved." else ""),
                )
                if (problem.isNotBlank()) Text(problem, color = MaterialTheme.colorScheme.error)
            }
        },
        confirmButton = {
            TextButton(onClick = {
                context.findActivity()?.let { activity ->
                    fp.turnOn(activity, email, password) { result ->
                        when (result) {
                            null -> vm.clearFingerprintOffer()
                            "" -> Unit
                            else -> problem = result
                        }
                    }
                }
            }) { Text("Use fingerprint") }
        },
        dismissButton = { TextButton(onClick = { fp.decline(email); vm.clearFingerprintOffer() }) { Text("Not now") } },
    )
}

/** Settings: fingerprint sign-in on or off for the signed-in email. Turning it on asks for the password first. */
@Composable
private fun FingerprintCard(vm: AppViewModel) {
    val context = LocalContext.current
    val user by vm.user.collectAsStateWithLifecycle()
    val busy by vm.busy.collectAsStateWithLifecycle()
    val saved by com.nmconnect.ui.common.FingerprintSignIn.savedEmail.collectAsStateWithLifecycle()
    val email = user?.email.orEmpty()
    val fp = com.nmconnect.ui.common.FingerprintSignIn
    var asking by remember { mutableStateOf(false) }
    var password by remember { mutableStateOf("") }
    var problem by remember { mutableStateOf("") }
    InfoCard(highlight = saved != null) {
        when {
            email.isBlank() -> Muted("Fingerprint sign-in works with an email and password login.")
            !fp.available(context) -> {
                Text("Add a fingerprint to your phone first", fontWeight = FontWeight.SemiBold)
                Muted("Needs Android 10 or newer, with a fingerprint saved in the phone's Settings → Security.")
            }
            saved.equals(email, ignoreCase = true) -> {
                Text("On for $email ✓", fontWeight = FontWeight.SemiBold)
                Muted("Touch the fingerprint sensor on the sign-in page instead of typing your password.")
                TextButton(onClick = { fp.forget() }) { Text("Turn off") }
            }
            else -> {
                Text("Sign in with your fingerprint", fontWeight = FontWeight.SemiBold)
                Muted("No need to type your password each time. Turn this on only on your own phone: anyone whose fingerprint is saved on it could sign in as you.")
                if (saved != null) Muted("This phone has it on for $saved; turning it on here replaces that.")
                Button(onClick = { asking = true; password = ""; problem = "" }, enabled = !busy) { Text("Turn on") }
                if (problem.isNotBlank()) Text(problem, color = MaterialTheme.colorScheme.error)
            }
        }
    }
    if (asking) androidx.compose.material3.AlertDialog(
        onDismissRequest = { asking = false },
        title = { Text("Your password") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("Type your password once. It is kept on this phone, locked by your fingerprint.")
                PasswordField(password, { password = it }, "Password")
            }
        },
        confirmButton = {
            TextButton(enabled = !busy && password.isNotEmpty(), onClick = {
                val pw = password
                vm.checkPassword(pw) {
                    asking = false
                    password = ""
                    context.findActivity()?.let { activity ->
                        fp.turnOn(activity, email, pw) { result -> problem = result.orEmpty() }
                    }
                }
            }) { Text("Next") }
        },
        dismissButton = { TextButton(onClick = { asking = false; password = "" }) { Text("Cancel") } },
    )
}
