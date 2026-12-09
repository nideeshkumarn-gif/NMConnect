package com.nmconnect.ui.common

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.OpenableColumns
import androidx.compose.foundation.layout.Arrangement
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
import androidx.compose.material3.rememberDatePickerState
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
    Text(text, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold, modifier = modifier.padding(top = 12.dp, bottom = 4.dp))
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
    Text(text, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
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
                Text(line, style = MaterialTheme.typography.bodyMedium)
            }
        }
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
        Text(if (value == null) label else "$label: ${Dates.date(Dates.millis(value))}")
    }
    if (open) {
        val state = rememberDatePickerState(
            selectableDates = object : SelectableDates {
                override fun isSelectableDate(utcTimeMillis: Long): Boolean =
                    selectable?.invoke(Dates.fromPickerUtc(utcTimeMillis)) ?: true
            }
        )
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

/** Horizontally scrolling single-choice chips. */
@Composable
fun <T> ChoiceChips(options: List<T>, selected: T?, label: (T) -> String, onSelect: (T) -> Unit) {
    Row(Modifier.horizontalScroll(rememberScrollState()), verticalAlignment = Alignment.CenterVertically) {
        options.forEach { o ->
            FilterChip(selected = o == selected, onClick = { onSelect(o) }, label = { Text(label(o)) })
            Spacer(Modifier.width(8.dp))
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
/** The app's mark (same design as the launcher icon). */
@Composable
fun CareIllustration(modifier: Modifier = Modifier) {
    androidx.compose.foundation.Image(
        androidx.compose.ui.res.painterResource(com.nmconnect.R.drawable.brand_mark), contentDescription = null, modifier = modifier,
    )
}
