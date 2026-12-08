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
    val Background = Color(0xFF0A0914)
    val Surface = Color(0xFF171628)
    val SurfaceElevated = Color(0xFF201E36)
    val SurfacePressed = Color(0xFF2A2845)
    val Border = Color(0xFF2E2B48)
    val BorderStrong = Color(0xFF433E68)

    val TextPrimary = Color(0xFFF6F3FA)
    val TextSecondary = Color(0xFFBFB9CE)
    val TextMuted = Color(0xFF88819C)

    val Vermilion = Color(0xFFFF5E45)
    val VermilionSoft = Color(0x26FF5E45)
    val Gold = Color(0xFFF5C542)
    val GoldSoft = Color(0x26F5C542)
    val Mythic = Color(0xFFF43F5E)
    val Epic = Color(0xFFB36BFF)
    val Rare = Color(0xFF4ADEDE)
    val Emerald = Color(0xFF2ED47A)
    val EmeraldSoft = Color(0x262ED47A)
    val Warning = Color(0xFFF59E0B)
    val WarningSoft = Color(0x26F59E0B)
}

private val ObsidianColorScheme = darkColorScheme(
    primary = ObsidianColors.Vermilion,
    onPrimary = Color(0xFFFFFFFF),
    primaryContainer = Color(0xFF5A1E1B),
    onPrimaryContainer = Color(0xFFFFDAD3),
    secondary = ObsidianColors.Gold,
    onSecondary = ObsidianColors.Background,
    secondaryContainer = Color(0xFF322618),
    onSecondaryContainer = Color(0xFFFFEAB5),
    tertiary = ObsidianColors.Rare,
    onTertiary = ObsidianColors.Background,
    tertiaryContainer = Color(0xFF16363D),
    onTertiaryContainer = Color(0xFFC2F8F8),
    background = ObsidianColors.Background,
    onBackground = ObsidianColors.TextPrimary,
    surface = ObsidianColors.Surface,
    onSurface = ObsidianColors.TextPrimary,
    surfaceVariant = ObsidianColors.SurfaceElevated,
    onSurfaceVariant = ObsidianColors.TextSecondary,
    surfaceContainerLowest = Color(0xFF07060F),
    surfaceContainerLow = Color(0xFF121120),
    surfaceContainer = ObsidianColors.Surface,
    surfaceContainerHigh = ObsidianColors.SurfaceElevated,
    surfaceContainerHighest = ObsidianColors.SurfacePressed,
    outline = ObsidianColors.BorderStrong,
    outlineVariant = ObsidianColors.Border,
    error = ObsidianColors.Mythic,
    onError = Color(0xFFFFFFFF),
    errorContainer = Color(0xFF511226),
    onErrorContainer = Color(0xFFFFD9E1),
    inverseSurface = Color(0xFFEEEAF8),
    inverseOnSurface = Color(0xFF181626)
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
    extraSmall = RoundedCornerShape(10.dp),
    small = RoundedCornerShape(14.dp),
    medium = RoundedCornerShape(20.dp),
    large = RoundedCornerShape(24.dp),
    extraLarge = RoundedCornerShape(28.dp)
)

@Composable
fun KyaraObsidianTheme(
    dynamicColor: Boolean = false,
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
