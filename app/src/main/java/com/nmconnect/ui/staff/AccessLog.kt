package com.nmconnect.ui.staff

import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.nmconnect.data.AuditEntry
import com.nmconnect.data.AuditLog
import com.nmconnect.ui.AppViewModel
import com.nmconnect.ui.common.InfoCard
import com.nmconnect.ui.common.Muted
import com.nmconnect.ui.common.emptyState

/**
 * Admin: the access log in the Staff app, the same as on the web dashboard. Who opened a patient's file, took a list
 * out of the app, added a patient, gave, moved, took off or cancelled an appointment, checked a patient in or answered
 * a request, with the date and time. Nobody can change or delete an entry.
 */
@Composable
fun AccessLogScreen(vm: AppViewModel, padding: PaddingValues) {
    val user by vm.user.collectAsStateWithLifecycle()
    if (user?.admin != true) {
        LazyColumn(Modifier.padding(padding), contentPadding = PaddingValues(16.dp)) {
            item { InfoCard { Muted("Only an Admin can read the access log.") } }
        }
        return
    }
    val flow = remember { vm.auditLog(200) }
    val rows by flow.collectAsStateWithLifecycle<List<AuditEntry>?>(initialValue = null)
    val patients by vm.patients.collectAsStateWithLifecycle()
    var search by rememberSaveable { mutableStateOf("") }
    val nameOf = { uid: String -> if (uid.isBlank()) "" else patients.firstOrNull { it.uid == uid }?.name.orEmpty() }
    val shown = rows.orEmpty().filter { e ->
        search.isBlank() || listOf(e.byName, AuditLog.label(e.action), e.detail, e.fileName, nameOf(e.patientId))
            .any { it.contains(search.trim(), ignoreCase = true) }
    }

    LazyColumn(Modifier.padding(padding), contentPadding = PaddingValues(16.dp)) {
        item {
            Muted(
                "The latest 200 entries, newest first: who opened a patient's file, added a patient, gave an appointment, " +
                    "changed its date or time, took it off its date, cancelled it, checked a patient in or answered a request. " +
                    "Entries can't be changed or deleted.",
            )
            OutlinedTextField(
                value = search, onValueChange = { search = it }, singleLine = true,
                label = { Text("Search a name or what was done") },
                modifier = Modifier.fillMaxWidth().padding(top = 8.dp),
            )
            Spacer(Modifier.height(8.dp))
        }
        if (rows == null) item { Muted("Loading…") }
        emptyState(rows != null && shown.isEmpty(), if (search.isBlank()) "Nothing yet. If this stays empty, the new database rules may still need publishing." else "Nothing matches \"${search.trim()}\".")
        items(shown, key = { it.id }) { e -> AccessLogRow(e, nameOf(e.patientId)) }
    }
}

@Composable
private fun AccessLogRow(e: AuditEntry, patient: String) {
    InfoCard(Modifier.padding(bottom = 8.dp)) {
        Text(AuditLog.label(e.action), fontWeight = FontWeight.SemiBold)
        Text(
            "${e.byName.ifBlank { "Someone on the staff" }} · ${if (e.at > 0) AuditLog.stamp(e.at) else "just now"}",
            style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        val what = listOf(
            if (patient.isNotBlank() && !e.detail.startsWith(patient)) "Patient: $patient" else "",
            e.fileName.ifBlank { e.detail },
        ).filter { it.isNotBlank() }
        what.forEach { Text(it, style = MaterialTheme.typography.bodyMedium) }
    }
}
