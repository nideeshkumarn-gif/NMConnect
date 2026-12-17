package com.nmconnect.ui.common

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.OpenableColumns
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.clickable
import androidx.compose.foundation.border
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.horizontalScroll
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.DatePicker
import androidx.compose.material3.DatePickerDialog
import androidx.compose.material3.SelectableDates
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.unit.sp
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.draw.clip
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Shapes
import androidx.compose.material3.Surface
import androidx.compose.material3.Typography
import com.nmconnect.data.AppointmentStatus
import com.nmconnect.data.Dates
import java.time.LocalDate

// Warm, gentle palette: terracotta and peach with sage and cream, so the app feels
// like a caring person rather than a hospital corridor.
object Warm {
    val Terracotta = Color(0xFFB5543C)
    val Peach = Color(0xFFFFE3D6)
    val Cream = Color(0xFFFFF8F2)
    val Sand = Color(0xFFF6E9DD)
    val Sage = Color(0xFF5E8466)
    val SageLight = Color(0xFFDDEBDD)
    val Honey = Color(0xFFE8A33D)
    val HoneyLight = Color(0xFFFFEFCC)
    val Rose = Color(0xFFB4505A)
    val RoseLight = Color(0xFFFBE1E2)
    val Cocoa = Color(0xFF3D2A22)
}

@Composable
fun SectionTitle(text: String, modifier: Modifier = Modifier) {
    Text(tr(text), style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold, modifier = modifier.padding(top = 12.dp, bottom = 4.dp))
}

@Composable
fun InfoCard(modifier: Modifier = Modifier, highlight: Boolean = false, onClick: (() -> Unit)? = null, content: @Composable ColumnScope.() -> Unit) {
    val scheme = MaterialTheme.colorScheme
    val colors = if (highlight) CardDefaults.cardColors(containerColor = androidx.compose.ui.graphics.lerp(scheme.surfaceContainerLowest, scheme.primaryContainer, 0.7f))
    else CardDefaults.cardColors(containerColor = scheme.surfaceContainerLowest)
    val border = androidx.compose.foundation.BorderStroke(1.dp, if (highlight) scheme.primary.copy(alpha = 0.25f) else scheme.outlineVariant)
    val elevation = CardDefaults.cardElevation(defaultElevation = 0.dp)
    val inner: @Composable ColumnScope.() -> Unit = { Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp), content = content) }
    if (onClick != null) Card(onClick = onClick, modifier = modifier.fillMaxWidth(), colors = colors, border = border, elevation = elevation, content = inner)
    else Card(modifier = modifier.fillMaxWidth(), colors = colors, border = border, elevation = elevation, content = inner)
}

@Composable
fun StatusChip(status: AppointmentStatus, forPatient: Boolean = false) {
    val (bg, fg) = when (status) {
        AppointmentStatus.CONFIRMED, AppointmentStatus.CHECKED_IN -> Color(0xFFE3F4EA) to Color(0xFF1E6B43)
        AppointmentStatus.REPORT_READY, AppointmentStatus.COMPLETED -> Color(0xFFE4EEFB) to Color(0xFF1F4E8C)
        AppointmentStatus.CANCELLED, AppointmentStatus.NO_SHOW -> Color(0xFFFCE8E6) to Color(0xFF9B2C22)
        AppointmentStatus.REQUESTED -> Color(0xFFFDF3DC) to Color(0xFF7A5212)
    }
    Surface(color = bg, contentColor = fg, shape = RoundedCornerShape(50)) {
        Text(
            if (forPatient) status.patientLabel else status.label,
            style = MaterialTheme.typography.labelMedium,
            modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
        )
    }
}

@Composable
fun Muted(text: String) {
    Text(tr(text), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
}

fun LazyListScope.emptyState(show: Boolean, text: String) {
    if (show) item {
        Text(text, modifier = Modifier.fillMaxWidth().padding(24.dp), color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.bodyLarge, textAlign = TextAlign.Center)
    }
}

@Composable
fun Bullets(items: List<String>) {
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        items.forEach { line ->
            Row {
                Box(Modifier.padding(top = 8.dp, end = 12.dp).size(7.dp).clip(CircleShape).background(MaterialTheme.colorScheme.secondary))
                Text(tr(line), style = MaterialTheme.typography.bodyMedium)
            }
        }
    }
}

/**
 * Put inside a dialog that has a text box: the dialog then fits in the space above the keyboard (its list or form
 * scrolls) instead of the keyboard covering the lower half of it.
 */
@Composable
fun DialogFitsKeyboard() {
    val view = androidx.compose.ui.platform.LocalView.current
    androidx.compose.runtime.DisposableEffect(view) {
        (view.parent as? androidx.compose.ui.window.DialogWindowProvider)?.window
            ?.setSoftInputMode(android.view.WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE)
        onDispose { }
    }
}

/** A button that opens the Material date picker and reports the chosen local date. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun DateField(
    label: String,
    value: LocalDate?,
    onPick: (LocalDate) -> Unit,
    modifier: Modifier = Modifier,
    selectable: ((LocalDate) -> Boolean)? = null,
) {
    var open by remember { mutableStateOf(false) }
    OutlinedButton(onClick = { open = true }, modifier = modifier.fillMaxWidth()) {
        Text(if (value == null) label else "$label: ${Dates.pickedDay(value)}")
    }
    if (open) {
        val state = remember {
            androidx.compose.material3.DatePickerState(
                // Day first whatever the phone's language: typing a date (the pencil in the picker) is DD/MM/YYYY.
                locale = Dates.dayFirstLocale,
                // Opens on the date already chosen.
                initialSelectedDateMillis = value?.atStartOfDay(java.time.ZoneOffset.UTC)?.toInstant()?.toEpochMilli(),
                selectableDates = object : SelectableDates {
                    override fun isSelectableDate(utcTimeMillis: Long): Boolean =
                        selectable?.invoke(Dates.fromPickerUtc(utcTimeMillis)) ?: true
                },
            )
        }
        DatePickerDialog(
            onDismissRequest = { open = false },
            confirmButton = {
                TextButton(onClick = {
                    state.selectedDateMillis?.let { onPick(Dates.fromPickerUtc(it)) }
                    open = false
                }) { Text("OK") }
            },
            dismissButton = { TextButton(onClick = { open = false }) { Text("Cancel") } },
        ) { DatePicker(state = state) }
    }
}

/**
 * Single-choice chips that wrap onto the next line, so no chip is ever cut off at the edge of the
 * screen (the old scrolling row hid the last chip on narrow phones and with large font sizes).
 */
@OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class)
@Composable
fun <T> ChoiceChips(options: List<T>, selected: T?, label: (T) -> String, onSelect: (T) -> Unit) {
    androidx.compose.foundation.layout.FlowRow(
        Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        options.forEach { o ->
            FilterChip(selected = o == selected, onClick = { onSelect(o) }, label = { Text(label(o)) })
        }
    }
}

fun displayName(context: Context, uri: Uri): String {
    context.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { c ->
        if (c.moveToFirst()) return c.getString(0)
    }
    return uri.lastPathSegment ?: "file"
}

fun openUrl(context: Context, url: String) {
    runCatching { context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
}

private const val HEART = "M54,60C54,60 40,51 40,43C40,38.5 43.5,35.5 47.5,35.5C50.5,35.5 53,37.5 54,39.5C55,37.5 57.5,35.5 60.5,35.5C64.5,35.5 68,38.5 68,43C68,51 54,60 54,60Z"
private const val LEFT_HAND = "M28,56C30,54 34,54 36,56L46,66C49,69 52,70 54,70L54,76C48,76 43,74 38,70L28,61C26.5,59.5 26.5,57.5 28,56Z"
private const val RIGHT_HAND = "M80,56C78,54 74,54 72,56L62,66C59,69 56,70 54,70L54,76C60,76 65,74 70,70L80,61C81.5,59.5 81.5,57.5 80,56Z"

/** The caring-hands-and-heart mark, drawn in the current theme's colours. */
@Composable
fun CareIllustration(modifier: Modifier = Modifier) {
    val scheme = MaterialTheme.colorScheme
    val paths = remember {
        listOf(HEART, LEFT_HAND, RIGHT_HAND).map {
            androidx.compose.ui.graphics.vector.PathParser().parsePathString(it).toPath()
        }
    }
    androidx.compose.foundation.Canvas(modifier) {
        val k = size.minDimension / 108f
        drawCircle(scheme.primaryContainer, radius = 50f * k, center = androidx.compose.ui.geometry.Offset(54f * k, 54f * k))
        scale(k, pivot = androidx.compose.ui.geometry.Offset.Zero) {
            drawPath(paths[1], scheme.primary.copy(alpha = 0.45f))
            drawPath(paths[2], scheme.primary.copy(alpha = 0.45f))
            drawPath(paths[0], scheme.primary)
            listOf(Triple(41f, 30f, 2f), Triple(69.5f, 27.5f, 2.5f), Triple(54f, 28f, 1.5f)).forEach { (x, y, r) ->
                drawCircle(Warm.Honey, radius = r, center = androidx.compose.ui.geometry.Offset(x, y))
            }
        }
    }
}

/** A vertical list of choices with radio buttons: clearer than a row of chips. */
@Composable
fun <T> OptionList(options: List<T>, selected: T?, label: (T) -> String, sub: (T) -> String? = { null }, onSelect: (T) -> Unit) {
    Card(
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceContainerLowest),
        border = androidx.compose.foundation.BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
        modifier = Modifier.fillMaxWidth(),
    ) {
        options.forEachIndexed { i, o ->
            if (i > 0) androidx.compose.material3.HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
            Row(
                Modifier.fillMaxWidth().clickable { onSelect(o) }.padding(horizontal = 8.dp, vertical = 4.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                androidx.compose.material3.RadioButton(selected = o == selected, onClick = { onSelect(o) })
                Column(Modifier.weight(1f).padding(vertical = 6.dp)) {
                    Text(label(o), style = MaterialTheme.typography.bodyLarge, fontWeight = if (o == selected) FontWeight.SemiBold else FontWeight.Normal)
                    sub(o)?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant) }
                }
            }
        }
    }
}

/** Wrapping chips (for short items such as time slots). */
@OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class)
@Composable
fun <T> WrapChips(options: List<T>, selected: T?, label: (T) -> String, onSelect: (T) -> Unit) {
    androidx.compose.foundation.layout.FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        options.forEach { o -> FilterChip(selected = o == selected, onClick = { onSelect(o) }, label = { Text(label(o)) }) }
    }
}

/**
 * Reporting time: the usual times as chips, plus "Other time…", which opens a clock where any time can be set
 * (typed in, or picked on the dial). A time picked that way shows as "Other: 1:15 PM" and stays selected.
 */
@OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class)
@Composable
fun TimeChoice(selected: java.time.LocalTime?, slots: List<java.time.LocalTime> = Dates.slots, onSelect: (java.time.LocalTime) -> Unit) {
    var open by remember { mutableStateOf(false) }
    val custom = selected?.takeIf { it !in slots }
    androidx.compose.foundation.layout.FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        slots.forEach { t -> FilterChip(selected = t == selected, onClick = { onSelect(t) }, label = { Text(Dates.slotLabel(t)) }) }
        FilterChip(
            selected = custom != null, onClick = { open = true },
            label = { Text(if (custom != null) "Other: ${Dates.slotLabel(custom)}" else "Other time…") },
        )
    }
    if (open) TimeDialog(selected ?: java.time.LocalTime.of(9, 0), onDismiss = { open = false }) { onSelect(it); open = false }
}

/** Any time of day, typed in (hour and minute boxes) or picked on the clock dial. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun TimeDialog(initial: java.time.LocalTime, title: String = "Choose a time", onDismiss: () -> Unit, onPick: (java.time.LocalTime) -> Unit) {
    val state = androidx.compose.material3.rememberTimePickerState(initial.hour, initial.minute, is24Hour = false)
    var dial by remember { mutableStateOf(false) }
    androidx.compose.material3.AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(title) },
        text = {
            Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.fillMaxWidth()) {
                if (dial) androidx.compose.material3.TimePicker(state) else androidx.compose.material3.TimeInput(state)
                TextButton(onClick = { dial = !dial }) { Text(if (dial) "Type the time instead" else "Use the clock dial") }
            }
        },
        confirmButton = { androidx.compose.material3.Button(onClick = { onPick(java.time.LocalTime.of(state.hour, state.minute)) }) { Text("OK") } },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } },
    )
}

/** A big tappable choice card with an icon, used for the main "what do you need?" step. */
@Composable
fun ChoiceCard(title: String, subtitle: String, icon: androidx.compose.ui.graphics.vector.ImageVector, selected: Boolean, onClick: () -> Unit) {
    val scheme = MaterialTheme.colorScheme
    Card(
        onClick = onClick,
        modifier = Modifier.fillMaxWidth(),
        colors = CardDefaults.cardColors(containerColor = if (selected) androidx.compose.ui.graphics.lerp(scheme.surfaceContainerLowest, scheme.primaryContainer, 0.8f) else scheme.surfaceContainerLowest),
        border = androidx.compose.foundation.BorderStroke(if (selected) 2.dp else 1.dp, if (selected) scheme.primary else scheme.outlineVariant),
    ) {
        Row(Modifier.padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(44.dp).clip(CircleShape).background(scheme.primaryContainer), contentAlignment = Alignment.Center) {
                androidx.compose.material3.Icon(icon, null, tint = scheme.primary)
            }
            Spacer(Modifier.width(14.dp))
            Column(Modifier.weight(1f)) {
                Text(title, style = MaterialTheme.typography.titleMedium)
                Text(subtitle, style = MaterialTheme.typography.bodySmall, color = scheme.onSurfaceVariant)
            }
            if (selected) Text("✓", color = scheme.primary, style = MaterialTheme.typography.titleLarge)
        }
    }
}

/** Lower-case words of [s], with hyphens and brackets treated as spaces ("Whole-body" finds "whole body"). */
fun searchWords(s: String): List<String> =
    s.lowercase().replace(Regex("[^\\p{L}\\p{N}']+"), " ").split(' ').filter { it.isNotBlank() }

/**
 * A button that opens a searchable list, for long lists such as gamma scans. With [group] the list
 * shows a small heading at each change of group (e.g. "Heart"); search also matches the group and [keywords].
 */
@Composable
fun <T> SearchPicker(
    title: String,
    options: List<T>,
    selected: T?,
    label: (T) -> String,
    group: ((T) -> String)? = null,
    keywords: (T) -> String = { "" },
    onSelect: (T) -> Unit,
) {
    var open by remember { mutableStateOf(false) }
    var q by remember { mutableStateOf("") }
    OutlinedButton(onClick = { open = true }, modifier = Modifier.fillMaxWidth()) {
        Text(selected?.let(label) ?: title, modifier = Modifier.weight(1f))
        Text("▾")
    }
    if (open) androidx.compose.material3.AlertDialog(
        onDismissRequest = { open = false },
        title = { Text(title) },
        text = {
            DialogFitsKeyboard()
            Column {
                androidx.compose.material3.OutlinedTextField(q, { q = it }, placeholder = { Text("Search") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                androidx.compose.foundation.lazy.LazyColumn(Modifier.padding(top = 8.dp).heightIn(max = 360.dp)) {
                    val words = searchWords(q)
                    val shown = options.filter { o ->
                        val hay = searchWords(label(o) + " " + (group?.invoke(o) ?: "") + " " + keywords(o)).joinToString(" ")
                        words.all { w -> hay.contains(w) }
                    }
                    if (shown.isEmpty()) item { Text("Nothing matches \"$q\"", modifier = Modifier.padding(vertical = 12.dp), color = MaterialTheme.colorScheme.onSurfaceVariant) }
                    items(shown.size) { i ->
                        val o = shown[i]
                        val g = group?.invoke(o).orEmpty()
                        if (g.isNotEmpty() && (i == 0 || group?.invoke(shown[i - 1]) != g)) Text(
                            g.uppercase(),
                            modifier = Modifier.padding(top = if (i == 0) 4.dp else 16.dp, bottom = 2.dp),
                            style = MaterialTheme.typography.labelMedium,
                            fontWeight = FontWeight.Bold,
                            color = MaterialTheme.colorScheme.primary,
                        )
                        Text(
                            label(o),
                            modifier = Modifier.fillMaxWidth().clickable { onSelect(o); open = false; q = "" }.padding(vertical = 12.dp),
                            fontWeight = if (o == selected) FontWeight.SemiBold else FontWeight.Normal,
                            color = if (o == selected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurface,
                        )
                    }
                }
            }
        },
        confirmButton = { TextButton(onClick = { open = false }) { Text("Close") } },
    )
}

/**
 * A raised, soft 3D tile: a gentle top-to-bottom gradient, a light top edge and a soft shadow,
 * with an icon in a small raised circle. Sinks slightly when pressed.
 */
@Composable
fun Tile3D(
    label: String,
    icon: androidx.compose.ui.graphics.vector.ImageVector,
    modifier: Modifier = Modifier,
    badge: Int = 0,
    onClick: () -> Unit,
) {
    val scheme = MaterialTheme.colorScheme
    val interaction = remember { androidx.compose.foundation.interaction.MutableInteractionSource() }
    val pressed by interaction.collectIsPressedAsState()
    val shape = RoundedCornerShape(22.dp)
    val top = androidx.compose.ui.graphics.lerp(scheme.surfaceContainerLowest, scheme.primaryContainer, 0.35f)
    val bottom = androidx.compose.ui.graphics.lerp(scheme.surfaceContainerLowest, scheme.primaryContainer, 0.95f)
    Box(
        modifier
            .height(108.dp)
            .graphicsLayer { val s = if (pressed) 0.96f else 1f; scaleX = s; scaleY = s }
            .shadow(if (pressed) 2.dp else 8.dp, shape, ambientColor = scheme.primary, spotColor = scheme.primary)
            .clip(shape)
            .background(androidx.compose.ui.graphics.Brush.verticalGradient(listOf(top, bottom)))
            .border(1.dp, androidx.compose.ui.graphics.Brush.verticalGradient(listOf(Color.White.copy(alpha = 0.9f), scheme.primary.copy(alpha = 0.12f))), shape)
            .clickable(interactionSource = interaction, indication = androidx.compose.material3.ripple(), onClick = onClick)
            .padding(horizontal = 6.dp, vertical = 10.dp),
        contentAlignment = Alignment.Center,
    ) {
        Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Box(
                Modifier.size(44.dp)
                    .shadow(4.dp, CircleShape, ambientColor = scheme.primary, spotColor = scheme.primary)
                    .clip(CircleShape)
                    .background(androidx.compose.ui.graphics.Brush.verticalGradient(listOf(scheme.surfaceContainerLowest, top))),
                contentAlignment = Alignment.Center,
            ) { androidx.compose.material3.Icon(icon, null, tint = scheme.primary, modifier = Modifier.size(24.dp)) }
            Text(
                label, style = MaterialTheme.typography.labelLarge, textAlign = TextAlign.Center, maxLines = 1,
                overflow = androidx.compose.ui.text.style.TextOverflow.Ellipsis, color = scheme.onSurface,
            )
        }
        if (badge > 0) Box(
            Modifier.align(Alignment.TopEnd).size(22.dp).clip(CircleShape).background(scheme.error),
            contentAlignment = Alignment.Center,
        ) { Text("$badge", color = scheme.onError, style = MaterialTheme.typography.labelSmall) }
    }
}
