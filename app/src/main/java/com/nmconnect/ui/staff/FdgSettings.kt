package com.nmconnect.ui.staff

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.nmconnect.data.Dates
import com.nmconnect.data.FdgSuggest
import com.nmconnect.data.ServiceType
import com.nmconnect.ui.AppViewModel
import com.nmconnect.ui.common.InfoCard
import com.nmconnect.ui.common.Muted
import com.nmconnect.ui.common.SectionTitle
import com.nmconnect.ui.common.WrapChips
import java.time.LocalTime

/** The FDG planning rules in force: Settings → FDG planning, or the defaults (3 OPD + 3 ward/ICU, 8:30 AM...). */
@Composable
fun rememberFdgRules(vm: AppViewModel): FdgSuggest.Rules {
    val saved by vm.fdgSettings.collectAsStateWithLifecycle()
    val scanDays by vm.scanDays.collectAsStateWithLifecycle()
    val fdg = scanDays.firstOrNull { it.type == ServiceType.PET_CT_FDG }
    return remember(saved, fdg) { FdgSuggest.rulesFrom(saved.firstOrNull(), fdg) }
}

/**
 * Manage → FDG planning (round 18), same as the web dashboard's Settings → FDG planning. Everyone on the staff can
 * see the numbers; only an Admin can change them. Each change is written to the access log.
 */
@Composable
fun FdgSettingsScreen(vm: AppViewModel, padding: PaddingValues) {
    val me by vm.user.collectAsStateWithLifecycle()
    val busy by vm.busy.collectAsStateWithLifecycle()
    val saved by vm.fdgSettings.collectAsStateWithLifecycle()
    val rules = rememberFdgRules(vm)
    val admin = me?.admin == true
    // Typed values, so a box can be empty while typing; checked and kept in range on Save.
    var draft by remember(rules) { mutableStateOf(rules.toMap().mapValues { it.value.toString() }) }
    var confirm by remember { mutableStateOf(false) }
    fun next() = FdgSuggest.rulesFrom(draft.mapValues { (k, v) -> if (k == "icuFirst" || k == "spillOver") v == "true" else v })
    val changes = FdgSuggest.describeChanges(rules, next())
    val doc = saved.firstOrNull()

    @Composable
    fun num(key: String, label: String) = OutlinedTextField(
        draft[key].orEmpty(), { v -> draft = draft + (key to v.filter { it.isDigit() }.take(3)) },
        label = { Text(label) }, singleLine = true, enabled = admin, modifier = Modifier.fillMaxWidth(),
        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
    )

    @Composable
    fun toggle(key: String, label: String) = Row(verticalAlignment = Alignment.CenterVertically) {
        Text(label, Modifier.weight(1f))
        Switch(draft[key] == "true", { draft = draft + (key to it.toString()) }, enabled = admin)
    }

    LazyColumn(Modifier.padding(padding), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        item {
            InfoCard {
                Muted("The numbers used for the suggested FDG PET-CT dates. Suggestions change straight away; dates already booked stay as they are. " +
                    if (admin) "Each change is written to the access log." else "Only an Admin can change these.")
                val by = doc?.get("updatedByName") as? String
                val at = (doc?.get("updatedAt") as? Number)?.toLong() ?: 0L
                Muted(if (doc == null) "Using the default values." else "Last changed by ${by?.ifBlank { null } ?: "an Admin"}" + if (at > 0) " on ${Dates.dateTime(at)}." else ".")
            }
        }
        item {
            InfoCard {
                SectionTitle("Places per FDG day")
                num("opdPerDay", "OPD patients")
                num("wardPerDay", "Ward / ICU patients")
                Muted("${next().opdPerDay + next().wardPerDay} a day in all; the FDG calendar shows this as the day's limit.")
                Text("Reporting time for everyone")
                val times = (0..24).map { LocalTime.of(6, 0).plusMinutes(15L * it) }
                WrapChips(times, LocalTime.parse(next().reportTime), { Dates.slotLabel(it) }) { t ->
                    if (admin) draft = draft + ("reportTime" to "%02d:%02d".format(t.hour, t.minute))
                }
                Muted("Staff can still pick another time for one patient.")
            }
        }
        item {
            InfoCard {
                SectionTitle("Who goes first")
                toggle("icuFirst", "ICU before ward, whatever the points")
                Muted("Within each pool, more points go first. Points are added up from:")
                num("fresh", "Fresh case"); num("recurrence", "Recurrence"); num("interim", "Interim response")
                num("followUp", "Follow-up"); num("notSet", "Category not set"); num("urgent", "Urgent (reason given)")
                num("perWaitDay", "Each day waiting"); num("maxWaitPoints", "Most points for waiting")
                num("dischargeSoon", "Ward/ICU going home soon"); num("dischargeSoonDays", "\"Soon\" means within (days)")
            }
        }
        item {
            InfoCard {
                SectionTitle("Sharing unused places")
                toggle("spillOver", "Places one pool hasn't used may go to the other")
                if (draft["spillOver"] == "true") num("spillDaysBefore", "From how many days before the scan (1 = the day before)")
                SectionTitle("Other")
                num("horizonDays", "Look for a free day up to (days ahead)")
                Muted("FDG days and extra or closed days are set in the planning calendar; holidays on Manage. Discharge date, \"not before\" and days a patient can't come are set per patient with Limits.")
            }
        }
        if (admin) item {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                Button(onClick = { confirm = true }, enabled = !busy && (changes.isNotEmpty() || doc == null)) { Text("Save") }
                if (changes.isNotEmpty()) OutlinedButton(onClick = { draft = rules.toMap().mapValues { it.value.toString() } }) { Text("Undo") }
                TextButton(onClick = { draft = FdgSuggest.Rules().toMap().mapValues { it.value.toString() } }) { Text("Reset to defaults") }
            }
            if (changes.isNotEmpty()) Muted("Not saved yet: $changes.")
        }
    }
    if (confirm) AlertDialog(
        onDismissRequest = { confirm = false },
        title = { Text("Save FDG planning settings?") },
        text = { Text(changes.ifEmpty { "Saves the default values" } + ". Suggested dates change straight away for everyone. Dates already booked stay as they are.") },
        confirmButton = { Button(onClick = { confirm = false; vm.saveFdgSettings(rules, next()) }) { Text("Save") } },
        dismissButton = { TextButton(onClick = { confirm = false }) { Text("Cancel") } },
    )
}
