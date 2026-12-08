package com.kyaramanager.mobile.ui.components

import android.content.Context
import android.os.PowerManager
import android.provider.Settings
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
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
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
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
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
import kotlin.math.PI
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

@Composable
fun ExpressiveWavyProgressIndicator(
    progress: Float,
    color: Color = MaterialTheme.colorScheme.primary,
    trackColor: Color = MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.35f),
    modifier: Modifier = Modifier,
    wavelength: Dp = 20.dp,
    amplitude: Dp = 2.4.dp,
    strokeWidth: Dp = 3.5.dp,
    animateWave: Boolean = false
) {
    val reducedMotion = rememberReducedMotion()
    val animatedProgress by animateFloatAsState(
        targetValue = progress.coerceIn(0f, 1f),
        animationSpec = spring(dampingRatio = Spring.DampingRatioLowBouncy, stiffness = Spring.StiffnessMediumLow),
        label = "wavyProgress"
    )
    val phase = if (animateWave && !reducedMotion) {
        val transition = rememberInfiniteTransition(label = "wavyPhase")
        val p by transition.animateFloat(
            initialValue = 0f,
            targetValue = (2f * PI).toFloat(),
            animationSpec = infiniteRepeatable(animation = tween(1200, easing = LinearEasing), repeatMode = RepeatMode.Restart),
            label = "waveShift"
        )
        p
    } else {
        0f
    }

    Canvas(modifier = modifier.height(10.dp)) {
        val w = size.width
        val cy = size.height / 2f
        val strokePx = strokeWidth.toPx()
        val waveLenPx = wavelength.toPx().coerceAtLeast(8f)
        val gapPx = 4.dp.toPx()
        val ampScale = when {
            animatedProgress <= 0.02f -> 0f
            animatedProgress >= 0.99f -> 0.15f
            else -> 1f
        }
        val ampPx = (amplitude.toPx() * ampScale).coerceAtMost((size.height - strokePx) / 2f)
        val activeEnd = (w * animatedProgress).coerceIn(0f, w)

        val trackStart = (activeEnd + if (activeEnd > 0f) gapPx else 0f).coerceAtMost(w)
        if (trackStart < w - strokePx) {
            drawLine(
                color = trackColor,
                start = Offset(trackStart, cy),
                end = Offset(w - strokePx / 2f, cy),
                strokeWidth = strokePx,
                cap = StrokeCap.Round
            )
            drawCircle(
                color = color.copy(alpha = 0.7f),
                radius = strokePx * 0.48f,
                center = Offset(w - strokePx / 2f, cy)
            )
        }

        if (activeEnd > 1f) {
            val path = Path()
            val stepPx = 3f
            var x = 0f
            var first = true
            while (x <= activeEnd) {
                val edgeTaper = ((activeEnd - x) / 8f).coerceIn(0f, 1f)
                val y = cy + ampPx * edgeTaper * sin((x / waveLenPx) * (2f * PI).toFloat() - phase)
                if (first) {
                    path.moveTo(x, y)
                    first = false
                } else {
                    path.lineTo(x, y)
                }
                x += stepPx
            }
            if (x - stepPx < activeEnd) {
                path.lineTo(activeEnd, cy)
            }
            drawPath(
                path = path,
                color = color,
                style = Stroke(width = strokePx, cap = StrokeCap.Round, join = StrokeJoin.Round)
            )
        }
    }
}

@Composable
fun ExpressiveWavyLoadingBar(
    color: Color = MaterialTheme.colorScheme.primary,
    trackColor: Color = MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.25f),
    modifier: Modifier = Modifier
) {
    val reducedMotion = rememberReducedMotion()
    val shift = if (!reducedMotion) {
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
            val path = Path()
            var x = clampedStart
            var first = true
            val phase = shift * (4f * PI).toFloat()
            while (x <= clampedEnd) {
                val y = cy + ampPx * sin((x / waveLenPx) * (2f * PI).toFloat() - phase)
                if (first) { path.moveTo(x, y); first = false } else path.lineTo(x, y)
                x += 3f
            }
            drawPath(path = path, color = color, style = Stroke(width = strokePx, cap = StrokeCap.Round, join = StrokeJoin.Round))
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
                Icon(item.icon, contentDescription = null, modifier = Modifier.size(16.dp))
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
