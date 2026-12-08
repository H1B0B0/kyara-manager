package com.kyaramanager.mobile.ui.theme

import android.os.Build
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.dynamicDarkColorScheme
import androidx.compose.material3.dynamicLightColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

object ObsidianColors {
    val Background = Color(0xFF070A14)
    val Surface = Color(0xFF12182B)
    val SurfaceElevated = Color(0xFF19223C)
    val SurfacePressed = Color(0xFF222D4E)
    val Border = Color(0x1FBAC8FF)
    val BorderStrong = Color(0x38BAC8FF)

    val TextPrimary = Color(0xFFF4F6FC)
    val TextSecondary = Color(0xFFA1ACC7)
    val TextMuted = Color(0xFF6C7897)

    val Indigo = Color(0xFF6C7CFF)
    val IndigoSoft = Color(0x29788AFF)
    val Violet = Color(0xFFB894FF)
    val Vermilion = Color(0xFFFF6B57)
    val VermilionSoft = Color(0x26FF6B57)
    val Gold = Color(0xFFF8C15C)
    val GoldSoft = Color(0x26F8C15C)
    val Mythic = Color(0xFFF8C15C)
    val Epic = Color(0xFFB894FF)
    val Rare = Color(0xFF60A5FA)
    val Emerald = Color(0xFF4BE3B0)
    val EmeraldSoft = Color(0x244BE3B0)
    val Warning = Color(0xFFF8C15C)
    val WarningSoft = Color(0x26F8C15C)
}

private val NocturneIndigoColorScheme = darkColorScheme(
    primary = Color(0xFF8B9EFF),
    onPrimary = Color(0xFF090D1C),
    primaryContainer = Color(0xFF212B59),
    onPrimaryContainer = Color(0xFFDDE3FF),
    secondary = Color(0xFFF8C15C),
    onSecondary = Color(0xFF1C1404),
    secondaryContainer = Color(0xFF332814),
    onSecondaryContainer = Color(0xFFFFE7B8),
    tertiary = Color(0xFF4BE3B0),
    onTertiary = Color(0xFF062118),
    tertiaryContainer = Color(0xFF12362B),
    onTertiaryContainer = Color(0xFFBDF7E2),
    background = Color(0xFF070A14),
    onBackground = Color(0xFFF4F6FC),
    surface = Color(0xFF12182B),
    onSurface = Color(0xFFF4F6FC),
    surfaceVariant = Color(0xFF19223C),
    onSurfaceVariant = Color(0xFFA1ACC7),
    surfaceContainerLowest = Color(0xFF050811),
    surfaceContainerLow = Color(0xFF0D1222),
    surfaceContainer = Color(0xFF12182B),
    surfaceContainerHigh = Color(0xFF19223C),
    surfaceContainerHighest = Color(0xFF222D4E),
    outline = Color(0x38BAC8FF),
    outlineVariant = Color(0x1FBAC8FF),
    error = Color(0xFFFF6B81),
    onError = Color(0xFFFFFFFF),
    errorContainer = Color(0xFF4B1624),
    onErrorContainer = Color(0xFFFFD9DF),
    inverseSurface = Color(0xFFF4F6FC),
    inverseOnSurface = Color(0xFF12172A)
)

private val ClairAlabasterColorScheme = lightColorScheme(
    primary = Color(0xFF4B5DF6),
    onPrimary = Color(0xFFFFFFFF),
    primaryContainer = Color(0xFFE1E5FF),
    onPrimaryContainer = Color(0xFF162066),
    secondary = Color(0xFFC97D0C),
    onSecondary = Color(0xFFFFFFFF),
    secondaryContainer = Color(0xFFFFEED0),
    onSecondaryContainer = Color(0xFF4D2E00),
    tertiary = Color(0xFF0F9F72),
    onTertiary = Color(0xFFFFFFFF),
    tertiaryContainer = Color(0xFFD2F5E8),
    onTertiaryContainer = Color(0xFF043827),
    background = Color(0xFFF4F6FB),
    onBackground = Color(0xFF12172A),
    surface = Color(0xFFFFFFFF),
    onSurface = Color(0xFF12172A),
    surfaceVariant = Color(0xFFEEF2FC),
    onSurfaceVariant = Color(0xFF4D5878),
    surfaceContainerLowest = Color(0xFFFFFFFF),
    surfaceContainerLow = Color(0xFFF7F9FF),
    surfaceContainer = Color(0xFFFFFFFF),
    surfaceContainerHigh = Color(0xFFEEF2FC),
    surfaceContainerHighest = Color(0xFFE4E9F8),
    outline = Color(0x26182448),
    outlineVariant = Color(0x14182448),
    error = Color(0xFFD93855),
    onError = Color(0xFFFFFFFF),
    errorContainer = Color(0xFFFFE2E7),
    onErrorContainer = Color(0xFF540D1B),
    inverseSurface = Color(0xFF12172A),
    inverseOnSurface = Color(0xFFF4F6FC)
)

private val ObsidianTypography = Typography(
    titleLarge = TextStyle(
        fontSize = 22.sp,
        fontWeight = FontWeight.Bold,
        letterSpacing = (-0.4).sp
    ),
    titleMedium = TextStyle(
        fontSize = 15.5.sp,
        fontWeight = FontWeight.SemiBold,
        letterSpacing = (-0.15).sp
    ),
    bodyMedium = TextStyle(
        fontSize = 13.5.sp,
        fontWeight = FontWeight.Normal,
        lineHeight = 19.sp
    ),
    labelMedium = TextStyle(
        fontSize = 12.sp,
        fontWeight = FontWeight.Medium,
        letterSpacing = 0.15.sp
    ),
    displaySmall = TextStyle(
        fontSize = 22.sp,
        fontWeight = FontWeight.Bold,
        fontFamily = FontFamily.Monospace
    )
)

private val ObsidianShapes = Shapes(
    extraSmall = RoundedCornerShape(10.dp),
    small = RoundedCornerShape(14.dp),
    medium = RoundedCornerShape(22.dp),
    large = RoundedCornerShape(26.dp),
    extraLarge = RoundedCornerShape(28.dp)
)

@Composable
fun KyaraObsidianTheme(
    dynamicColor: Boolean = false,
    lightTheme: Boolean = false,
    content: @Composable () -> Unit
) {
    val context = LocalContext.current
    val colorScheme = when {
        dynamicColor && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S -> {
            if (lightTheme) dynamicLightColorScheme(context) else dynamicDarkColorScheme(context)
        }
        lightTheme -> ClairAlabasterColorScheme
        else -> NocturneIndigoColorScheme
    }
    MaterialTheme(
        colorScheme = colorScheme,
        typography = ObsidianTypography,
        shapes = ObsidianShapes,
        content = content
    )
}

fun rarityAccentColor(rarity: String): Color = when (rarity.uppercase()) {
    "M" -> ObsidianColors.Mythic
    "L" -> ObsidianColors.Gold
    "E" -> ObsidianColors.Epic
    "R" -> ObsidianColors.Rare
    "U" -> ObsidianColors.Emerald
    else -> ObsidianColors.TextMuted
}

fun rarityLabel(rarity: String): String = when (rarity.uppercase()) {
    "M" -> "Mythique"
    "L" -> "Légendaire"
    "E" -> "Épique"
    "R" -> "Rare"
    "U" -> "Peu commune"
    else -> "Commune"
}
