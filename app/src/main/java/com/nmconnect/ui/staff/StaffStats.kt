package com.nmconnect.ui.staff

import android.content.Context
import android.content.Intent
import android.print.PrintAttributes
import android.print.PrintManager
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Print
import androidx.compose.material.icons.filled.Share
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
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
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.core.content.FileProvider
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.nmconnect.data.Dates
import com.nmconnect.data.Stats
import com.nmconnect.ui.AppViewModel
import com.nmconnect.ui.common.DateField
import com.nmconnect.ui.common.InfoCard
import com.nmconnect.ui.common.Muted
import com.nmconnect.ui.common.SectionTitle
import java.io.File
import java.time.LocalDate

/**
 * Statistics: the department's numbers for a period (today, week, month, custom), the same heads as the web page.
 * Numbers only; a doctor or Admin can tap a row with ▸ to see the patients behind it. Share CSV and Print carry
 * no names.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun StatisticsScreen(vm: AppViewModel, padding: PaddingValues) {
    val appts by vm.appointments.collectAsStateWithLifecycle()
    val reports by vm.reports.collectAsStateWithLifecycle()
    val allPeople by vm.people.collectAsStateWithLifecycle()
    val people = allPeople.filter { it.mergedInto.isBlank() }
    val requests by vm.requests.collectAsStateWithLifecycle()
    val slots by vm.openSlots.collectAsStateWithLifecycle()
    val followUps by vm.followUps.collectAsStateWithLifecycle()
    val fuRequests by vm.followUpRequests.collectAsStateWithLifecycle()
    val plans by vm.therapyPlans.collectAsStateWithLifecycle()
    val consults by vm.consults.collectAsStateWithLifecycle()
    val user by vm.user.collectAsStateWithLifecycle()
    val context = LocalContext.current

    var preset by rememberSaveable { mutableStateOf(Stats.Preset.MONTH) }
    var from by rememberSaveable { mutableStateOf(Stats.preset(Stats.Preset.MONTH).from.toEpochDay()) }
    var to by rememberSaveable { mutableStateOf(Dates.today().toEpochDay()) }
    val range = if (preset == Stats.Preset.CUSTOM) Stats.Range(LocalDate.ofEpochDay(minOf(from, to)), LocalDate.ofEpochDay(maxOf(from, to))) else Stats.preset(preset)
    val mine = consults.filter { it.doctorUid == user?.uid }
    val stats = remember(appts, reports, people, requests, slots, followUps, fuRequests, plans, mine, range) {
        Stats.compute(Stats.Input(appts, reports, people, requests, slots, followUps, fuRequests, plans, mine), range)
    }
    val may = Stats.canSeePatients(user)
    var drill by remember { mutableStateOf<Pair<String, List<Stats.DrillItem>>?>(null) }
    fun opener(title: String, items: List<Stats.DrillItem>): (() -> Unit)? = if (may && items.isNotEmpty()) ({ drill = title to items }) else null

    LazyColumn(Modifier.padding(padding), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        item {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text("Statistics", style = MaterialTheme.typography.titleLarge)
                    Muted(range.label)
                }
                SymButton(Icons.Filled.Share, "Share all the numbers as a CSV file (no patient names)") { shareCsv(context, Stats.fileName(range), Stats.csv(stats), "Send statistics") }
                SymButton(Icons.Filled.Print, "Print or save as PDF (no patient names)") { printHtml(context, Stats.html(stats, user?.name?.ifBlank { user?.email }.orEmpty()), "NMConnect statistics ${range.label}") }
            }
        }
        item {
            FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                Stats.Preset.entries.forEach { p -> FilterChip(preset == p, { preset = p }, label = { Text(p.label) }) }
            }
        }
        if (preset == Stats.Preset.CUSTOM) item {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                DateField("From", LocalDate.ofEpochDay(from), { from = it.toEpochDay() }, Modifier.weight(1f))
                DateField("To", LocalDate.ofEpochDay(to), { to = it.toEpochDay() }, Modifier.weight(1f))
            }
        }
        item { Muted(if (may) "Numbers only. Tap a row with ▸ to see the patients behind it." else "Numbers only, no patient names. Doctors and Admins can open a row to see the patients.") }
        item {
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp), maxItemsInEachRow = 3) {
                stats.tiles.forEach { t -> SmallTile(t, Modifier.weight(1f), opener(t.label, t.items)) }
            }
        }
        item { InfoCard { DayChart(stats) } }
        items(stats.tables, key = { it.id }) { t ->
            InfoCard {
                SectionTitle(t.title)
                StatTableView(t) { r -> opener("${t.title}: ${r.label}", r.items) }
                if (t.note.isNotBlank()) Muted(t.note)
            }
        }
    }

    drill?.let { (title, list) ->
        AlertDialog(
            onDismissRequest = { drill = null },
            title = { Text(title, style = MaterialTheme.typography.titleMedium) },
            text = {
                LazyColumn(Modifier.heightIn(max = 460.dp)) {
                    item { Muted("${list.size} · ${range.label}") }
                    items(list.sortedBy { it.whenMs }) { i ->
                        Column(Modifier.fillMaxWidth().padding(vertical = 4.dp)) {
                            Row { Text(i.name, fontWeight = FontWeight.SemiBold, modifier = Modifier.weight(1f), maxLines = 1, overflow = TextOverflow.Ellipsis); Text(i.hid, style = MaterialTheme.typography.labelMedium) }
                            Muted("${i.what} · ${if (i.whenMs > 0) shortDate(i.whenMs) else ""}")
                        }
                    }
                }
            },
            confirmButton = { TextButton(onClick = { drill = null }) { Text("Close") } },
            dismissButton = {
                TextButton(onClick = {
                    shareCsv(context, Stats.fileName(range).replace("statistics", "statistics-" + title.replace(Regex("[^A-Za-z0-9]+"), "-")),
                        Stats.drillCsv("$title, ${range.label}", list), "Send list")
                    vm.repo.audit("EXPORT_LIST", detail = "Statistics: $title, ${range.label} (${list.size})")
                }) { Text("Share with names") }
            },
        )
    }
}

@Composable
private fun SmallTile(t: Stats.StatTile, modifier: Modifier, onClick: (() -> Unit)?) {
    Column(
        modifier.clip(RoundedCornerShape(12.dp)).background(MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.55f))
            .then(if (onClick != null) Modifier.clickable(onClick = onClick) else Modifier).padding(horizontal = 10.dp, vertical = 8.dp),
    ) {
        Text(t.value, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
        Text(t.label, style = MaterialTheme.typography.labelMedium, maxLines = 2)
        if (t.sub.isNotBlank()) Text(t.sub, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 2)
    }
}

/** One dense table: label, then the numbers right-aligned. Rows with ▸ open the patients (doctors and Admins). */
@Composable
private fun StatTableView(t: Stats.StatTable, open: (Stats.StatRow) -> (() -> Unit)?) {
    val numW = 54.dp
    val scroll = rememberScrollState()
    val wide = t.columns.size > 3
    Column(if (wide) Modifier.horizontalScroll(scroll) else Modifier.fillMaxWidth()) {
        val rowMod = if (wide) Modifier.width(150.dp + numW * t.columns.size) else Modifier.fillMaxWidth()
        Row(rowMod.padding(vertical = 2.dp), verticalAlignment = Alignment.Bottom) {
            Spacer(Modifier.weight(1f))
            t.columns.forEach { c -> Text(c, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant, textAlign = TextAlign.End, modifier = Modifier.width(numW)) }
        }
        if (t.rows.isEmpty()) Muted("Nothing in this period.")
        t.rows.forEachIndexed { i, r ->
            val click = open(r)
            val total = r.label == "All" || r.label == "All scans"
            Row(
                rowMod.background(if (i % 2 == 1) ZebraShade() else Color.Transparent)
                    .then(if (click != null) Modifier.clickable(onClick = click) else Modifier).heightIn(min = 34.dp).padding(vertical = 4.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    r.label + if (click != null) " ▸" else "", modifier = Modifier.weight(1f).padding(start = if (r.level > 0) 14.dp else 4.dp),
                    style = MaterialTheme.typography.bodyMedium, fontWeight = if (total) FontWeight.Bold else FontWeight.Normal,
                    color = if (r.level > 0) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.onSurface, maxLines = 2, overflow = TextOverflow.Ellipsis,
                )
                r.values.forEach { v -> Text(v, textAlign = TextAlign.End, modifier = Modifier.width(numW), style = MaterialTheme.typography.bodyMedium, fontWeight = if (total) FontWeight.Bold else FontWeight.Normal) }
            }
        }
    }
}

/** Visits done per day (per month for long periods): PET, gamma and therapy / OPD stacked. Tables below hold the numbers. */
@Composable
private fun DayChart(s: Stats.Result) {
    val other = MaterialTheme.colorScheme.outline
    val max = maxOf(1, s.bars.maxOfOrNull { it.total } ?: 0)
    Text("Visits done per ${if (s.byMonth) "month" else "day"}", style = MaterialTheme.typography.titleSmall)
    Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
        listOf("PET" to PlanColors.pet, "Gamma" to PlanColors.gamma, "Therapy & OPD" to other).forEach { (l, c) ->
            Row(verticalAlignment = Alignment.CenterVertically) { Box(Modifier.size(10.dp).clip(RoundedCornerShape(3.dp)).background(c)); Text(" $l", style = MaterialTheme.typography.labelSmall) }
        }
    }
    if (s.bars.isEmpty()) { Muted("No working days in this period."); return }
    val every = (s.bars.size + 5) / 6
    Text("$max", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
    Row(Modifier.fillMaxWidth().height(110.dp), horizontalArrangement = Arrangement.spacedBy(2.dp), verticalAlignment = Alignment.Bottom) {
        s.bars.forEach { b ->
            Column(
                Modifier.weight(1f).fillMaxHeight(b.total.toFloat() / max).semantics { contentDescription = "${b.label}: ${b.total} done, ${b.pet} PET, ${b.gamma} gamma" },
                verticalArrangement = Arrangement.spacedBy(1.dp),
            ) {
                if (b.other > 0) Box(Modifier.fillMaxWidth().weight(b.other.toFloat()).background(other))
                if (b.gamma > 0) Box(Modifier.fillMaxWidth().weight(b.gamma.toFloat()).background(PlanColors.gamma))
                if (b.pet > 0) Box(Modifier.fillMaxWidth().weight(b.pet.toFloat()).background(PlanColors.pet))
            }
        }
    }
    // One label spans the group of bars it starts, so it has room; a short last group goes unlabelled.
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(2.dp)) {
        s.bars.chunked(every).forEach { group ->
            Box(Modifier.weight(group.size.toFloat())) {
                if (group.size == every) Text(group.first().label, style = MaterialTheme.typography.labelSmall, maxLines = 1, softWrap = false)
            }
        }
    }
}

private fun shareCsv(context: Context, name: String, text: String, chooser: String) {
    val dir = File(context.cacheDir, "shared").apply { mkdirs() }
    val file = File(dir, name).apply { writeText(text, Charsets.UTF_8) }
    val uri = FileProvider.getUriForFile(context, context.packageName + ".files", file)
    val send = Intent(Intent.ACTION_SEND).setType("text/csv").putExtra(Intent.EXTRA_STREAM, uri)
        .putExtra(Intent.EXTRA_SUBJECT, name.removeSuffix(".csv")).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
    context.startActivity(Intent.createChooser(send, chooser).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
}

/** Android's own print sheet (any printer, or Save as PDF). */
private var printing: WebView? = null

private fun printHtml(context: Context, html: String, job: String) {
    // Kept until the print sheet has the page, or the WebView could be freed before it renders.
    val web = WebView(context).also { printing = it }
    web.webViewClient = object : WebViewClient() {
        override fun onPageFinished(view: WebView, url: String?) {
            val pm = context.getSystemService(Context.PRINT_SERVICE) as PrintManager
            pm.print(job, view.createPrintDocumentAdapter(job), PrintAttributes.Builder().setMediaSize(PrintAttributes.MediaSize.ISO_A4).build())
            printing = null
        }
    }
    web.loadDataWithBaseURL(null, html, "text/html", "UTF-8", null)
}
