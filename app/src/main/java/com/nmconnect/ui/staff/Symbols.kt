package com.nmconnect.ui.staff

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Chat
import androidx.compose.material.icons.filled.Accessible
import androidx.compose.material.icons.filled.Apartment
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.PersonOff
import androidx.compose.material.icons.filled.Restore
import androidx.compose.material.icons.filled.Flag
import androidx.compose.material.icons.filled.Hotel
import androidx.compose.material.icons.filled.Info
import androidx.compose.material.icons.filled.MonitorHeart
import androidx.compose.material.icons.filled.PersonAdd
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material3.Badge
import androidx.compose.material3.BadgedBox
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.PlainTooltip
import androidx.compose.material3.Text
import androidx.compose.material3.TooltipBox
import androidx.compose.material3.TooltipDefaults
import androidx.compose.material3.rememberTooltipState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.nmconnect.data.Appointment
import com.nmconnect.data.Dates
import com.nmconnect.data.Mobility
import com.nmconnect.data.PatientSource
import com.nmconnect.data.Person

/*
 * Phone version of the web's symbols-first lists (web/src/ui.tsx Sym, Badge, IconButton, shortDate).
 * Every symbol has its meaning in a tooltip (long-press on a phone) and in the screen-reader label,
 * and each list that uses symbols has a "Key" the person can open.
 */

/** Colour of a symbol badge, same meaning as the web: bad = red, warn = amber, ok = green, info = theme. */
enum class SymTone { BAD, WARN, OK, INFO }

/** The symbols used across the staff lists, with the words they stand for. */
object Syms {
    val icu = Icons.Filled.MonitorHeart
    val ward = Icons.Filled.Apartment
    val priority = Icons.Filled.Flag
    val missing = Icons.Filled.Warning
    val wheelchair = Icons.Filled.Accessible
    val bed = Icons.Filled.Hotel
    val confirmed = Icons.Filled.Check
    val reception = Icons.Filled.PersonAdd
    /** The patient closed their app account (round 24). */
    val closed = Icons.Filled.PersonOff
    val reactivate = Icons.Filled.Restore
    val note = Icons.AutoMirrored.Filled.Chat
}

@Composable
private fun toneColors(tone: SymTone): Pair<Color, Color> {
    val s = MaterialTheme.colorScheme
    return when (tone) {
        SymTone.BAD -> s.errorContainer to s.error
        SymTone.WARN -> PlanColors.unplannedSoft to PlanColors.unplannedInk
        SymTone.OK -> PlanColors.plannedSoft to PlanColors.planned
        SymTone.INFO -> s.primary.copy(alpha = 0.14f) to s.primary
    }
}

/** Wraps [content] so a long-press shows [label] as a small tooltip (the phone version of the web's hover title). */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun Hint(label: String, content: @Composable () -> Unit) {
    TooltipBox(
        positionProvider = TooltipDefaults.rememberPlainTooltipPositionProvider(),
        tooltip = { PlainTooltip { Text(label) } },
        state = rememberTooltipState(),
        content = content,
    )
}

/** A small round coloured symbol, e.g. ICU, Ward, priority flag. Long-press shows its meaning. */
@Composable
fun SymBadge(icon: ImageVector, tone: SymTone, label: String, count: Int? = null) {
    val (bg, fg) = toneColors(tone)
    Hint(label) {
        Row(
            Modifier.padding(start = 4.dp).clip(RoundedCornerShape(50)).background(bg)
                .padding(horizontal = 5.dp, vertical = 2.dp).semantics { contentDescription = label },
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Icon(icon, null, tint = fg, modifier = Modifier.size(14.dp))
            if (count != null) Text("$count", style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.Bold, color = fg,
                modifier = Modifier.padding(start = 2.dp))
        }
    }
}

/**
 * A 48 dp touch target that shows only a symbol (with an optional count dot). The words are in the long-press
 * tooltip and the screen-reader label, like the web's IconButton.
 */
@Composable
fun SymButton(icon: ImageVector, label: String, count: Int = 0, enabled: Boolean = true, tint: Color? = null, onClick: () -> Unit) {
    Hint(label) {
        IconButton(onClick = onClick, enabled = enabled, modifier = Modifier.semantics { contentDescription = label }) {
            val c = tint ?: MaterialTheme.colorScheme.primary
            if (count > 0) BadgedBox(badge = { Badge { Text("$count") } }) { Icon(icon, null, tint = c) }
            else Icon(icon, null, tint = if (enabled) c else c.copy(alpha = 0.38f))
        }
    }
}

/** "Wed 16 Dec" (year only when it isn't this year): short enough to stay on one line. */
fun shortDate(ms: Long): String {
    val d = Dates.toLocalDate(ms)
    val pattern = if (d.year == Dates.today().year) "EEE d MMM" else "EEE d MMM yyyy"
    return d.format(java.time.format.DateTimeFormatter.ofPattern(pattern))
}

/** ICU / Ward, priority, wheelchair / bed-ridden, and missing details, as symbols. */
@Composable
fun PatientSymbols(a: Appointment, p: Person?, missing: Boolean = true) {
    when (a.source) {
        PatientSource.ICU -> SymBadge(Syms.icu, SymTone.BAD, "ICU patient")
        PatientSource.WARD -> SymBadge(Syms.ward, SymTone.WARN, "Ward patient")
        else -> {}
    }
    if (a.priorityReason.isNotBlank()) SymBadge(Syms.priority, SymTone.BAD, "Priority: ${a.priorityReason}")
    MobilitySymbol(p)
    if (missing) {
        val miss = missingDetails(a, p)
        if (miss.isNotEmpty()) SymBadge(Syms.missing, SymTone.WARN, "Missing: ${miss.joinToString()}", miss.size)
    }
}

@Composable
fun MobilitySymbol(p: Person?) {
    when (p?.mobility) {
        Mobility.WHEELCHAIR -> SymBadge(Syms.wheelchair, SymTone.WARN, "Wheelchair")
        Mobility.BEDRIDDEN -> SymBadge(Syms.bed, SymTone.BAD, "Bed-ridden")
        else -> {}
    }
}

/** One entry in a symbol key. */
data class KeyItem(val label: String, val icon: ImageVector? = null, val tone: SymTone = SymTone.INFO, val custom: (@Composable () -> Unit)? = null)

val patientKey = listOf(
    KeyItem("ICU", Syms.icu, SymTone.BAD), KeyItem("Ward", Syms.ward, SymTone.WARN), KeyItem("Priority", Syms.priority, SymTone.BAD),
    KeyItem("Wheelchair", Syms.wheelchair, SymTone.WARN), KeyItem("Bed-ridden", Syms.bed, SymTone.BAD),
)

/**
 * A folded "Key" line: tap it to see what each symbol means. Folded by default, so it costs one short line.
 * [help] is the longer how-to text that used to sit above the list on every visit.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun SymbolKey(items: List<KeyItem>, help: String? = null, title: String = "Key to symbols") {
    var open by rememberSaveable(title, help) { mutableStateOf(false) }
    Column(Modifier.fillMaxWidth()) {
        Row(
            Modifier.clip(RoundedCornerShape(50)).clickable { open = !open }.heightIn(min = 36.dp).padding(horizontal = 4.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Icon(Icons.Filled.Info, null, tint = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.size(16.dp))
            Text(" " + (if (help != null && items.isEmpty()) "How this works" else title) + if (open) " ▴" else " ▾",
                style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        AnimatedVisibility(open) {
            Column(Modifier.padding(start = 4.dp, bottom = 4.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                if (items.isNotEmpty()) FlowRow(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    items.forEach { k ->
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            when {
                                k.custom != null -> k.custom.invoke()
                                k.icon != null -> SymBadge(k.icon, k.tone, k.label)
                            }
                            Text(" ${k.label}", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                    }
                }
                if (items.isNotEmpty()) Text("Long-press any symbol to see what it means.", style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant)
                if (help != null) Text(help, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
    }
}

/**
 * One patient (or item) per line: optional coloured bar on the left, faint shade on every other line, a clear tint
 * and outline on the line you last opened, and ▸ / ▾ to open the details below it.
 */
@OptIn(androidx.compose.foundation.ExperimentalFoundationApi::class)
@Composable
fun ListLine(
    index: Int,
    open: Boolean,
    onToggle: (() -> Unit)?,
    stripe: Color? = null,
    selected: Boolean = open,
    trailing: @Composable RowScope.() -> Unit = {},
    details: (@Composable () -> Unit)? = null,
    onLongPress: (() -> Unit)? = null,
    line: @Composable RowScope.() -> Unit,
) {
    val shape = RoundedCornerShape(6.dp)
    val bg = if (selected) Modifier.clip(shape).background(SelectedShade()).border(2.dp, MaterialTheme.colorScheme.primary, shape)
    else Modifier.background(if (index % 2 == 1) ZebraShade() else Color.Transparent)
    val body = @Composable {
        Column(Modifier.fillMaxWidth()) {
            Row(Modifier.fillMaxWidth().heightIn(min = 48.dp), verticalAlignment = Alignment.CenterVertically) {
                Row(
                    Modifier.weight(1f).then(
                        when {
                            onLongPress != null -> Modifier.combinedClickable(onLongClick = onLongPress, onLongClickLabel = "Drag onto a day") { onToggle?.invoke() }
                            onToggle != null -> Modifier.clickable(onClick = onToggle)
                            else -> Modifier
                        },
                    ).heightIn(min = 48.dp)
                        .padding(vertical = 4.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    line()
                    if (onToggle != null && details != null) Text(if (open) " ▾" else " ▸", color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
                trailing()
            }
            if (open && details != null) Column(Modifier.padding(bottom = 8.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) { details() }
        }
    }
    Box(Modifier.fillMaxWidth().then(bg).padding(horizontal = 6.dp)) {
        if (stripe != null) PlanStripe(stripe) { body() } else body()
    }
    HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
}

/** Small coloured dot with a meaning on long-press (e.g. "not followed up"). */
@Composable
fun ToneDot(color: Color, label: String) {
    Hint(label) {
        Box(Modifier.padding(horizontal = 4.dp).size(10.dp).clip(CircleShape).background(color).semantics { contentDescription = label })
    }
}

/** A short main action at the end of a line ("Check in", "Confirm"): compact, but still a full touch target. */
@Composable
fun SmallAction(label: String, enabled: Boolean = true, outlined: Boolean = false, onClick: () -> Unit) {
    val pad = androidx.compose.foundation.layout.PaddingValues(horizontal = 12.dp, vertical = 0.dp)
    if (outlined) androidx.compose.material3.OutlinedButton(onClick = onClick, enabled = enabled, contentPadding = pad, modifier = Modifier.padding(start = 4.dp)) {
        Text(label, maxLines = 1)
    } else androidx.compose.material3.FilledTonalButton(onClick = onClick, enabled = enabled, contentPadding = pad, modifier = Modifier.padding(start = 4.dp)) {
        Text(label, maxLines = 1)
    }
}

/**
 * The buttons inside an opened line (Time, Move, Unplan, Requisition, Staff note, Fill details). They wrap onto
 * the next row as a whole when space runs out, so a label is never broken across lines ("Unpla / n").
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun ActionRow(content: @Composable () -> Unit) {
    FlowRow(
        Modifier.fillMaxWidth().padding(top = 6.dp),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalArrangement = Arrangement.spacedBy(6.dp),
    ) { content() }
}

/** One button in an [ActionRow]: outlined, single line, full touch height. `danger` = red text (Unplan). */
@Composable
fun RowAction(label: String, enabled: Boolean = true, primary: Boolean = false, danger: Boolean = false, onClick: () -> Unit) {
    val pad = androidx.compose.foundation.layout.PaddingValues(horizontal = 14.dp, vertical = 0.dp)
    val text: @Composable () -> Unit = { Text(label, maxLines = 1, softWrap = false) }
    if (primary) androidx.compose.material3.Button(onClick = onClick, enabled = enabled, contentPadding = pad) { text() }
    else androidx.compose.material3.OutlinedButton(
        onClick = onClick, enabled = enabled, contentPadding = pad,
        colors = if (danger) androidx.compose.material3.ButtonDefaults.outlinedButtonColors(contentColor = MaterialTheme.colorScheme.error)
        else androidx.compose.material3.ButtonDefaults.outlinedButtonColors(),
    ) { text() }
}

/** A short in-app question before a step the patient will hear about (web: ask()). */
@Composable
fun AskDialog(title: String, text: String?, ok: String, cancel: String = "Cancel", danger: Boolean = false, onOk: () -> Unit, onClose: () -> Unit) {
    androidx.compose.material3.AlertDialog(
        onDismissRequest = onClose,
        title = { Text(title) },
        text = text?.let { { Text(it) } },
        confirmButton = {
            androidx.compose.material3.Button(
                onClick = { onOk(); onClose() },
                colors = if (danger) androidx.compose.material3.ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.error)
                else androidx.compose.material3.ButtonDefaults.buttonColors(),
            ) { Text(ok) }
        },
        dismissButton = { androidx.compose.material3.TextButton(onClick = onClose) { Text(cancel) } },
    )
}
