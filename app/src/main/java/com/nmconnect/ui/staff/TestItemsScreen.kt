package com.nmconnect.ui.staff

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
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
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.nmconnect.data.AuditLog
import com.nmconnect.data.TestItem
import com.nmconnect.data.TestKind
import com.nmconnect.ui.AppViewModel
import com.nmconnect.ui.common.InfoCard
import com.nmconnect.ui.common.Muted
import com.nmconnect.ui.common.WrapChips
import com.nmconnect.ui.common.emptyState

/**
 * Admin: removes notices, patient questions, teleconsultations, follow-up questions, messages to all patients and
 * team board posts that were made while testing (round 23). Each delete asks first and is written in the access log.
 * The same as Settings, Remove test items on the web dashboard.
 */
@Composable
fun TestItemsScreen(vm: AppViewModel, padding: PaddingValues) {
    val user by vm.user.collectAsStateWithLifecycle()
    if (user?.admin != true) {
        LazyColumn(Modifier.padding(padding), contentPadding = PaddingValues(16.dp)) {
            item { InfoCard { Muted("Only an Admin can remove test items.") } }
        }
        return
    }
    var kindName by rememberSaveable { mutableStateOf(TestKind.NOTICE.name) }
    val kind = TestKind.valueOf(kindName)
    val flow = remember(kind) { vm.testItems(kind) }
    val rows by flow.collectAsStateWithLifecycle<List<TestItem>?>(initialValue = null)
    val busy by vm.busy.collectAsStateWithLifecycle()
    var asking by remember { mutableStateOf<TestItem?>(null) }

    LazyColumn(Modifier.padding(padding), contentPadding = PaddingValues(16.dp)) {
        item {
            Muted(
                "For items made while testing the apps. Each delete asks first, can't be undone, and is written in the " +
                    "access log. Real patients' items should stay.",
            )
            Spacer(Modifier.height(8.dp))
            WrapChips(TestKind.entries.toList(), kind, { it.title }) { kindName = it.name }
            Spacer(Modifier.height(8.dp))
        }
        if (rows == null) item { Muted("Loading…") }
        emptyState(
            rows != null && rows.orEmpty().isEmpty(),
            if (kind == TestKind.CONSULT) "Nothing here. Teleconsultations show here once the new database rules are published." else "Nothing here.",
        )
        items(rows.orEmpty(), key = { it.id }) { x ->
            InfoCard(Modifier.padding(bottom = 8.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        Text(x.title.ifBlank { "(no text)" }, fontWeight = FontWeight.SemiBold)
                        val about = listOf(x.who, if (x.at > 0) AuditLog.stamp(x.at) else "").filter { it.isNotBlank() }.joinToString(" · ")
                        if (about.isNotEmpty()) Muted(about)
                    }
                    Spacer(Modifier.width(8.dp))
                    OutlinedButton(
                        enabled = !busy, onClick = { asking = x },
                        colors = ButtonDefaults.outlinedButtonColors(contentColor = MaterialTheme.colorScheme.error),
                    ) { Text("Delete") }
                }
            }
        }
    }

    asking?.let { x ->
        AlertDialog(
            onDismissRequest = { asking = null },
            title = { Text("Delete this ${x.kind.one.lowercase()}?") },
            text = {
                Text("\"${x.title}\"" + (if (x.who.isNotBlank()) ", ${x.who}" else "") + ". ${x.kind.takes} This can't be undone.")
            },
            confirmButton = {
                Button(
                    enabled = !busy,
                    onClick = { vm.deleteTestItem(x) { asking = null } },
                    colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.error),
                ) { Text("Delete") }
            },
            dismissButton = { TextButton(onClick = { asking = null }) { Text("Keep") } },
        )
    }
}
