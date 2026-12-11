package com.kyaramanager.mobile.ui.components

import android.content.Context
import android.os.PowerManager
import android.provider.Settings
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.ui.Alignment
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.PlatformTextStyle
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import coil.compose.AsyncImage
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonColors
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.delay
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.sin

data class ExpressiveConnectedItem(
    val label: String,
    val icon: ImageVector,
    val enabled: Boolean = true,
    val onClick: () -> Unit
)

@Composable
fun rememberReducedMotion(): Boolean {
    val context = LocalContext.current
    return remember(context) {
        val powerSave = runCatching {
            (context.getSystemService(Context.POWER_SERVICE) as? PowerManager)?.isPowerSaveMode == true
        }.getOrDefault(false)
        val animScale = runCatching {
            Settings.Global.getFloat(context.contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f)
        }.getOrDefault(1f)
        powerSave || animScale <= 0f
    }
}

/**
 * Material 3 Expressive linear progress bar that rests completely calm and ripples with an
 * organic sinusoidal wave ONLY when progress changes (+1 / -1) or an active task is running.
 */
@Composable
fun ExpressiveWavyProgressIndicator(
    progress: Float,
    color: Color = MaterialTheme.colorScheme.primary,
    trackColor: Color = MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.42f),
    modifier: Modifier = Modifier,
    wavelength: Dp = 20.dp,
    amplitude: Dp = 2.6.dp,
    strokeWidth: Dp = 3.8.dp,
    animateWave: Boolean = false
) {
    val clampedProgress = progress.coerceIn(0f, 1f)
    val animationsActive = rememberAnimationsActive()
    var lastObservedProgress by remember { mutableFloatStateOf(clampedProgress) }
    var changeBurst by remember { mutableStateOf(false) }

    LaunchedEffect(clampedProgress) {
        if (abs(clampedProgress - lastObservedProgress) > 0.001f) {
            lastObservedProgress = clampedProgress
            changeBurst = true
            delay(1_150L)
            changeBurst = false
        }
    }

    val animatedProgress by animateFloatAsState(
        targetValue = clampedProgress,
        animationSpec = spring(dampingRatio = Spring.DampingRatioLowBouncy, stiffness = Spring.StiffnessMediumLow),
        label = "wavyProgress"
    )
    val isWaving = (changeBurst || animateWave) && animationsActive
    val waveFactor by animateFloatAsState(
        targetValue = if (isWaving) 1f else 0f,
        animationSpec = spring(dampingRatio = Spring.DampingRatioNoBouncy, stiffness = Spring.StiffnessMediumLow),
        label = "wavyAmplitude"
    )
    val phase = if (waveFactor > 0.01f && animationsActive) {
        val transition = rememberInfiniteTransition(label = "wavyPhase")
        val p by transition.animateFloat(
            initialValue = 0f,
            targetValue = (2f * PI).toFloat(),
            animationSpec = infiniteRepeatable(animation = tween(1450, easing = LinearEasing), repeatMode = RepeatMode.Restart),
            label = "waveShift"
        )
        p
    } else {
        0f
    }
    val wavePath = remember { Path() }

    Canvas(modifier = modifier.height(12.dp)) {
        val w = size.width
        val cy = size.height / 2f
        val strokePx = strokeWidth.toPx()
        val halfStroke = strokePx * 0.5f
        val waveLenPx = wavelength.toPx().coerceAtLeast(10f)
        val gapPx = 5.dp.toPx()
        val maxAmp = ((size.height - strokePx) / 2f).coerceAtLeast(1f)
        val baseAmpPx = amplitude.toPx().coerceAtMost(maxAmp)
        val activeEnd = (w * animatedProgress).coerceIn(0f, w)

        val trackStart = if (activeEnd > 1f) (activeEnd + gapPx).coerceAtMost(w - halfStroke) else halfStroke
        if (trackStart < w - halfStroke) {
            drawLine(
                color = trackColor,
                start = Offset(trackStart, cy),
                end = Offset(w - halfStroke, cy),
                strokeWidth = strokePx,
                cap = StrokeCap.Round
            )
            drawCircle(
                color = color.copy(alpha = 0.72f),
                radius = strokePx * 0.48f,
                center = Offset(w - halfStroke, cy)
            )
        }

        if (activeEnd > 1.5f) {
            if (waveFactor <= 0.01f) {
                drawLine(
                    color = color,
                    start = Offset(halfStroke, cy),
                    end = Offset(activeEnd.coerceAtLeast(halfStroke), cy),
                    strokeWidth = strokePx,
                    cap = StrokeCap.Round
                )
            } else {
                val ampScale = if (animatedProgress >= 0.99f) 0.25f else 1f
                val ampPx = baseAmpPx * ampScale * waveFactor
                wavePath.rewind()
                var x = halfStroke
                var first = true
                while (x <= activeEnd) {
                    val startTaper = ((x - halfStroke) / 6f).coerceIn(0f, 1f)
                    val endTaper = ((activeEnd - x) / 8f).coerceIn(0f, 1f)
                    val y = cy + ampPx * minOf(startTaper, endTaper) * sin((x / waveLenPx) * (2f * PI).toFloat() - phase)
                    if (first) {
                        wavePath.moveTo(x, y)
                        first = false
                    } else {
                        wavePath.lineTo(x, y)
                    }
                    x += 3f
                }
                wavePath.lineTo(activeEnd, cy)
                drawPath(
                    path = wavePath,
                    color = color,
                    style = Stroke(width = strokePx, cap = StrokeCap.Round, join = StrokeJoin.Round)
                )
            }
        }
    }
}

/**
 * Material 3 Expressive Circular Progress Ring for hero gauges (e.g. Pitié Mythique).
 * Completely calm at rest; ripples briefly as a circular wavy ring when progress changes.
 */
@Composable
fun ExpressiveCircularWavyProgressIndicator(
    progress: Float,
    color: Color = MaterialTheme.colorScheme.secondary,
    trackColor: Color = MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.45f),
    modifier: Modifier = Modifier,
    strokeWidth: Dp = 4.5.dp,
    amplitude: Dp = 2.0.dp,
    lobes: Int = 10,
    animateWave: Boolean = false
) {
    val clampedProgress = progress.coerceIn(0f, 1f)
    val animationsActive = rememberAnimationsActive()
    var lastObservedProgress by remember { mutableFloatStateOf(clampedProgress) }
    var changeBurst by remember { mutableStateOf(false) }

    LaunchedEffect(clampedProgress) {
        if (abs(clampedProgress - lastObservedProgress) > 0.001f) {
            lastObservedProgress = clampedProgress
            changeBurst = true
            delay(1_150L)
            changeBurst = false
        }
    }

    val animatedProgress by animateFloatAsState(
        targetValue = clampedProgress,
        animationSpec = spring(dampingRatio = Spring.DampingRatioLowBouncy, stiffness = Spring.StiffnessLow),
        label = "circularWavyProgress"
    )
    val isWaving = (changeBurst || animateWave) && animationsActive
    val waveFactor by animateFloatAsState(
        targetValue = if (isWaving) 1f else 0f,
        animationSpec = spring(dampingRatio = Spring.DampingRatioNoBouncy, stiffness = Spring.StiffnessMediumLow),
        label = "circWaveAmp"
    )
    val phase = if (waveFactor > 0.01f && animationsActive) {
        val transition = rememberInfiniteTransition(label = "circWavyPhase")
        val p by transition.animateFloat(
            initialValue = 0f,
            targetValue = (2f * PI).toFloat(),
            animationSpec = infiniteRepeatable(animation = tween(1800, easing = LinearEasing), repeatMode = RepeatMode.Restart),
            label = "circWaveShift"
        )
        p
    } else {
        0f
    }
    val activePath = remember { Path() }

    Canvas(modifier = modifier) {
        val strokePx = strokeWidth.toPx()
        val maxAmpPx = amplitude.toPx()
        val inset = strokePx / 2f + maxAmpPx * 0.4f
        val diameter = (minOf(size.width, size.height) - inset * 2f).coerceAtLeast(12f)
        val cx = size.width / 2f
        val cy = size.height / 2f
        val baseR = diameter / 2f
        val topLeft = Offset(cx - baseR, cy - baseR)
        val arcSize = Size(diameter, diameter)

        drawArc(
            color = trackColor,
            startAngle = -90f,
            sweepAngle = 360f,
            useCenter = false,
            topLeft = topLeft,
            size = arcSize,
            style = Stroke(width = strokePx, cap = StrokeCap.Round)
        )

        if (animatedProgress > 0.004f) {
            if (waveFactor <= 0.01f) {
                drawArc(
                    color = color,
                    startAngle = -90f,
                    sweepAngle = 360f * animatedProgress,
                    useCenter = false,
                    topLeft = topLeft,
                    size = arcSize,
                    style = Stroke(width = strokePx, cap = StrokeCap.Round)
                )
            } else {
                val ampPx = maxAmpPx * waveFactor
                val sweepRad = animatedProgress * (2f * PI).toFloat()
                val arcSteps = (animatedProgress * 96f).toInt().coerceAtLeast(14)
                activePath.rewind()
                for (i in 0..arcSteps) {
                    val frac = i.toFloat() / arcSteps
                    val localTheta = frac * sweepRad
                    val taper = if (animatedProgress >= 0.99f) 0.4f else minOf(frac * 5f, (1f - frac) * 5f, 1f)
                    val r = baseR + ampPx * taper * sin(lobes * localTheta - phase)
                    val angle = localTheta - (PI / 2f).toFloat()
                    val px = cx + r * cos(angle)
                    val py = cy + r * sin(angle)
                    if (i == 0) activePath.moveTo(px, py) else activePath.lineTo(px, py)
                }
                drawPath(
                    path = activePath,
                    color = color,
                    style = Stroke(width = strokePx, cap = StrokeCap.Round, join = StrokeJoin.Round)
                )
            }
        }
    }
}

/**
 * Official Material 3 Expressive Standard Button Group (`m3.material.io/components/button-groups`):
 * Uniform pill corners (24.dp) when unselected; morphs symmetrically on all 4 corners into an
 * expressive rounded square (12.dp) when selected, with bouncy width emphasis and press squish.
 */
@Composable
fun <T> ExpressiveMorphingSegmentedRow(
    items: List<Pair<T, String>>,
    selected: T,
    onSelect: (T) -> Unit,
    modifier: Modifier = Modifier
) {
    val cs = MaterialTheme.colorScheme
    val haptics = LocalHapticFeedback.current
    Row(
        modifier = modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(6.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        items.forEach { (value, label) ->
            val isSelected = value == selected
            val interactionSource = remember { MutableInteractionSource() }
            val pressed by interactionSource.collectIsPressedAsState()

            val cornerRadius by animateDpAsState(
                targetValue = when {
                    pressed -> 10.dp
                    isSelected -> 13.dp
                    else -> 24.dp
                },
                animationSpec = ExpressiveMotion.spatialDp,
                label = "stdBtnGroupCorner"
            )
            val weightAnim by animateFloatAsState(
                targetValue = if (isSelected) 1.12f else 0.95f,
                animationSpec = ExpressiveMotion.spatialFloat,
                label = "stdBtnGroupWeight"
            )
            val pressScale by animateFloatAsState(
                targetValue = if (pressed) 0.95f else 1f,
                animationSpec = ExpressiveMotion.spatialFloat,
                label = "stdBtnGroupScale"
            )
            val bgColor by animateColorAsState(
                targetValue = if (isSelected) cs.primaryContainer else cs.surfaceContainerHigh.copy(alpha = 0.85f),
                animationSpec = tween(180),
                label = "stdBtnGroupBg"
            )
            val borderColor by animateColorAsState(
                targetValue = if (isSelected) cs.primary.copy(alpha = 0.72f) else cs.outlineVariant,
                animationSpec = tween(180),
                label = "stdBtnGroupBorder"
            )
            val fgColor by animateColorAsState(
                targetValue = if (isSelected) cs.onPrimaryContainer else cs.onSurfaceVariant,
                animationSpec = tween(180),
                label = "stdBtnGroupFg"
            )

            val shape = RoundedCornerShape(cornerRadius)

            Box(
                contentAlignment = Alignment.Center,
                modifier = Modifier
                    .weight(weightAnim)
                    .height(40.dp)
                    .graphicsLayer { scaleX = pressScale; scaleY = pressScale }
                    .clip(shape)
                    .background(bgColor)
                    .border(1.dp, borderColor, shape)
                    .clickable(
                        interactionSource = interactionSource,
                        indication = null
                    ) {
                        if (!isSelected) {
                            haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                            onSelect(value)
                        }
                    }
                    .padding(horizontal = 8.dp)
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.Center
                ) {
                    if (isSelected) {
                        Icon(
                            imageVector = Icons.Rounded.Check,
                            contentDescription = null,
                            tint = cs.primary,
                            modifier = Modifier.size(14.dp)
                        )
                        Spacer(Modifier.width(4.dp))
                    }
                    Text(
                        text = label,
                        color = fgColor,
                        fontSize = 12.sp,
                        fontWeight = if (isSelected) FontWeight.Bold else FontWeight.Medium,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
            }
        }
    }
}

@Composable
fun ExpressiveWavyLoadingBar(
    color: Color = MaterialTheme.colorScheme.primary,
    trackColor: Color = MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.28f),
    modifier: Modifier = Modifier
) {
    val animationsActive = rememberAnimationsActive()
    val shift = if (animationsActive) {
        val transition = rememberInfiniteTransition(label = "wavyIndeterminate")
        val s by transition.animateFloat(
            initialValue = 0f,
            targetValue = 1f,
            animationSpec = infiniteRepeatable(animation = tween(1150, easing = LinearEasing), repeatMode = RepeatMode.Restart),
            label = "indeterminateShift"
        )
        s
    } else {
        0.5f
    }
    val wavePath = remember { Path() }

    Canvas(modifier = modifier.height(6.dp)) {
        val w = size.width
        val cy = size.height / 2f
        val strokePx = 3.dp.toPx()
        val waveLenPx = 18.dp.toPx()
        val ampPx = 1.6.dp.toPx()
        drawLine(color = trackColor, start = Offset(0f, cy), end = Offset(w, cy), strokeWidth = strokePx, cap = StrokeCap.Round)

        val segWidth = w * 0.42f
        val segStart = (shift * (w + segWidth)) - segWidth
        val clampedStart = segStart.coerceIn(0f, w)
        val clampedEnd = (segStart + segWidth).coerceIn(0f, w)
        if (clampedEnd - clampedStart > 2f) {
            wavePath.rewind()
            var x = clampedStart
            var first = true
            val phase = shift * (4f * PI).toFloat()
            while (x <= clampedEnd) {
                val y = cy + ampPx * sin((x / waveLenPx) * (2f * PI).toFloat() - phase)
                if (first) { wavePath.moveTo(x, y); first = false } else wavePath.lineTo(x, y)
                x += 3f
            }
            drawPath(path = wavePath, color = color, style = Stroke(width = strokePx, cap = StrokeCap.Round, join = StrokeJoin.Round))
        }
    }
}

@Composable
fun ExpressiveButton(
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    colors: ButtonColors = ButtonDefaults.buttonColors(),
    contentPadding: PaddingValues = ButtonDefaults.ContentPadding,
    content: @Composable RowScope.() -> Unit
) {
    val haptics = LocalHapticFeedback.current
    val interactionSource = remember { MutableInteractionSource() }
    val pressed by interactionSource.collectIsPressedAsState()
    val corner by animateDpAsState(
        targetValue = if (pressed) 10.dp else 24.dp,
        animationSpec = spring(dampingRatio = Spring.DampingRatioMediumBouncy, stiffness = Spring.StiffnessMedium),
        label = "btnCorner"
    )
    val scale by animateFloatAsState(
        targetValue = if (pressed) 0.965f else 1f,
        animationSpec = spring(dampingRatio = Spring.DampingRatioMediumBouncy, stiffness = Spring.StiffnessMedium),
        label = "btnScale"
    )
    Button(
        onClick = {
            haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
            onClick()
        },
        enabled = enabled,
        shape = RoundedCornerShape(corner),
        colors = colors,
        contentPadding = contentPadding,
        interactionSource = interactionSource,
        modifier = modifier.graphicsLayer { scaleX = scale; scaleY = scale },
        content = content
    )
}

@Composable
fun ExpressiveTonalButton(
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    colors: ButtonColors = ButtonDefaults.filledTonalButtonColors(),
    contentPadding: PaddingValues = PaddingValues(horizontal = 12.dp, vertical = 8.dp),
    content: @Composable RowScope.() -> Unit
) {
    val haptics = LocalHapticFeedback.current
    val interactionSource = remember { MutableInteractionSource() }
    val pressed by interactionSource.collectIsPressedAsState()
    val corner by animateDpAsState(
        targetValue = if (pressed) 10.dp else 24.dp,
        animationSpec = spring(dampingRatio = Spring.DampingRatioMediumBouncy, stiffness = Spring.StiffnessMedium),
        label = "tonalCorner"
    )
    val scale by animateFloatAsState(
        targetValue = if (pressed) 0.965f else 1f,
        animationSpec = spring(dampingRatio = Spring.DampingRatioMediumBouncy, stiffness = Spring.StiffnessMedium),
        label = "tonalScale"
    )
    FilledTonalButton(
        onClick = {
            haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
            onClick()
        },
        enabled = enabled,
        shape = RoundedCornerShape(corner),
        colors = colors,
        contentPadding = contentPadding,
        interactionSource = interactionSource,
        modifier = modifier.graphicsLayer { scaleX = scale; scaleY = scale },
        content = content
    )
}

@Composable
fun ExpressiveConnectedButtonRow(
    items: List<ExpressiveConnectedItem>,
    modifier: Modifier = Modifier
) {
    val haptics = LocalHapticFeedback.current
    Row(
        modifier = modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(3.dp)
    ) {
        items.forEachIndexed { idx, item ->
            val interactionSource = remember { MutableInteractionSource() }
            val pressed by interactionSource.collectIsPressedAsState()
            val corner by animateDpAsState(
                targetValue = if (pressed) 18.dp else 6.dp,
                animationSpec = ExpressiveMotion.spatialDp,
                label = "connInner"
            )
            val weightAnim by animateFloatAsState(
                targetValue = if (pressed) 1.16f else 1f,
                animationSpec = ExpressiveMotion.spatialFloat,
                label = "connWeight"
            )
            val scale by animateFloatAsState(
                targetValue = if (pressed) 0.98f else 1f,
                animationSpec = ExpressiveMotion.spatialFloat,
                label = "connScale"
            )
            val startCorner = if (idx == 0) 24.dp else corner
            val endCorner = if (idx == items.lastIndex) 24.dp else corner
            FilledTonalButton(
                onClick = {
                    haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                    item.onClick()
                },
                enabled = item.enabled,
                colors = ButtonDefaults.filledTonalButtonColors(
                    containerColor = MaterialTheme.colorScheme.surfaceContainerHigh,
                    contentColor = MaterialTheme.colorScheme.onSurface
                ),
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                shape = RoundedCornerShape(
                    topStart = startCorner,
                    bottomStart = startCorner,
                    topEnd = endCorner,
                    bottomEnd = endCorner
                ),
                contentPadding = PaddingValues(horizontal = 10.dp, vertical = 8.dp),
                interactionSource = interactionSource,
                modifier = Modifier
                    .weight(weightAnim)
                    .graphicsLayer { scaleX = scale; scaleY = scale }
            ) {
                Icon(
                    item.icon,
                    contentDescription = null,
                    tint = MaterialTheme.colorScheme.primary,
                    modifier = Modifier.size(16.dp)
                )
                Spacer(Modifier.width(5.dp))
                Text(item.label, fontSize = 12.sp, fontWeight = FontWeight.SemiBold, maxLines = 1)
            }
        }
    }
}

@Composable
fun ExpressiveSwitch(
    checked: Boolean,
    onCheckedChange: (Boolean) -> Unit,
    modifier: Modifier = Modifier
) {
    val haptics = LocalHapticFeedback.current
    Switch(
        checked = checked,
        onCheckedChange = {
            haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
            onCheckedChange(it)
        },
        modifier = modifier,
        thumbContent = {
            Icon(
                imageVector = if (checked) Icons.Rounded.Check else Icons.Rounded.Close,
                contentDescription = null,
                modifier = Modifier.size(SwitchDefaults.IconSize)
            )
        }
    )
}

@Suppress("DEPRECATION")
@Composable
fun AccountAvatar(
    name: String,
    avatarUrl: String?,
    size: Dp = 24.dp,
    containerColor: Color = MaterialTheme.colorScheme.primaryContainer,
    contentColor: Color = MaterialTheme.colorScheme.primary,
    modifier: Modifier = Modifier
) {
    val initial = name.trim().firstOrNull()?.uppercaseChar()?.toString() ?: "K"
    var loadFailed by remember(avatarUrl) { mutableStateOf(false) }
    Box(
        modifier = modifier
            .size(size)
            .clip(CircleShape)
            .background(containerColor),
        contentAlignment = Alignment.Center
    ) {
        if (!avatarUrl.isNullOrBlank() && !loadFailed) {
            AsyncImage(
                model = avatarUrl,
                contentDescription = name,
                contentScale = ContentScale.Crop,
                onError = { loadFailed = true },
                modifier = Modifier.fillMaxSize()
            )
        } else {
            val fontSp = (size.value * 0.54f).sp
            Text(
                text = initial,
                color = contentColor,
                fontWeight = FontWeight.ExtraBold,
                textAlign = TextAlign.Center,
                maxLines = 1,
                style = TextStyle(
                    fontSize = fontSp,
                    lineHeight = fontSp,
                    platformStyle = PlatformTextStyle(includeFontPadding = false)
                )
            )
        }
    }
}
