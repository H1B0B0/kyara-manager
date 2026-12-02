package com.kyaramanager.mobile.ui.theme

import android.os.Build
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.dynamicDarkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

object ObsidianColors {
    val Background = Color(0xFF0B0A0F)
    val Surface = Color(0xFF121018)
    val SurfaceElevated = Color(0xFF191723)
    val SurfacePressed = Color(0xFF211E2D)
    val Border = Color(0xFF272432)
    val BorderStrong = Color(0xFF393448)

    val TextPrimary = Color(0xFFF4F0EA)
    val TextSecondary = Color(0xFFB3ADB8)
    val TextMuted = Color(0xFF7D7785)

    val Vermilion = Color(0xFFFF4D2E)
    val VermilionSoft = Color(0x22FF4D2E)
    val Gold = Color(0xFFF5C518)
    val GoldSoft = Color(0x22F5C518)
    val Mythic = Color(0xFFF43F5E)
    val Epic = Color(0xFFA855F7)
    val Rare = Color(0xFF38BDF8)
    val Emerald = Color(0xFF22C55E)
    val EmeraldSoft = Color(0x2222C55E)
    val Warning = Color(0xFFF59E0B)
    val WarningSoft = Color(0x22F59E0B)
}

private val ObsidianColorScheme = darkColorScheme(
    primary = ObsidianColors.Vermilion,
    onPrimary = Color(0xFFFFFFFF),
    primaryContainer = Color(0xFF4B150E),
    onPrimaryContainer = Color(0xFFFFDAD3),
    secondary = ObsidianColors.Gold,
    onSecondary = ObsidianColors.Background,
    secondaryContainer = Color(0xFF2B2219),
    onSecondaryContainer = ObsidianColors.TextPrimary,
    tertiary = ObsidianColors.Rare,
    onTertiary = ObsidianColors.Background,
    background = ObsidianColors.Background,
    onBackground = ObsidianColors.TextPrimary,
    surface = ObsidianColors.Surface,
    onSurface = ObsidianColors.TextPrimary,
    surfaceVariant = ObsidianColors.SurfaceElevated,
    onSurfaceVariant = ObsidianColors.TextSecondary,
    surfaceContainerLowest = Color(0xFF07060A),
    surfaceContainerLow = Color(0xFF100E15),
    surfaceContainer = ObsidianColors.Surface,
    surfaceContainerHigh = ObsidianColors.SurfaceElevated,
    surfaceContainerHighest = ObsidianColors.SurfacePressed,
    outline = ObsidianColors.BorderStrong,
    outlineVariant = ObsidianColors.Border,
    error = ObsidianColors.Mythic,
    onError = Color(0xFFFFFFFF),
    errorContainer = Color(0xFF4A1021),
    onErrorContainer = Color(0xFFFFD9E1),
    inverseSurface = Color(0xFFE9E4EE),
    inverseOnSurface = Color(0xFF1A1722)
)

private val ObsidianTypography = Typography(
    titleLarge = TextStyle(
        fontSize = 20.sp,
        fontWeight = FontWeight.Bold,
        letterSpacing = (-0.3).sp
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
        fontSize = 11.5.sp,
        fontWeight = FontWeight.Medium,
        letterSpacing = 0.25.sp
    ),
    displaySmall = TextStyle(
        fontSize = 21.sp,
        fontWeight = FontWeight.Bold,
        fontFamily = FontFamily.Monospace
    )
)

private val ObsidianShapes = Shapes(
    extraSmall = RoundedCornerShape(8.dp),
    small = RoundedCornerShape(12.dp),
    medium = RoundedCornerShape(16.dp),
    large = RoundedCornerShape(20.dp),
    extraLarge = RoundedCornerShape(28.dp)
)

@Composable
fun KyaraObsidianTheme(
    dynamicColor: Boolean = true,
    content: @Composable () -> Unit
) {
    val context = LocalContext.current
    val colorScheme = if (dynamicColor && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        dynamicDarkColorScheme(context)
    } else {
        ObsidianColorScheme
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
