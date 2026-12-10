package com.kyaramanager.mobile.ui.components

import android.graphics.Matrix
import android.graphics.Path as AndroidPath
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
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.asComposePath
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.graphics.shapes.Morph
import androidx.graphics.shapes.toPath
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
 * Static cached ambient aurora backdrop for Kyara Expressive UI.
 * Uses Modifier.drawWithCache so the 3 radial gradients are built once per size/theme change
 * with zero per-frame GPU shader allocations at rest.
 */
@Composable
fun AnimatedAuroraBackdrop(
    enabled: Boolean,
    modifier: Modifier = Modifier,
    content: @Composable BoxScope.() -> Unit
) {
    val cs = MaterialTheme.colorScheme
    val isLight = cs.background.luminance() > 0.5f
    val primaryGlow by animateColorAsState(
        targetValue = Color(0xFFFF4D2E).copy(alpha = if (isLight) 0.14f else 0.20f),
        animationSpec = tween(durationMillis = 420, easing = FastOutSlowInEasing),
        label = "auroraPrimary"
    )
    val secondaryGlow by animateColorAsState(
        targetValue = Color(0xFFB072FF).copy(alpha = if (isLight) 0.10f else 0.13f),
        animationSpec = tween(durationMillis = 420, easing = FastOutSlowInEasing),
        label = "auroraViolet"
    )
    val tertiaryGlow by animateColorAsState(
        targetValue = Color(0xFFF5C518).copy(alpha = if (isLight) 0.12f else 0.13f),
        animationSpec = tween(durationMillis = 420, easing = FastOutSlowInEasing),
        label = "auroraGold"
    )

    val backdropModifier = if (enabled) {
        modifier
            .background(cs.background)
            .drawWithCache {
                val w = size.width
                val h = size.height
                val c1 = Offset(w * 0.22f, h * 0.14f)
                val c2 = Offset(w * 0.84f, h * 0.34f)
                val c3 = Offset(w * 0.42f, h * 0.84f)
                val r1 = (w * 0.72f).coerceAtLeast(1f)
                val r2 = (w * 0.78f).coerceAtLeast(1f)
                val r3 = (w * 0.68f).coerceAtLeast(1f)
                val b1 = Brush.radialGradient(colors = listOf(primaryGlow, Color.Transparent), center = c1, radius = r1)
                val b2 = Brush.radialGradient(colors = listOf(secondaryGlow, Color.Transparent), center = c2, radius = r2)
                val b3 = Brush.radialGradient(colors = listOf(tertiaryGlow, Color.Transparent), center = c3, radius = r3)
                onDrawBehind {
                    drawCircle(brush = b1, radius = r1, center = c1)
                    drawCircle(brush = b2, radius = r2, center = c2)
                    drawCircle(brush = b3, radius = r3, center = c3)
                }
            }
    } else {
        modifier.background(cs.background)
    }

    Box(modifier = backdropModifier) {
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
    tintAlpha: Float = 0.94f,
    borderAccent: Color = MaterialTheme.colorScheme.outlineVariant,
    content: @Composable BoxScope.() -> Unit
) {
    val cs = MaterialTheme.colorScheme
    val isLight = cs.background.luminance() > 0.5f
    Surface(
        color = cs.surfaceContainerHigh.copy(alpha = if (isLight) 0.97f else tintAlpha.coerceAtLeast(0.92f)),
        shape = shape,
        border = BorderStroke(
            width = 1.dp,
            color = cs.outlineVariant.copy(alpha = if (isLight) 0.85f else 0.75f)
        ),
        shadowElevation = 10.dp,
        modifier = modifier
    ) {
        Box(content = content)
    }
}

/**
 * Material 3 Expressive [LoadingIndicator]-inspired rotating & morphing polygon badge
 * powered by androidx.graphics.shapes [Morph]. Pauses automatically when backgrounded.
 */
@Composable
fun ExpressiveMorphingLoader(
    modifier: Modifier = Modifier,
    size: Dp = 20.dp,
    color: Color = MaterialTheme.colorScheme.primary
) {
    val animationsActive = rememberAnimationsActive()
    val cycle = if (animationsActive) {
        val inf = rememberInfiniteTransition(label = "m3MorphLoader")
        val p by inf.animateFloat(
            initialValue = 0f,
            targetValue = 3f,
            animationSpec = infiniteRepeatable(
                animation = tween(durationMillis = 2200, easing = LinearEasing),
                repeatMode = RepeatMode.Restart
            ),
            label = "morphPhase"
        )
        p
    } else {
        0.5f
    }

    val morphAB = remember { Morph(ExpressivePolygon.SoftBurst, ExpressivePolygon.Cookie8) }
    val morphBC = remember { Morph(ExpressivePolygon.Cookie8, ExpressivePolygon.Clover4) }
    val morphCA = remember { Morph(ExpressivePolygon.Clover4, ExpressivePolygon.SoftBurst) }
    val androidPath = remember { AndroidPath() }
    val scaleMatrix = remember { Matrix() }

    Canvas(modifier = modifier.size(size)) {
        val (morph, t) = when {
            cycle < 1f -> morphAB to cycle
            cycle < 2f -> morphBC to (cycle - 1f)
            else -> morphCA to (cycle - 2f)
        }
        androidPath.rewind()
        morph.toPath(t.coerceIn(0f, 1f), androidPath)
        scaleMatrix.reset()
        val insetScale = 0.86f
        val pad = this.size.width * ((1f - insetScale) / 2f)
        scaleMatrix.setScale(this.size.width * insetScale, this.size.height * insetScale)
        scaleMatrix.postTranslate(pad, pad)
        androidPath.transform(scaleMatrix)

        val composePath = androidPath.asComposePath()
        rotate(degrees = (cycle / 3f) * 360f, pivot = Offset(this.size.width / 2f, this.size.height / 2f)) {
            drawPath(path = composePath, color = color)
        }
    }
}
