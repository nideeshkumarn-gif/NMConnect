package com.nmconnect.ui.common

import android.content.Context
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.ColorScheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

enum class ThemeMode(val label: String) { SYSTEM("Phone default"), LIGHT("Light"), DARK("Dark") }

/** Colour themes. Each has a light and a dark version. */
enum class Palette(
    val label: String,
    val primary: Color, val primaryContainer: Color, val secondary: Color, val secondaryContainer: Color, val background: Color,
    val darkPrimary: Color, val darkPrimaryContainer: Color, val darkSecondary: Color, val darkSecondaryContainer: Color, val darkBackground: Color,
) {
    TERRACOTTA(
        "Warm terracotta",
        Color(0xFFB5543C), Color(0xFFFFE3D6), Color(0xFF5E8466), Color(0xFFDDEBDD), Color(0xFFFFF8F2),
        Color(0xFFFFB59E), Color(0xFF7A3523), Color(0xFFB4D3B9), Color(0xFF3B5A42), Color(0xFF1C1715),
    ),
    OCEAN(
        "Calm ocean",
        Color(0xFF1F6F8B), Color(0xFFCDEBF5), Color(0xFFC0675A), Color(0xFFFFE1DB), Color(0xFFF6FAFC),
        Color(0xFF8FD1EA), Color(0xFF0D4F66), Color(0xFFFFB4A8), Color(0xFF6B2F27), Color(0xFF0F1A1F),
    ),
    LAVENDER(
        "Soft lavender",
        Color(0xFF6B5CA5), Color(0xFFE8E1FF), Color(0xFFA0577A), Color(0xFFFFD8E8), Color(0xFFFBF8FF),
        Color(0xFFCBBEFF), Color(0xFF4C3F86), Color(0xFFFFB0CF), Color(0xFF6E2F4E), Color(0xFF16141D),
    ),
    FOREST(
        "Quiet forest",
        Color(0xFF3F6F4F), Color(0xFFD4ECD9), Color(0xFF8C6A3F), Color(0xFFF3E3CC), Color(0xFFF7FAF5),
        Color(0xFFA6D6B3), Color(0xFF1F4F31), Color(0xFFE8C79C), Color(0xFF5A4424), Color(0xFF121915),
    ),
    GRAPHITE(
        "Elegant graphite",
        Color(0xFF3E4A59), Color(0xFFDDE3EC), Color(0xFFB08D57), Color(0xFFF4E7D0), Color(0xFFF8F9FB),
        Color(0xFFBCC7D6), Color(0xFF2A3644), Color(0xFFE3C48F), Color(0xFF5A4520), Color(0xFF121418),
    ),
}

/** Appearance choices, saved on the phone. */
object ThemeSettings {
    private const val PREFS = "appearance"
    private val _mode = MutableStateFlow(ThemeMode.SYSTEM)
    private val _palette = MutableStateFlow(Palette.TERRACOTTA)
    val mode: StateFlow<ThemeMode> = _mode.asStateFlow()
    val palette: StateFlow<Palette> = _palette.asStateFlow()
    private var appContext: Context? = null

    fun init(context: Context) {
        appContext = context.applicationContext
        val p = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        _mode.value = ThemeMode.entries.firstOrNull { it.name == p.getString("mode", null) } ?: ThemeMode.SYSTEM
        _palette.value = Palette.entries.firstOrNull { it.name == p.getString("palette", null) } ?: Palette.TERRACOTTA
    }

    fun setMode(m: ThemeMode) { _mode.value = m; save() }
    fun setPalette(p: Palette) { _palette.value = p; save() }

    private fun save() {
        appContext?.getSharedPreferences(PREFS, Context.MODE_PRIVATE)?.edit()
            ?.putString("mode", _mode.value.name)?.putString("palette", _palette.value.name)?.apply()
    }
}

private fun schemeFor(p: Palette, dark: Boolean): ColorScheme = if (!dark) {
    val bg = p.background
    lightColorScheme(
        primary = p.primary, onPrimary = Color.White,
        primaryContainer = p.primaryContainer, onPrimaryContainer = lerp(p.primary, Color.Black, 0.6f),
        secondary = p.secondary, onSecondary = Color.White,
        secondaryContainer = p.secondaryContainer, onSecondaryContainer = lerp(p.secondary, Color.Black, 0.6f),
        tertiary = Warm.Honey, tertiaryContainer = Warm.HoneyLight,
        background = bg, onBackground = Color(0xFF1F1B19),
        surface = bg, onSurface = Color(0xFF1F1B19),
        surfaceVariant = lerp(bg, p.primaryContainer, 0.45f), onSurfaceVariant = Color(0xFF5B5450),
        surfaceContainerLowest = Color.White,
        surfaceContainerLow = lerp(bg, Color.White, 0.5f),
        surfaceContainer = lerp(bg, p.primaryContainer, 0.25f),
        surfaceContainerHigh = lerp(bg, p.primaryContainer, 0.35f),
        surfaceContainerHighest = lerp(bg, p.primaryContainer, 0.45f),
        outline = lerp(Color(0xFFB8AFA9), p.primary, 0.15f), outlineVariant = lerp(bg, Color(0xFFB8AFA9), 0.5f),
        error = Warm.Rose, errorContainer = Warm.RoseLight,
    )
} else {
    val bg = p.darkBackground
    darkColorScheme(
        primary = p.darkPrimary, onPrimary = lerp(p.darkPrimary, Color.Black, 0.75f),
        primaryContainer = p.darkPrimaryContainer, onPrimaryContainer = lerp(p.darkPrimary, Color.White, 0.6f),
        secondary = p.darkSecondary, onSecondary = lerp(p.darkSecondary, Color.Black, 0.75f),
        secondaryContainer = p.darkSecondaryContainer, onSecondaryContainer = lerp(p.darkSecondary, Color.White, 0.6f),
        tertiary = Color(0xFFFFCF7A),
        background = bg, onBackground = Color(0xFFECE6E2),
        surface = bg, onSurface = Color(0xFFECE6E2),
        surfaceVariant = lerp(bg, Color.White, 0.10f), onSurfaceVariant = Color(0xFFC9C1BC),
        surfaceContainerLowest = lerp(bg, Color.White, 0.05f),
        surfaceContainerLow = lerp(bg, Color.White, 0.04f),
        surfaceContainer = lerp(bg, Color.White, 0.07f),
        surfaceContainerHigh = lerp(bg, Color.White, 0.10f),
        surfaceContainerHighest = lerp(bg, Color.White, 0.14f),
        outline = Color(0xFF8E8782), outlineVariant = lerp(bg, Color.White, 0.18f),
    )
}

private val SoftShapes = Shapes(
    extraSmall = RoundedCornerShape(10.dp),
    small = RoundedCornerShape(14.dp),
    medium = RoundedCornerShape(22.dp),
    large = RoundedCornerShape(28.dp),
    extraLarge = RoundedCornerShape(32.dp),
)

/** Clean modern type: sans-serif throughout, slightly tighter headings, airy body text. */
private val ModernType: Typography = Typography().let { b ->
    val sans = FontFamily.SansSerif
    b.copy(
        displaySmall = b.displaySmall.copy(fontFamily = sans, fontWeight = FontWeight.Light),
        headlineLarge = b.headlineLarge.copy(fontFamily = sans, fontWeight = FontWeight.SemiBold, letterSpacing = (-0.5).sp),
        headlineMedium = b.headlineMedium.copy(fontFamily = sans, fontWeight = FontWeight.SemiBold, letterSpacing = (-0.4).sp),
        headlineSmall = b.headlineSmall.copy(fontFamily = sans, fontWeight = FontWeight.Medium, letterSpacing = (-0.2).sp),
        titleLarge = b.titleLarge.copy(fontFamily = sans, fontWeight = FontWeight.Medium),
        titleMedium = b.titleMedium.copy(fontFamily = sans, fontWeight = FontWeight.Medium, letterSpacing = 0.sp),
        bodyLarge = b.bodyLarge.copy(lineHeight = 24.sp, letterSpacing = 0.2.sp),
        bodyMedium = b.bodyMedium.copy(lineHeight = 21.sp, letterSpacing = 0.2.sp),
        labelLarge = b.labelLarge.copy(fontWeight = FontWeight.Medium, letterSpacing = 0.3.sp),
    )
}

@Composable
fun NMTheme(content: @Composable () -> Unit) {
    val mode by ThemeSettings.mode.collectAsState()
    val palette by ThemeSettings.palette.collectAsState()
    val dark = when (mode) {
        ThemeMode.SYSTEM -> isSystemInDarkTheme()
        ThemeMode.LIGHT -> false
        ThemeMode.DARK -> true
    }
    MaterialTheme(colorScheme = schemeFor(palette, dark), typography = ModernType, shapes = SoftShapes, content = content)
}
