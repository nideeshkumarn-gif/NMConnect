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

private val LightColors = lightColorScheme(
    primary = Warm.Terracotta,
    onPrimary = Color.White,
    primaryContainer = Warm.Peach,
    onPrimaryContainer = Color(0xFF3B1408),
    secondary = Warm.Sage,
    onSecondary = Color.White,
    secondaryContainer = Warm.SageLight,
    onSecondaryContainer = Color(0xFF14301A),
    tertiary = Warm.Honey,
    tertiaryContainer = Warm.HoneyLight,
    background = Warm.Cream,
    onBackground = Warm.Cocoa,
    surface = Warm.Cream,
    onSurface = Warm.Cocoa,
    surfaceVariant = Warm.Sand,
    onSurfaceVariant = Color(0xFF6E5A50),
    surfaceContainerLowest = Color.White,
    surfaceContainerLow = Color(0xFFFFFBF7),
    surfaceContainer = Color(0xFFFDF1E7),
    surfaceContainerHigh = Color(0xFFF9EBDF),
    surfaceContainerHighest = Warm.Sand,
    outline = Color(0xFFD9C3B5),
    outlineVariant = Color(0xFFEBDACE),
    error = Warm.Rose,
    errorContainer = Warm.RoseLight,
)

private val DarkColors = darkColorScheme(
    primary = Color(0xFFFFB59E),
    onPrimary = Color(0xFF5C1A08),
    primaryContainer = Color(0xFF7A3523),
    onPrimaryContainer = Warm.Peach,
    secondary = Color(0xFFB4D3B9),
    secondaryContainer = Color(0xFF3B5A42),
    tertiary = Color(0xFFFFCF7A),
    background = Color(0xFF221A16),
    surface = Color(0xFF221A16),
    surfaceVariant = Color(0xFF3A2E28),
    surfaceContainer = Color(0xFF2C221D),
    surfaceContainerHigh = Color(0xFF362B25),
)

private val SoftShapes = Shapes(
    extraSmall = RoundedCornerShape(10.dp),
    small = RoundedCornerShape(14.dp),
    medium = RoundedCornerShape(20.dp),
    large = RoundedCornerShape(28.dp),
    extraLarge = RoundedCornerShape(32.dp),
)

@Composable
fun NMTheme(content: @Composable () -> Unit) {
    val base = Typography()
    val type = base.copy(
        headlineLarge = base.headlineLarge.copy(fontFamily = FontFamily.Serif, fontWeight = FontWeight.SemiBold),
        headlineMedium = base.headlineMedium.copy(fontFamily = FontFamily.Serif, fontWeight = FontWeight.SemiBold),
        headlineSmall = base.headlineSmall.copy(fontFamily = FontFamily.Serif, fontWeight = FontWeight.Medium),
        titleLarge = base.titleLarge.copy(fontFamily = FontFamily.Serif, fontWeight = FontWeight.Medium),
        bodyLarge = base.bodyLarge.copy(lineHeight = 24.sp),
        bodyMedium = base.bodyMedium.copy(lineHeight = 22.sp),
    )
    MaterialTheme(
        colorScheme = if (isSystemInDarkTheme()) DarkColors else LightColors,
        typography = type,
        shapes = SoftShapes,
        content = content,
    )
}

@Composable
fun SectionTitle(text: String, modifier: Modifier = Modifier) {
    Text(text, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold, modifier = modifier.padding(top = 12.dp, bottom = 4.dp))
}

@Composable
fun InfoCard(modifier: Modifier = Modifier, highlight: Boolean = false, onClick: (() -> Unit)? = null, content: @Composable ColumnScope.() -> Unit) {
    val colors = if (highlight) CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.primaryContainer)
    else CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceContainerLowest)
    val inner: @Composable ColumnScope.() -> Unit = { Column(Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(6.dp), content = content) }
    if (onClick != null) Card(onClick = onClick, modifier = modifier.fillMaxWidth(), colors = colors, content = inner)
    else Card(modifier = modifier.fillMaxWidth(), colors = colors, content = inner)
}

@Composable
fun StatusChip(status: AppointmentStatus, forPatient: Boolean = false) {
    val (bg, fg) = when (status) {
        AppointmentStatus.CONFIRMED, AppointmentStatus.CHECKED_IN -> Warm.SageLight to Color(0xFF2F5536)
        AppointmentStatus.REPORT_READY, AppointmentStatus.COMPLETED -> Warm.HoneyLight to Color(0xFF6B4A0E)
        AppointmentStatus.CANCELLED, AppointmentStatus.NO_SHOW -> Warm.RoseLight to Color(0xFF7A2E35)
        AppointmentStatus.REQUESTED -> Warm.Peach to Color(0xFF6B2A17)
    }
    Surface(color = bg, contentColor = fg, shape = RoundedCornerShape(50)) {
        Text(
            if (forPatient) status.patientLabel else status.label,
            style = MaterialTheme.typography.labelLarge,
            modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp),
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
fun DateField(label: String, value: LocalDate?, onPick: (LocalDate) -> Unit, modifier: Modifier = Modifier) {
    var open by remember { mutableStateOf(false) }
    OutlinedButton(onClick = { open = true }, modifier = modifier.fillMaxWidth()) {
        Text(if (value == null) label else "$label: ${Dates.date(Dates.millis(value))}")
    }
    if (open) {
        val state = rememberDatePickerState()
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
