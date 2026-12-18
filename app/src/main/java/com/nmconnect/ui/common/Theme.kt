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
    TEAL(
        "Clinical teal",
        Color(0xFF0E7490), Color(0xFFD9F1F6), Color(0xFF475569), Color(0xFFE6EBF1), Color(0xFFF6F8FA),
        Color(0xFF6CCFE3), Color(0xFF0B4A5C), Color(0xFFC3CDD9), Color(0xFF334155), Color(0xFF0D1117),
    ),
    NAVY(
        "Navy",
        Color(0xFF2B4C9B), Color(0xFFDDE5F8), Color(0xFF5B6475), Color(0xFFE7EAF0), Color(0xFFF6F7FA),
        Color(0xFFA9BFF2), Color(0xFF1F3672), Color(0xFFC6CCD8), Color(0xFF363D4B), Color(0xFF0E1116),
    ),
    GRAPHITE(
        "Graphite",
        Color(0xFF334155), Color(0xFFE2E8F0), Color(0xFF0E7490), Color(0xFFD9F1F6), Color(0xFFF7F8FA),
        Color(0xFFCBD5E1), Color(0xFF334155), Color(0xFF6CCFE3), Color(0xFF0B4A5C), Color(0xFF0F1115),
    ),
    FOREST(
        "Forest",
        Color(0xFF2F6B4F), Color(0xFFD8EEE2), Color(0xFF52606D), Color(0xFFE5EAEE), Color(0xFFF6F8F7),
        Color(0xFF8FD3AE), Color(0xFF1C4A33), Color(0xFFC4CDD5), Color(0xFF353E47), Color(0xFF0E1311),
    ),
    TERRACOTTA(
        "Warm terracotta",
        Color(0xFFB5543C), Color(0xFFFBE3DA), Color(0xFF5E8466), Color(0xFFE1EEE2), Color(0xFFFBF7F3),
        Color(0xFFFFB59E), Color(0xFF7A3523), Color(0xFFC6CDD4), Color(0xFF39414A), Color(0xFF141110),
    ),
}

/** Appearance choices, saved on the phone. Light until the user picks otherwise (not the phone's dark mode). */
object ThemeSettings {
    private const val PREFS = "appearance"
    private val _mode = MutableStateFlow(ThemeMode.LIGHT)
    private val _palette = MutableStateFlow(Palette.TERRACOTTA)
    val mode: StateFlow<ThemeMode> = _mode.asStateFlow()
    val palette: StateFlow<Palette> = _palette.asStateFlow()
    private var appContext: Context? = null

    fun init(context: Context) {
        appContext = context.applicationContext
        val p = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        _mode.value = ThemeMode.entries.firstOrNull { it.name == p.getString("mode", null) } ?: ThemeMode.LIGHT
        _palette.value = Palette.entries.firstOrNull { it.name == p.getString("palette", null) } ?: Palette.TERRACOTTA
    }

    // Each choice is saved on its own, so picking a colour never fixes the light / dark mode.
    fun setMode(m: ThemeMode) { _mode.value = m; save("mode", m.name) }
    fun setPalette(p: Palette) { _palette.value = p; save("palette", p.name) }

    private fun save(key: String, value: String) {
        appContext?.getSharedPreferences(PREFS, Context.MODE_PRIVATE)?.edit()?.putString(key, value)?.apply()
    }
}

// Neutral, clean surfaces: white cards on a very light grey, colour used only for accents.
private fun schemeFor(p: Palette, dark: Boolean): ColorScheme = if (!dark) {
    val bg = p.background
    val ink = Color(0xFF0F172A)
    lightColorScheme(
        primary = p.primary, onPrimary = Color.White,
        primaryContainer = p.primaryContainer, onPrimaryContainer = lerp(p.primary, Color.Black, 0.55f),
        secondary = p.secondary, onSecondary = Color.White,
        secondaryContainer = p.secondaryContainer, onSecondaryContainer = lerp(p.secondary, Color.Black, 0.55f),
        tertiary = Color(0xFFB7791F), tertiaryContainer = Color(0xFFFDF3DC),
        background = bg, onBackground = ink,
        surface = bg, onSurface = ink,
        surfaceVariant = Color(0xFFEEF1F5), onSurfaceVariant = Color(0xFF5B6576),
        surfaceContainerLowest = Color.White,
        surfaceContainerLow = Color(0xFFFBFCFD),
        surfaceContainer = Color(0xFFF0F3F6),
        surfaceContainerHigh = Color(0xFFE9EDF2),
        surfaceContainerHighest = Color(0xFFE2E7ED),
        outline = Color(0xFFB9C2CE), outlineVariant = Color(0xFFE3E8EE),
        error = Color(0xFFC0392B), errorContainer = Color(0xFFFCE8E6), onErrorContainer = Color(0xFF7A1D14),
    )
} else {
    val bg = p.darkBackground
    darkColorScheme(
        primary = p.darkPrimary, onPrimary = lerp(p.darkPrimary, Color.Black, 0.8f),
        primaryContainer = p.darkPrimaryContainer, onPrimaryContainer = lerp(p.darkPrimary, Color.White, 0.65f),
        secondary = p.darkSecondary, onSecondary = lerp(p.darkSecondary, Color.Black, 0.8f),
        secondaryContainer = p.darkSecondaryContainer, onSecondaryContainer = lerp(p.darkSecondary, Color.White, 0.65f),
        tertiary = Color(0xFFF2C46D), tertiaryContainer = Color(0xFF4A3A16),
        background = bg, onBackground = Color(0xFFE6EAF0),
        surface = bg, onSurface = Color(0xFFE6EAF0),
        surfaceVariant = Color(0xFF1E242C), onSurfaceVariant = Color(0xFF9AA5B4),
        surfaceContainerLowest = Color(0xFF151A21),
        surfaceContainerLow = Color(0xFF141920),
        surfaceContainer = Color(0xFF1A2028),
        surfaceContainerHigh = Color(0xFF212833),
        surfaceContainerHighest = Color(0xFF29313D),
        outline = Color(0xFF4A5563), outlineVariant = Color(0xFF262E39),
        error = Color(0xFFF28B82), errorContainer = Color(0xFF5C1B16),
    )
}

private val SoftShapes = Shapes(
    extraSmall = RoundedCornerShape(8.dp),
    small = RoundedCornerShape(12.dp),
    medium = RoundedCornerShape(16.dp),
    large = RoundedCornerShape(20.dp),
    extraLarge = RoundedCornerShape(28.dp),
)

@OptIn(androidx.compose.ui.text.ExperimentalTextApi::class)
private fun inter(w: Int) = androidx.compose.ui.text.font.Font(
    com.nmconnect.R.font.inter,
    weight = FontWeight(w),
    variationSettings = androidx.compose.ui.text.font.FontVariation.Settings(androidx.compose.ui.text.font.FontVariation.weight(w)),
)

/** Inter, the same typeface as the web apps (SIL Open Font License, see docs/FONT_LICENSE_OFL.txt). */
private val AppFont = FontFamily(inter(300), inter(400), inter(500), inter(600), inter(700), inter(800))

private val ModernType: Typography = Typography().let { b ->
    val f = AppFont
    b.copy(
        displayLarge = b.displayLarge.copy(fontFamily = f),
        displayMedium = b.displayMedium.copy(fontFamily = f),
        displaySmall = b.displaySmall.copy(fontFamily = f, fontWeight = FontWeight.SemiBold),
        headlineLarge = b.headlineLarge.copy(fontFamily = f, fontWeight = FontWeight.Bold, letterSpacing = (-0.6).sp),
        headlineMedium = b.headlineMedium.copy(fontFamily = f, fontWeight = FontWeight.Bold, letterSpacing = (-0.5).sp),
        headlineSmall = b.headlineSmall.copy(fontFamily = f, fontWeight = FontWeight.SemiBold, letterSpacing = (-0.3).sp),
        titleLarge = b.titleLarge.copy(fontFamily = f, fontWeight = FontWeight.SemiBold, letterSpacing = (-0.2).sp),
        titleMedium = b.titleMedium.copy(fontFamily = f, fontWeight = FontWeight.SemiBold, letterSpacing = 0.sp),
        titleSmall = b.titleSmall.copy(fontFamily = f, fontWeight = FontWeight.SemiBold),
        bodyLarge = b.bodyLarge.copy(fontFamily = f, lineHeight = 24.sp, letterSpacing = 0.sp),
        bodyMedium = b.bodyMedium.copy(fontFamily = f, lineHeight = 20.sp, letterSpacing = 0.sp),
        bodySmall = b.bodySmall.copy(fontFamily = f, lineHeight = 18.sp, letterSpacing = 0.sp),
        labelLarge = b.labelLarge.copy(fontFamily = f, fontWeight = FontWeight.SemiBold, letterSpacing = 0.1.sp),
        labelMedium = b.labelMedium.copy(fontFamily = f, fontWeight = FontWeight.Medium),
        labelSmall = b.labelSmall.copy(fontFamily = f, fontWeight = FontWeight.Medium),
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
