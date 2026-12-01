package com.kyaramanager.mobile.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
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
    onPrimary = ObsidianColors.TextPrimary,
    secondary = ObsidianColors.Gold,
    onSecondary = ObsidianColors.Background,
    background = ObsidianColors.Background,
    onBackground = ObsidianColors.TextPrimary,
    surface = ObsidianColors.Surface,
    onSurface = ObsidianColors.TextPrimary,
    surfaceVariant = ObsidianColors.SurfaceElevated,
    onSurfaceVariant = ObsidianColors.TextSecondary,
    outline = ObsidianColors.Border,
    error = ObsidianColors.Mythic,
    onError = ObsidianColors.TextPrimary
)

private val ObsidianTypography = Typography(
    titleLarge = TextStyle(
        fontSize = 19.sp,
        fontWeight = FontWeight.Bold,
        letterSpacing = (-0.3).sp,
        color = ObsidianColors.TextPrimary
    ),
    titleMedium = TextStyle(
        fontSize = 15.sp,
        fontWeight = FontWeight.SemiBold,
        letterSpacing = (-0.2).sp,
        color = ObsidianColors.TextPrimary
    ),
    bodyMedium = TextStyle(
        fontSize = 13.5.sp,
        fontWeight = FontWeight.Normal,
        lineHeight = 19.sp,
        color = ObsidianColors.TextSecondary
    ),
    labelMedium = TextStyle(
        fontSize = 11.5.sp,
        fontWeight = FontWeight.Medium,
        letterSpacing = 0.2.sp,
        color = ObsidianColors.TextSecondary
    ),
    displaySmall = TextStyle(
        fontSize = 20.sp,
        fontWeight = FontWeight.Bold,
        fontFamily = FontFamily.Monospace,
        color = ObsidianColors.TextPrimary
    )
)

@Composable
fun KyaraObsidianTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = ObsidianColorScheme,
        typography = ObsidianTypography,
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
