package com.kyaramanager.mobile.ui.components

import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shadow
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import com.kyaramanager.mobile.core.PullEntry
import com.kyaramanager.mobile.ui.theme.ObsidianColors
import com.kyaramanager.mobile.ui.theme.rarityAccentColor
import androidx.compose.ui.platform.LocalConfiguration
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.sin

fun kyaraCardBorderBrush(rarity: String): Brush = when (rarity.uppercase()) {
    "M" -> Brush.linearGradient(
        colors = listOf(
            Color(0xFFFF4D2E),
            Color(0xFFF5C518),
            Color(0xFF3EE8B5),
            Color(0xFF4D9BFF),
            Color(0xFFB072FF),
            Color(0xFFFF54B0)
        )
    )
    "L" -> Brush.linearGradient(
        colors = listOf(
            Color(0xFFFFF0A0),
            Color(0xFFF5C518),
            Color(0xFFD98C00)
        )
    )
    "E" -> Brush.linearGradient(
        colors = listOf(
            Color(0xFFD7B3FF),
            Color(0xFFB072FF),
            Color(0xFF7C3AED)
        )
    )
    "R" -> Brush.linearGradient(
        colors = listOf(
            Color(0xFF7CC0FF),
            Color(0xFF4D9BFF)
        )
    )
    else -> {
        val c = rarityAccentColor(rarity)
        Brush.linearGradient(listOf(c.copy(alpha = 0.72f), c.copy(alpha = 0.45f)))
    }
}

@Composable
fun KyaraFullBleedCard(
    pull: PullEntry,
    modifier: Modifier = Modifier,
    compact: Boolean = false,
    onClick: (() -> Unit)? = null
) {
    val accent = rarityAccentColor(pull.rarity)
    val rarityUpper = pull.rarity.uppercase()
    val borderWidth: Dp = when (rarityUpper) {
        "M" -> 2.4.dp
        "L" -> 2.dp
        "E" -> 1.8.dp
        "R" -> 1.5.dp
        else -> 1.dp
    }
    val cardShape = RoundedCornerShape(14.dp)
    val borderBrush = remember(rarityUpper) { kyaraCardBorderBrush(rarityUpper) }
    val textShadow = remember {
        Shadow(color = Color(0xE0000000), offset = Offset(0f, 1.5f), blurRadius = 4f)
    }
    val seriesLabel = pull.series.takeIf { it.isNotBlank() } ?: pull.packName.takeIf { it.isNotBlank() } ?: "Kyara"
    val priceOrOwner = if (pull.medianPrice > 0) {
        "~${String.format(LocalConfiguration.current.locales[0], "%,d", pull.medianPrice).replace('\u00A0', ' ').replace('\u202F', ' ')} ◆"
    } else {
        pull.accountName
    }

    val clickableMod = if (onClick != null) Modifier.clickable(onClick = onClick) else Modifier
    var imageFailed by remember(pull.image) { mutableStateOf(false) }

    Box(
        modifier = modifier
            .aspectRatio(0.72f)
            .shadow(
                elevation = if (rarityUpper == "M" || rarityUpper == "L") 14.dp else 6.dp,
                shape = cardShape,
                ambientColor = accent.copy(alpha = 0.55f),
                spotColor = accent.copy(alpha = 0.55f)
            )
            .clip(cardShape)
            .background(Color(0xFF12111A))
            .then(clickableMod)
    ) {
        if (!pull.image.isNullOrBlank() && !imageFailed) {
            AsyncImage(
                model = pull.image,
                contentDescription = pull.name,
                contentScale = ContentScale.Crop,
                alignment = Alignment.TopCenter,
                onError = { imageFailed = true },
                modifier = Modifier.fillMaxSize()
            )
        } else {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .background(
                        Brush.verticalGradient(
                            listOf(accent.copy(alpha = 0.28f), Color(0xFF12111A))
                        )
                    ),
                contentAlignment = Alignment.Center
            ) {
                Text(
                    text = rarityUpper,
                    color = accent.copy(alpha = 0.8f),
                    fontSize = if (compact) 28.sp else 38.sp,
                    fontWeight = FontWeight.Black
                )
            }
        }

        // Top & bottom full-width gradient scrims over full-bleed art (no solid footer box!)
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .fillMaxHeight(0.32f)
                .align(Alignment.TopCenter)
                .background(
                    Brush.verticalGradient(
                        0f to Color(0xCC06050B),
                        0.65f to Color(0x5506050B),
                        1f to Color.Transparent
                    )
                )
        )
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .fillMaxHeight(0.32f)
                .align(Alignment.BottomCenter)
                .background(
                    Brush.verticalGradient(
                        0f to Color.Transparent,
                        0.35f to Color(0x5506050B),
                        1f to Color(0xE006050B)
                    )
                )
        )

        // Header: Character name top-left + Sleek dark-glass rarity gem top-right (replaces Kyara red circle)
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .align(Alignment.TopCenter)
                .padding(horizontal = if (compact) 8.dp else 12.dp, vertical = if (compact) 7.dp else 10.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            Text(
                text = pull.name,
                color = Color.White,
                fontSize = if (compact) 11.5.sp else 15.5.sp,
                fontWeight = FontWeight.ExtraBold,
                style = TextStyle(shadow = textShadow),
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                modifier = Modifier.weight(1f)
            )
            Surface(
                color = Color(0xD80A0912),
                border = BorderStroke(1.dp, accent),
                shape = RoundedCornerShape(7.dp)
            ) {
                Text(
                    text = rarityUpper,
                    color = accent,
                    fontSize = if (compact) 9.5.sp else 11.5.sp,
                    fontWeight = FontWeight.ExtraBold,
                    modifier = Modifier.padding(
                        horizontal = if (compact) 6.dp else 8.dp,
                        vertical = if (compact) 2.dp else 3.dp
                    )
                )
            }
        }

        // Footer: Series bottom-left + Gold value or account bottom-right directly inside artwork
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .align(Alignment.BottomCenter)
                .padding(horizontal = if (compact) 8.dp else 12.dp, vertical = if (compact) 7.dp else 10.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Text(
                text = seriesLabel,
                color = Color.White.copy(alpha = 0.92f),
                fontSize = if (compact) 9.5.sp else 11.5.sp,
                fontWeight = FontWeight.SemiBold,
                style = TextStyle(shadow = textShadow),
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                modifier = Modifier.weight(1f)
            )
            if (priceOrOwner.isNotBlank()) {
                Text(
                    text = priceOrOwner,
                    color = if (pull.medianPrice > 0) ObsidianColors.Gold else Color.White.copy(alpha = 0.88f),
                    fontSize = if (compact) 9.5.sp else 11.5.sp,
                    fontWeight = FontWeight.Bold,
                    fontFamily = if (pull.medianPrice > 0) FontFamily.Monospace else FontFamily.SansSerif,
                    style = TextStyle(shadow = textShadow),
                    maxLines = 1
                )
            }
        }

        // Iridescent / Rarity frame border drawn cleanly over clipped corners
        Box(
            modifier = Modifier
                .fillMaxSize()
                .border(borderWidth, borderBrush, cardShape)
        )
    }
}

/**
 * Animated rarity halo rendered behind an opened/zoomed Kyara card:
 * - M (Mythic): 2 warm/cool gradient orbs orbiting behind the card
 * - L (Legendary): homogeneous golden solar radiance
 * - E (Epic): misty violet fog halo
 * - R (Rare): soft cool blue ambient light
 */
@Composable
fun KyaraCardRarityAura(
    rarity: String,
    modifier: Modifier = Modifier
) {
    val animationsActive = rememberAnimationsActive()
    val upper = rarity.uppercase()
    if (upper != "M" && upper != "L" && upper != "E" && upper != "R") return

    val phase = if (animationsActive) {
        val inf = rememberInfiniteTransition(label = "cardRarityAura")
        val p by inf.animateFloat(
            initialValue = 0f,
            targetValue = (2.0 * PI).toFloat(),
            animationSpec = infiniteRepeatable(
                animation = tween(durationMillis = if (upper == "M") 5200 else 3800, easing = LinearEasing),
                repeatMode = RepeatMode.Restart
            ),
            label = "auraAngle"
        )
        p
    } else {
        0.6f
    }

    val pulse = if (animationsActive && (upper == "L" || upper == "E")) {
        val inf = rememberInfiniteTransition(label = "cardPulseAura")
        val v by inf.animateFloat(
            initialValue = 0.88f,
            targetValue = 1.08f,
            animationSpec = infiniteRepeatable(
                animation = tween(durationMillis = 2200, easing = FastOutSlowInEasing),
                repeatMode = RepeatMode.Reverse
            ),
            label = "pulseScale"
        )
        v
    } else {
        1f
    }

    Canvas(modifier = modifier) {
        val cx = size.width / 2f
        val cy = size.height / 2f
        val minDim = minOf(size.width, size.height)

        when (upper) {
            "M" -> {
                val orbitRx = size.width * 0.24f
                val orbitRy = size.height * 0.14f
                val orb1 = Offset(cx + orbitRx * cos(phase), cy + orbitRy * sin(phase))
                val orb2 = Offset(cx + orbitRx * cos(phase + PI.toFloat()), cy + orbitRy * sin(phase + PI.toFloat()))
                val r = minDim * 0.52f
                drawCircle(
                    brush = Brush.radialGradient(
                        colors = listOf(Color(0xB8F5C518), Color(0x70FF4D2E), Color.Transparent),
                        center = orb1,
                        radius = r
                    ),
                    radius = r,
                    center = orb1
                )
                drawCircle(
                    brush = Brush.radialGradient(
                        colors = listOf(Color(0xB84D9BFF), Color(0x70B072FF), Color.Transparent),
                        center = orb2,
                        radius = r
                    ),
                    radius = r,
                    center = orb2
                )
            }
            "L" -> {
                val r = minDim * 0.62f * pulse
                drawCircle(
                    brush = Brush.radialGradient(
                        colors = listOf(Color(0xCCFFE066), Color(0x88F5C518), Color(0x28D97706), Color.Transparent),
                        center = Offset(cx, cy),
                        radius = r
                    ),
                    radius = r,
                    center = Offset(cx, cy)
                )
            }
            "E" -> {
                val r = minDim * 0.58f * pulse
                drawCircle(
                    brush = Brush.radialGradient(
                        colors = listOf(Color(0x99B072FF), Color(0x457C3AED), Color.Transparent),
                        center = Offset(cx, cy),
                        radius = r
                    ),
                    radius = r,
                    center = Offset(cx, cy)
                )
            }
            "R" -> {
                val r = minDim * 0.50f
                drawCircle(
                    brush = Brush.radialGradient(
                        colors = listOf(Color(0x664D9BFF), Color.Transparent),
                        center = Offset(cx, cy),
                        radius = r
                    ),
                    radius = r,
                    center = Offset(cx, cy)
                )
            }
        }
    }
}
