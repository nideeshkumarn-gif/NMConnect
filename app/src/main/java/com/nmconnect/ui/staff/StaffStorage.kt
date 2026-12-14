package com.nmconnect.ui.staff

import android.content.Context
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Checkbox
import androidx.compose.material3.FilterChip
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.nmconnect.data.ArchiveFiles
import com.nmconnect.data.ArchivedPdf
import com.nmconnect.data.Dates
import com.nmconnect.data.LocalFile
import com.nmconnect.data.Person
import com.nmconnect.data.Report
import com.nmconnect.data.StorageTally
import com.nmconnect.ui.AppViewModel
import com.nmconnect.ui.common.InfoCard
import com.nmconnect.ui.common.Muted
import com.nmconnect.ui.common.SectionTitle
import com.nmconnect.ui.common.emptyState
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.util.zip.ZipEntry
import java.util.zip.ZipInputStream
import java.util.zip.ZipOutputStream

/*
 * Storage and archive, the same steps as the web dashboard's page: see the space used, save old report PDFs into a
 * .zip, confirm it is safe, and only then free the space. Any staff member can send an archived report back;
 * only an Admin archives or changes the ages.
 */

/** A .zip that has been written and read back, waiting for the Admin to confirm before anything is removed. */
private data class Packed(val name: String, val items: List<ArchivedPdf>, val failed: List<String>)

/** Writes the chosen PDFs and index.csv to [target], then reads the file back to check every entry is complete. */
private suspend fun writeArchive(
    context: Context, target: Uri, reports: List<Report>, people: List<Person>,
    fetch: suspend (String) -> Result<LocalFile>, progress: (String) -> Unit,
): Packed = withContext(Dispatchers.IO) {
    val name = com.nmconnect.ui.common.displayName(context, target)
    val items = mutableListOf<ArchivedPdf>()
    val failed = mutableListOf<String>()
    val written = mutableMapOf<String, Long>()
    val index = mutableListOf(ArchiveFiles.INDEX_HEADER)
    context.contentResolver.openOutputStream(target, "wt")!!.use { out ->
        ZipOutputStream(out).use { zip ->
            fun put(entry: String, bytes: ByteArray) {
                zip.putNextEntry(ZipEntry(entry)); zip.write(bytes); zip.closeEntry()
                written[entry] = bytes.size.toLong()
            }
            reports.forEachIndexed { i, r ->
                progress("Fetching ${i + 1} of ${reports.size}…")
                val f = fetch(r.fileUrl).getOrNull()
                if (f == null) failed += r.patientName.ifBlank { r.id }
                else {
                    val entry = ArchiveFiles.entryName(r, f.name)
                    put(entry, f.bytes)
                    items += ArchivedPdf(r, f.bytes.size.toLong())
                    index += ArchiveFiles.indexRow(entry, r, people.firstOrNull { it.id.isNotEmpty() && it.id == r.personId })
                }
            }
            require(items.isNotEmpty()) { "None of the reports could be fetched. Please check the internet connection and try again." }
            put("index.csv", ArchiveFiles.csv(index).toByteArray(Charsets.UTF_8))
        }
    }
    progress("Checking the saved file…")
    val read = mutableMapOf<String, Long>()
    context.contentResolver.openInputStream(target)!!.use { input ->
        ZipInputStream(input).use { zip ->
            val buffer = ByteArray(64 * 1024)
            while (true) {
                val e = zip.nextEntry ?: break
                var size = 0L
                while (true) { val n = zip.read(buffer); if (n < 0) break; size += n }
                read[e.name] = size
            }
        }
    }
    require(read == written) { "The saved file is not complete. Nothing has been removed from the app; please try again." }
    Packed(name, items, failed)
}

@Composable
fun StorageScreen(vm: AppViewModel, padding: PaddingValues) {
    val user by vm.user.collectAsStateWithLifecycle()
    val tallies by vm.storage.collectAsStateWithLifecycle()
    val reports by vm.reports.collectAsStateWithLifecycle()
    val people by vm.people.collectAsStateWithLifecycle()
    val busy by vm.busy.collectAsStateWithLifecycle()
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val admin = user?.admin == true
    val tally = tallies.firstOrNull() ?: StorageTally()

    val candidates = tally.archiveReady(reports).sortedBy { it.readyAt }
    val asked = reports.filter { it.isArchived && it.reRequestedAt > 0 }.sortedBy { it.reRequestedAt }
    val archived = reports.filter { it.isArchived }.sortedByDescending { it.archivedAt }

    var tab by rememberSaveable { mutableStateOf(0) }
    var skip by remember { mutableStateOf(setOf<String>()) }
    var packed by remember { mutableStateOf<Packed?>(null) }
    var progress by remember { mutableStateOf("") }
    var error by remember { mutableStateOf("") }
    var saved by remember { mutableStateOf(false) }
    var confirmFree by remember { mutableStateOf(false) }
    var restoringId by rememberSaveable { mutableStateOf<String?>(null) }
    var seen by rememberSaveable(tally.archiveAfterDays) { mutableStateOf(tally.archiveAfterDays.toString()) }
    var unseen by rememberSaveable(tally.archiveUnopenedAfterDays) { mutableStateOf(tally.archiveUnopenedAfterDays.toString()) }
    val chosen = candidates.filter { it.id !in skip }

    LaunchedEffect(Unit) { vm.refreshStorage() }

    val saveZip = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("application/zip")) { target ->
        if (target == null) return@rememberLauncherForActivityResult
        val list = chosen
        scope.launch {
            error = ""
            saved = false
            progress = "Starting…"
            runCatching { writeArchive(context, target, list, people, vm.repo::fetchFile) { progress = it } }
                .onSuccess { packed = it }
                .onFailure { if (it is kotlinx.coroutines.CancellationException) throw it else error = it.message ?: "The archive could not be saved." }
            progress = ""
        }
    }
    val pickBack = rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { uri ->
        val r = reports.firstOrNull { it.id == restoringId }
        if (uri != null && r != null) vm.restoreReport(context, r, uri)
        restoringId = null
    }

    LazyColumn(Modifier.padding(padding), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        item {
            InfoCard {
                Text("Space used", style = MaterialTheme.typography.titleMedium)
                Text("${StorageTally.mb(tally.usedEstimate)} of 1 GB used (estimate) · ${(tally.share * 100).toInt()}%")
                LinearProgressIndicator(
                    progress = { tally.share.toFloat().coerceIn(0f, 1f) },
                    color = when {
                        tally.share >= StorageTally.DANGER_AT -> MaterialTheme.colorScheme.error
                        tally.share >= StorageTally.WARN_AT -> Color(0xFFE8A33D)
                        else -> MaterialTheme.colorScheme.secondary
                    },
                    modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp),
                )
                Muted("Report PDFs and uploads: ${StorageTally.mb(tally.filesEstimate)} (${tally.fileCount} files). Other records: about ${StorageTally.mb(tally.otherEstimate)}.")
                if (tally.archivedCount > 0) Muted("${tally.archivedCount} reports archived so far (${StorageTally.mb(tally.archivedBytes)} freed).")
                TextButton(enabled = !busy, onClick = { vm.recountStorage() }) { Text("Recount now") }
            }
        }

        if (asked.isNotEmpty()) {
            item { SectionTitle("Patients asking for an archived report (${asked.size})") }
            items(asked, key = { "asked" + it.id }) { r ->
                InfoCard(highlight = true) {
                    Text(r.patientName, fontWeight = FontWeight.SemiBold)
                    Muted("${r.title} · ready ${Dates.date(r.readyAt)} · in ${r.archivedIn.ifBlank { "an archive file" }}")
                    Muted("Unzip that file and choose the PDF whose name ends in (${r.id}).")
                    Button(enabled = !busy, onClick = { restoringId = r.id; pickBack.launch("*/*") }) { Text("Choose the file and send it back") }
                }
            }
        }

        item {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                FilterChip(tab == 0, { tab = 0 }, label = { Text("Ready to archive (${candidates.size})") })
                FilterChip(tab == 1, { tab = 1 }, label = { Text("Archived (${archived.size})") })
            }
        }
        if (tab == 0) {
            emptyState(candidates.isEmpty(), "No report PDFs are old enough to archive yet.")
            items(candidates, key = { "ready" + it.id }) { r ->
                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    if (admin) Checkbox(r.id !in skip, { on -> skip = if (on) skip - r.id else skip + r.id }, enabled = packed == null && progress.isEmpty())
                    androidx.compose.foundation.layout.Column(Modifier.weight(1f)) {
                        Text(r.patientName, fontWeight = FontWeight.SemiBold)
                        Muted("${r.title} · ready ${Dates.date(r.readyAt)} · " +
                            if (r.openedAt > 0) "opened" else if (r.collectedAt > 0) "hard copy collected" else "never opened")
                    }
                }
            }
            if (!admin) item { Muted("Only an Admin can archive reports. Any staff member can send one back when a patient asks.") }
            else if (candidates.isNotEmpty() || packed != null) item {
                InfoCard {
                    val p = packed
                    if (p == null) {
                        Text("Step 1. Save the archive", fontWeight = FontWeight.SemiBold)
                        Muted("One .zip with the chosen PDFs and a patient list. It holds patient details, so save it only where the department keeps its records.")
                        Button(enabled = !busy && progress.isEmpty() && chosen.isNotEmpty(), onClick = { saveZip.launch(ArchiveFiles.name()) }) {
                            Text("Save archive (${chosen.size})")
                        }
                    } else {
                        Text("Step 2. Free the space", fontWeight = FontWeight.SemiBold)
                        Muted("Saved and checked: ${p.name} (${p.items.size} report${if (p.items.size == 1) "" else "s"}). Copy it to the department computer and a backup drive.")
                        if (p.failed.isNotEmpty()) Text("Could not fetch, so these stay in the app: ${p.failed.joinToString()}.", color = MaterialTheme.colorScheme.error)
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Checkbox(saved, { saved = it })
                            Text("I have copied the file to the department computer and checked that it opens.", Modifier.weight(1f))
                        }
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            OutlinedButton(enabled = !busy, onClick = { packed = null }) { Text("Cancel, keep all") }
                            Button(enabled = !busy && saved, onClick = { confirmFree = true }) { Text("Free the space") }
                        }
                    }
                    if (progress.isNotEmpty()) Muted(progress)
                    if (error.isNotEmpty()) Text(error, color = MaterialTheme.colorScheme.error)
                }
            }
        } else {
            emptyState(archived.isEmpty(), "Nothing archived yet.")
            items(archived.take(300), key = { "old" + it.id }) { r ->
                InfoCard {
                    Text(r.patientName, fontWeight = FontWeight.SemiBold)
                    Muted("${r.title} · ready ${Dates.date(r.readyAt)} · archived ${Dates.date(r.archivedAt)}")
                    Muted(r.archivedIn)
                }
            }
        }

        item { SectionTitle("When reports can be archived") }
        item {
            InfoCard {
                val number = KeyboardOptions(keyboardType = KeyboardType.Number)
                OutlinedTextField(seen, { seen = it.filter(Char::isDigit).take(4) }, label = { Text("Days, if opened or collected") },
                    enabled = admin, keyboardOptions = number, singleLine = true, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(unseen, { unseen = it.filter(Char::isDigit).take(4) }, label = { Text("Days, if never opened") },
                    enabled = admin, keyboardOptions = number, singleLine = true, modifier = Modifier.fillMaxWidth())
                val s = seen.toIntOrNull() ?: 0
                val u = unseen.toIntOrNull() ?: 0
                if (admin) Button(
                    enabled = !busy && s >= 30 && u >= s && (s != tally.archiveAfterDays || u != tally.archiveUnopenedAfterDays),
                    onClick = { vm.saveArchiveDays(s, u) },
                ) { Text("Save") }
                Muted(if (admin) "At least 30 days. Nothing is ever removed by itself." else "Only an Admin can change these.")
            }
        }
    }

    val p = packed
    if (confirmFree && p != null) AlertDialog(
        onDismissRequest = { confirmFree = false },
        title = { Text("Remove ${p.items.size} report PDF${if (p.items.size == 1) "" else "s"} from the app?") },
        text = { Text("Patients keep the entry and can ask for it again. Only the archive file can bring them back.") },
        confirmButton = {
            Button(onClick = { confirmFree = false; vm.freeArchived(p.items, p.name) { packed = null; skip = emptySet() } }) { Text("Free the space") }
        },
        dismissButton = { TextButton(onClick = { confirmFree = false }) { Text("Cancel") } },
    )
}
