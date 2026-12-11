package com.kyaramanager.mobile.ui.theme

import com.kyaramanager.mobile.R
import androidx.compose.ui.res.stringResource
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
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

object ObsidianColors {
    val Background = Color(0xFF090910)
    val Surface = Color(0xFF13121C)
    val SurfaceElevated = Color(0xFF1B1926)
    val SurfacePressed = Color(0xFF252233)
    val Border = Color(0x1FF4ECE8)
    val BorderStrong = Color(0x38F4ECE8)

    val TextPrimary = Color(0xFFF5F3F0)
    val TextSecondary = Color(0xFFB5B0BE)
    val TextMuted = Color(0xFF7D7888)

    val Violet = Color(0xFFB072FF)
    val Vermilion = Color(0xFFFF4D2E)
    val VermilionSoft = Color(0x26FF4D2E)
    val Gold = Color(0xFFF5C518)
    val GoldSoft = Color(0x26F5C518)
    val Mythic = Color(0xFFFF4D2E)
    val Epic = Color(0xFFB072FF)
    val Rare = Color(0xFF4D9BFF)
    val Emerald = Color(0xFF3FBF7F)
    val EmeraldSoft = Color(0x243FBF7F)
    val Warning = Color(0xFFFFB347)
    val WarningSoft = Color(0x26FFB347)
}

private val KyaraNocturneColorScheme = darkColorScheme(
    primary = Color(0xFFFF4D2E),
    onPrimary = Color(0xFFFFFFFF),
    primaryContainer = Color(0xFF3D1914),
    onPrimaryContainer = Color(0xFFFFDAD2),
    secondary = Color(0xFFF5C518),
    onSecondary = Color(0xFF1F1600),
    secondaryContainer = Color(0xFF28222F),
    onSecondaryContainer = Color(0xFFFFD95E),
    tertiary = Color(0xFF3FBF7F),
    onTertiary = Color(0xFF042113),
    tertiaryContainer = Color(0xFF113122),
    onTertiaryContainer = Color(0xFFB9F4D4),
    background = Color(0xFF090910),
    onBackground = Color(0xFFF5F3F0),
    surface = Color(0xFF13121C),
    onSurface = Color(0xFFF5F3F0),
    surfaceVariant = Color(0xFF1B1926),
    onSurfaceVariant = Color(0xFFB5B0BE),
    surfaceContainerLowest = Color(0xFF06060B),
    surfaceContainerLow = Color(0xFF0E0D15),
    surfaceContainer = Color(0xFF13121C),
    surfaceContainerHigh = Color(0xFF1B1926),
    surfaceContainerHighest = Color(0xFF252233),
    outline = Color(0x3DF4ECE8),
    outlineVariant = Color(0x1FF4ECE8),
    error = Color(0xFFFF5C72),
    onError = Color(0xFFFFFFFF),
    errorContainer = Color(0xFF4A1520),
    onErrorContainer = Color(0xFFFFD8DE),
    inverseSurface = Color(0xFFF5F3F0),
    inverseOnSurface = Color(0xFF13121C)
)

private val KyaraAlabasterColorScheme = lightColorScheme(
    primary = Color(0xFFE53E22),
    onPrimary = Color(0xFFFFFFFF),
    primaryContainer = Color(0xFFFFE5DF),
    onPrimaryContainer = Color(0xFF6B1406),
    secondary = Color(0xFFC48800),
    onSecondary = Color(0xFFFFFFFF),
    secondaryContainer = Color(0xFFFFF1C9),
    onSecondaryContainer = Color(0xFF4F3400),
    tertiary = Color(0xFF169C62),
    onTertiary = Color(0xFFFFFFFF),
    tertiaryContainer = Color(0xFFD5F5E4),
    onTertiaryContainer = Color(0xFF063B23),
    background = Color(0xFFFAF8F6),
    onBackground = Color(0xFF16131C),
    surface = Color(0xFFFFFFFF),
    onSurface = Color(0xFF16131C),
    surfaceVariant = Color(0xFFF3EFEA),
    onSurfaceVariant = Color(0xFF5D5666),
    surfaceContainerLowest = Color(0xFFFFFFFF),
    surfaceContainerLow = Color(0xFFFDFBF9),
    surfaceContainer = Color(0xFFFFFFFF),
    surfaceContainerHigh = Color(0xFFF4F0EC),
    surfaceContainerHighest = Color(0xFFEAE4DE),
    outline = Color(0x2B16131C),
    outlineVariant = Color(0x1716131C),
    error = Color(0xFFD9304F),
    onError = Color(0xFFFFFFFF),
    errorContainer = Color(0xFFFFE1E6),
    onErrorContainer = Color(0xFF590D1C),
    inverseSurface = Color(0xFF16131C),
    inverseOnSurface = Color(0xFFFAF8F6)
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
        lightTheme -> KyaraAlabasterColorScheme
        else -> KyaraNocturneColorScheme
    }
    MaterialTheme(
        colorScheme = colorScheme,
        typography = ObsidianTypography,
        shapes = ObsidianShapes,
        content = content
    )
}

@Composable
fun semanticGold(): Color =
    if (MaterialTheme.colorScheme.background.luminance() > 0.5f) Color(0xFFA66F00) else ObsidianColors.Gold

@Composable
fun semanticEmerald(): Color =
    if (MaterialTheme.colorScheme.background.luminance() > 0.5f) Color(0xFF0E7C4B) else ObsidianColors.Emerald

@Composable
fun semanticWarning(): Color =
    if (MaterialTheme.colorScheme.background.luminance() > 0.5f) Color(0xFFB45309) else ObsidianColors.Warning

fun rarityAccentColor(rarity: String): Color = when (rarity.uppercase()) {
    "M" -> ObsidianColors.Mythic
    "L" -> ObsidianColors.Gold
    "E" -> ObsidianColors.Epic
    "R" -> ObsidianColors.Rare
    "U" -> ObsidianColors.Emerald
    else -> ObsidianColors.TextMuted
}

@Composable
fun rarityLabel(rarity: String): String = when (rarity.uppercase()) {
    "M" -> stringResource(R.string.screen_rarity_mythic)
    "L" -> stringResource(R.string.screen_rarity_legendary)
    "E" -> stringResource(R.string.screen_rarity_epic)
    "R" -> stringResource(R.string.screen_rarity_rare)
    "U" -> stringResource(R.string.screen_rarity_uncommon)
    else -> stringResource(R.string.screen_rarity_common)
}
