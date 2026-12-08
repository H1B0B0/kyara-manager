package com.kyaramanager.mobile.ui.components

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.sin

/**
 * Material 3 Expressive spring physics tokens (spatial specs slightly underdamped for bounce,
 * effect specs critically damped to prevent alpha/color overshoot).
 */
object ExpressiveMotion {
    val spatialFloat = spring<Float>(
        dampingRatio = Spring.DampingRatioLowBouncy,
        stiffness = Spring.StiffnessMediumLow
    )
    val spatialDp = spring<Dp>(
        dampingRatio = Spring.DampingRatioLowBouncy,
        stiffness = Spring.StiffnessMediumLow
    )
    val effectsFloat = spring<Float>(
        dampingRatio = Spring.DampingRatioNoBouncy,
        stiffness = Spring.StiffnessMedium
    )
}

/**
 * Dynamic ambient aurora backdrop for Kyara Expressive UI.
 * Smoothly shifts deep indigo, coral, and cyan light pools, and freezes automatically under reduced motion / Battery Saver.
 */
@Composable
fun AnimatedAuroraBackdrop(
    enabled: Boolean,
    modifier: Modifier = Modifier,
    content: @Composable BoxScope.() -> Unit
) {
    val cs = MaterialTheme.colorScheme
    val reducedMotion = rememberReducedMotion() || !enabled
    val drift = if (!reducedMotion) {
        val transition = rememberInfiniteTransition(label = "auroraDrift")
        val p by transition.animateFloat(
            initialValue = 0f,
            targetValue = (2.0 * PI).toFloat(),
            animationSpec = infiniteRepeatable(
                animation = tween(durationMillis = 22_000, easing = LinearEasing),
                repeatMode = RepeatMode.Restart
            ),
            label = "auroraPhase"
        )
        p
    } else {
        0.7f
    }

    val isLight = cs.background.luminance() > 0.5f
    val primaryGlow by animateColorAsState(
        targetValue = Color(0xFF6376FF).copy(alpha = if (isLight) 0.20f else 0.30f),
        animationSpec = tween(durationMillis = 650, easing = FastOutSlowInEasing),
        label = "auroraPrimary"
    )
    val tertiaryGlow by animateColorAsState(
        targetValue = Color(0xFF41D9A8).copy(alpha = if (isLight) 0.14f else 0.18f),
        animationSpec = tween(durationMillis = 650, easing = FastOutSlowInEasing),
        label = "auroraTertiary"
    )
    val secondaryGlow by animateColorAsState(
        targetValue = Color(0xFFA470FF).copy(alpha = if (isLight) 0.12f else 0.17f),
        animationSpec = tween(durationMillis = 650, easing = FastOutSlowInEasing),
        label = "auroraViolet"
    )

    Box(modifier = modifier.background(cs.background)) {
        if (enabled) {
            Canvas(modifier = Modifier.fillMaxSize()) {
                val w = size.width
                val h = size.height
                val c1 = Offset(
                    x = w * (0.20f + 0.12f * cos(drift)),
                    y = h * (0.14f + 0.07f * sin(drift))
                )
                val c2 = Offset(
                    x = w * (0.82f + 0.10f * sin(drift * 0.8f)),
                    y = h * (0.34f + 0.08f * cos(drift * 0.8f))
                )
                val c3 = Offset(
                    x = w * (0.42f + 0.14f * cos(drift + 1.8f)),
                    y = h * (0.82f + 0.06f * sin(drift + 1.8f))
                )
                drawCircle(
                    brush = Brush.radialGradient(colors = listOf(primaryGlow, Color.Transparent), center = c1, radius = w * 0.72f),
                    radius = w * 0.72f,
                    center = c1
                )
                drawCircle(
                    brush = Brush.radialGradient(colors = listOf(secondaryGlow, Color.Transparent), center = c2, radius = w * 0.78f),
                    radius = w * 0.78f,
                    center = c2
                )
                drawCircle(
                    brush = Brush.radialGradient(colors = listOf(tertiaryGlow, Color.Transparent), center = c3, radius = w * 0.68f),
                    radius = w * 0.68f,
                    center = c3
                )
            }
        }
        content()
    }
}

/**
 * Restrained Liquid Glass surface strictly reserved for hero chrome, floating nav dock, and modal sheets.
 * Combines translucent M3 container fill with a crisp specular top-left rim bevel.
 */
@Composable
fun LiquidGlassSurface(
    modifier: Modifier = Modifier,
    shape: Shape = RoundedCornerShape(24.dp),
    tintAlpha: Float = 0.76f,
    borderAccent: Color = MaterialTheme.colorScheme.tertiary,
    content: @Composable BoxScope.() -> Unit
) {
    val cs = MaterialTheme.colorScheme
    val isLight = cs.background.luminance() > 0.5f
    Surface(
        color = cs.surfaceContainer.copy(alpha = if (isLight) 0.88f else tintAlpha),
        shape = shape,
        border = BorderStroke(
            width = 1.dp,
            brush = Brush.linearGradient(
                colors = listOf(
                    if (isLight) Color.White.copy(alpha = 0.92f) else Color.White.copy(alpha = 0.22f),
                    if (isLight) cs.outlineVariant else Color.White.copy(alpha = 0.05f),
                    borderAccent.copy(alpha = if (isLight) 0.20f else 0.22f)
                )
            )
        ),
        shadowElevation = if (isLight) 8.dp else 6.dp,
        modifier = modifier
    ) {
        Box(
            modifier = Modifier.background(
                Brush.verticalGradient(
                    colors = listOf(
                        Color.White.copy(alpha = if (isLight) 0.35f else 0.06f),
                        Color.Transparent
                    )
                )
            ),
            content = content
        )
    }
}

/**
 * Material 3 Expressive scalloped rotating & morphing polygon indicator.
 * Replaces generic spinners during refreshes and auto-trade cycles; freezes smoothly under reduced motion.
 */
@Composable
fun ExpressiveMorphingLoader(
    modifier: Modifier = Modifier,
    size: Dp = 20.dp,
    color: Color = MaterialTheme.colorScheme.primary
) {
    val reducedMotion = rememberReducedMotion()
    val phase = if (!reducedMotion) {
        val inf = rememberInfiniteTransition(label = "m3MorphLoader")
        val p by inf.animateFloat(
            initialValue = 0f,
            targetValue = 1f,
            animationSpec = infiniteRepeatable(
                animation = tween(durationMillis = 1600, easing = LinearEasing),
                repeatMode = RepeatMode.Restart
            ),
            label = "morphPhase"
        )
        p
    } else {
        0.25f
    }

    Canvas(modifier = modifier.size(size)) {
        val cx = this.size.width / 2f
        val cy = this.size.height / 2f
        val baseR = minOf(cx, cy) * 0.78f
        val morph = 0.14f + 0.08f * sin(phase * (2.0 * PI)).toFloat()
        val steps = 48
        val lobes = 6
        val path = Path()
        for (i in 0..steps) {
            val theta = (i.toFloat() / steps) * (2.0 * PI).toFloat()
            val r = baseR * (1f + morph * cos(lobes * theta))
            val x = cx + r * cos(theta)
            val y = cy + r * sin(theta)
            if (i == 0) path.moveTo(x, y) else path.lineTo(x, y)
        }
        path.close()
        rotate(degrees = phase * 360f, pivot = Offset(cx, cy)) {
            drawPath(
                path = path,
                color = color,
                style = Stroke(width = 2.2.dp.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round)
            )
        }
    }
}
