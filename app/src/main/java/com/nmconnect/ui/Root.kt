package com.nmconnect.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.Logout
import androidx.compose.material.icons.filled.Notifications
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
    when {
        role == null -> AuthScreen(vm)
        role != appAudience -> WrongAppScreen(vm, role)
        role == Role.PATIENT -> PatientApp(vm)
        else -> StaffApp(vm)
    }
}

/** Which kind of user this build is for: the patient app or the staff app (see productFlavors). */
val appAudience: Role = if (com.nmconnect.BuildConfig.AUDIENCE == "STAFF") Role.STAFF else Role.PATIENT

@Composable
private fun WrongAppScreen(vm: AppViewModel, role: Role) {
    Column(
        Modifier.fillMaxSize().padding(32.dp),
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

/** Shared frame for the patient and staff apps: top bar, bottom tabs, snackbar messages. */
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

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text(titles[route] ?: "NMConnect", style = MaterialTheme.typography.titleLarge) },
                colors = androidx.compose.material3.TopAppBarDefaults.topAppBarColors(containerColor = MaterialTheme.colorScheme.background),
                navigationIcon = {
                    if (!isTab) IconButton(onClick = { nav.popBackStack() }) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Back") }
                },
                actions = {
                    if (busy) CircularProgressIndicator(Modifier.padding(end = 8.dp).size(24.dp))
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
            if (isTab) NavigationBar(containerColor = MaterialTheme.colorScheme.surfaceContainer) {
                tabs.forEach { t ->
                    NavigationBarItem(
                        selected = route == t.route,
                        onClick = {
                            nav.navigate(t.route) {
                                popUpTo(tabs.first().route) { saveState = true }
                                launchSingleTop = true
                                restoreState = true
                            }
                        },
                        icon = { Icon(t.icon, null) },
                        label = { Text(t.label) },
                    )
                }
            }
        },
        snackbarHost = { SnackbarHost(snackbar) },
        content = content,
    )
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun AuthScreen(vm: AppViewModel) {
    var registering by rememberSaveable { mutableStateOf(false) }
    val loginAs = appAudience
    var name by rememberSaveable { mutableStateOf("") }
    var email by rememberSaveable { mutableStateOf(if (vm.repo.isDemo) (if (appAudience == Role.PATIENT) "patient@demo" else "staff@demo") else "") }
    var password by rememberSaveable { mutableStateOf("") }
    var phone by rememberSaveable { mutableStateOf("") }
    var hospitalId by rememberSaveable { mutableStateOf("") }
    var consent by rememberSaveable { mutableStateOf(false) }
    val busy by vm.busy.collectAsStateWithLifecycle()
    val message by vm.message.collectAsStateWithLifecycle()

    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).imePadding().padding(24.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Spacer(Modifier.height(24.dp))
        androidx.compose.foundation.Image(
            androidx.compose.ui.res.painterResource(com.nmconnect.R.drawable.illus_care), null, Modifier.size(132.dp),
        )
        Text(if (registering) "Let's get you started" else if (appAudience == Role.STAFF) "NMConnect Staff" else "Welcome, we're glad you're here",
            style = MaterialTheme.typography.headlineMedium, textAlign = TextAlign.Center)
        Text(
            if (registering) "It only takes a minute. Your details stay with our care team."
            else if (appAudience == Role.STAFF) "Department of Nuclear Medicine"
            else "Your Nuclear Medicine care team, right in your pocket. Appointments, reports and answers, all in one gentle place.",
            style = MaterialTheme.typography.bodyLarge, color = MaterialTheme.colorScheme.onSurfaceVariant, textAlign = TextAlign.Center,
        )
        Spacer(Modifier.height(4.dp))

        if (vm.repo.isDemo) {
            InfoCard(highlight = true) {
                Text("Just trying it out?", fontWeight = FontWeight.SemiBold)
                Muted("Sample data only, kept on this phone. Sign in as ${if (appAudience == Role.PATIENT) "patient@demo" else "staff@demo"} with any password. Do not enter real patient details.")
            }
        }

        if (!registering) {
            if (loginAs == Role.STAFF) Text("Staff sign in", style = MaterialTheme.typography.titleMedium)
        } else {
            OutlinedTextField(name, { name = it }, label = { Text("Your name") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
            OutlinedTextField(phone, { phone = it }, label = { Text("Mobile number") }, modifier = Modifier.fillMaxWidth(), singleLine = true,
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone))
            OutlinedTextField(hospitalId, { hospitalId = it }, label = { Text("Hospital ID / UHID (if you have one)") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
        }
        OutlinedTextField(email, { email = it }, label = { Text("Email") }, modifier = Modifier.fillMaxWidth(), singleLine = true,
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email))
        OutlinedTextField(password, { password = it }, label = { Text("Password") }, modifier = Modifier.fillMaxWidth(), singleLine = true,
            visualTransformation = PasswordVisualTransformation(), keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password))

        if (registering) {
            androidx.compose.foundation.layout.Row(verticalAlignment = Alignment.CenterVertically) {
                androidx.compose.material3.Checkbox(consent, { consent = it })
                Text("I'm happy for the care team to keep my appointments, reports and documents here, only to look after me.",
                    style = MaterialTheme.typography.bodySmall)
            }
            Button(
                onClick = { vm.register(name.trim(), email, password, phone.trim(), hospitalId.trim()) },
                enabled = !busy && consent && name.isNotBlank() && email.isNotBlank() && password.length >= 6,
                modifier = Modifier.fillMaxWidth(),
            ) { Text("Create my account") }
            TextButton(onClick = { registering = false }) { Text("I already have an account") }
        } else {
            Button(onClick = { vm.signIn(email, password) }, enabled = !busy && email.isNotBlank(), modifier = Modifier.fillMaxWidth()) {
                Text("Sign in")
            }
            if (loginAs == Role.PATIENT) TextButton(onClick = { registering = true }) { Text("New here? Create your account") }
            else Muted("Staff accounts are set up by the department administrator.")
        }
        message?.let { Text(it, color = MaterialTheme.colorScheme.error) }
    }
}

@Composable
fun NotificationsScreen(vm: AppViewModel, padding: PaddingValues) {
    val list by vm.notifications.collectAsStateWithLifecycle()
    androidx.compose.foundation.lazy.LazyColumn(
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
        modifier = Modifier.padding(padding),
    ) {
        emptyState(list.isEmpty(), "All quiet for now. We'll let you know when there's news.")
        items(list, key = { it.id }) { n ->
            InfoCard(highlight = !n.read, onClick = { if (!n.read) vm.markRead(n.id) }) {
                Text(n.title, fontWeight = FontWeight.SemiBold)
                Text(n.body, style = MaterialTheme.typography.bodyMedium)
                Muted(com.nmconnect.data.Dates.dateTime(n.createdAt))
            }
        }
    }
}
