package com.kyaramanager.mobile.ui.components

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.graphics.Matrix
import android.graphics.Path as AndroidPath
import android.os.PowerManager
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.SizeTransform
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.size
import androidx.compose.material3.LocalContentColor
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Outline
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.asComposePath
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.platform.LocalContext
import androidx.graphics.shapes.CornerRounding
import androidx.graphics.shapes.Morph
import androidx.graphics.shapes.RoundedPolygon
import androidx.graphics.shapes.circle
import androidx.graphics.shapes.rectangle
import androidx.graphics.shapes.star
import androidx.graphics.shapes.toPath
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner

val LocalAnimationsActive = staticCompositionLocalOf { true }

/**
 * Reads the single hoisted animation-activity flag provided at the root of the app.
 */
@Composable
fun rememberAnimationsActive(): Boolean = LocalAnimationsActive.current

/**
 * Returns true only when system reduced-motion / Battery Saver is off AND the Activity/Screen
 * is actively resumed. Dynamically tracks live PowerManager.ACTION_POWER_SAVE_MODE_CHANGED broadcasts.
 */
@Composable
fun rememberAnimationsActiveRoot(): Boolean {
    val reducedMotion = rememberReducedMotion()
    val context = LocalContext.current
    val powerManager = remember(context) {
        runCatching { context.getSystemService(Context.POWER_SERVICE) as? PowerManager }.getOrNull()
    }
    var powerSave by remember(powerManager) {
        mutableStateOf(powerManager?.isPowerSaveMode == true)
    }
    val lifecycleOwner = LocalLifecycleOwner.current
    var resumed by remember(lifecycleOwner) {
        mutableStateOf(lifecycleOwner.lifecycle.currentState.isAtLeast(Lifecycle.State.RESUMED))
    }

    DisposableEffect(context, powerManager) {
        val receiver = object : BroadcastReceiver() {
            override fun onReceive(ctx: Context?, intent: Intent?) {
                powerSave = powerManager?.isPowerSaveMode == true
            }
        }
        runCatching {
            context.registerReceiver(receiver, IntentFilter(PowerManager.ACTION_POWER_SAVE_MODE_CHANGED))
        }
        onDispose {
            runCatching { context.unregisterReceiver(receiver) }
        }
    }

    DisposableEffect(lifecycleOwner) {
        val observer = LifecycleEventObserver { _, event ->
            when (event) {
                Lifecycle.Event.ON_RESUME -> {
                    resumed = true
                    powerSave = powerManager?.isPowerSaveMode == true
                }
                Lifecycle.Event.ON_PAUSE -> resumed = false
                else -> Unit
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose { lifecycleOwner.lifecycle.removeObserver(observer) }
    }
    return !reducedMotion && !powerSave && resumed
}

/**
 * Official Material 3 Expressive normalized [RoundedPolygon] library backed by androidx.graphics.shapes.
 */
object ExpressivePolygon {
    val Circle: RoundedPolygon by lazy {
        RoundedPolygon.circle(numVertices = 12).normalized()
    }

    val Squircle: RoundedPolygon by lazy {
        RoundedPolygon.rectangle(
            width = 1f,
            height = 1f,
            rounding = CornerRounding(radius = 0.28f, smoothing = 0.6f)
        ).normalized()
    }

    val Cookie8: RoundedPolygon by lazy {
        RoundedPolygon.star(
            numVerticesPerRadius = 8,
            innerRadius = 0.80f,
            rounding = CornerRounding(radius = 0.34f, smoothing = 0.4f),
            innerRounding = CornerRounding(radius = 0.34f, smoothing = 0.4f)
        ).normalized()
    }

    val SoftBurst: RoundedPolygon by lazy {
        RoundedPolygon.star(
            numVerticesPerRadius = 10,
            innerRadius = 0.72f,
            rounding = CornerRounding(radius = 0.24f, smoothing = 0.3f),
            innerRounding = CornerRounding(radius = 0.24f, smoothing = 0.3f)
        ).normalized()
    }

    val Clover4: RoundedPolygon by lazy {
        RoundedPolygon.star(
            numVerticesPerRadius = 4,
            innerRadius = 0.58f,
            rounding = CornerRounding(radius = 0.46f, smoothing = 0.5f),
            innerRounding = CornerRounding(radius = 0.36f, smoothing = 0.35f)
        ).normalized()
    }
}

/**
 * Compose [Shape] smoothly interpolating between two normalized [RoundedPolygon]s via [Morph].
 */
class MorphPolygonShape(
    private val morph: Morph,
    private val progress: Float
) : Shape {
    private val androidPath = AndroidPath()
    private val matrix = Matrix()

    override fun createOutline(
        size: Size,
        layoutDirection: LayoutDirection,
        density: Density
    ): Outline {
        androidPath.rewind()
        morph.toPath(progress.coerceIn(0f, 1f), androidPath)
        matrix.reset()
        matrix.setScale(size.width, size.height)
        androidPath.transform(matrix)
        return Outline.Generic(androidPath.asComposePath())
    }
}

/**
 * Material 3 Expressive icon badge whose silhouette physically morphs between two organic polygons
 * on active state transitions, with optional slow breathing rotation when active.
 */
@Composable
fun ExpressiveMorphingIconBadge(
    morphed: Boolean,
    from: RoundedPolygon = ExpressivePolygon.Squircle,
    to: RoundedPolygon = ExpressivePolygon.Cookie8,
    rotateWhenActive: Boolean = false,
    containerColor: Color,
    contentColor: Color,
    size: Dp = 40.dp,
    modifier: Modifier = Modifier,
    content: @Composable BoxScope.() -> Unit
) {
    val morph = remember(from, to) { Morph(from, to) }
    val animationsActive = rememberAnimationsActive()
    val morphProgress by animateFloatAsState(
        targetValue = if (morphed) 1f else 0f,
        animationSpec = spring(dampingRatio = 0.62f, stiffness = 360f),
        label = "badgeMorphProgress"
    )
    val rotationDeg = if (morphed && rotateWhenActive && animationsActive) {
        val inf = rememberInfiniteTransition(label = "badgeRotate")
        val deg by inf.animateFloat(
            initialValue = 0f,
            targetValue = 360f,
            animationSpec = infiniteRepeatable(
                animation = tween(durationMillis = 18_000, easing = LinearEasing),
                repeatMode = RepeatMode.Restart
            ),
            label = "badgeDeg"
        )
        deg
    } else {
        0f
    }

    val shape = remember(morph, morphProgress) { MorphPolygonShape(morph, morphProgress) }

    Box(
        modifier = modifier.size(size),
        contentAlignment = Alignment.Center
    ) {
        Box(
            modifier = Modifier
                .size(size)
                .graphicsLayer { rotationZ = rotationDeg }
                .clip(shape)
                .background(containerColor)
        )
        CompositionLocalProvider(LocalContentColor provides contentColor) {
            content()
        }
    }
}

/**
 * Material 3 Expressive scalloped organic polygon emblem (calm Cookie8 at rest; morphs continuously only when [animate] is true).
 */
@Composable
fun ExpressiveLivingEmblem(
    containerColor: Color,
    contentColor: Color,
    size: Dp = 42.dp,
    animate: Boolean = false,
    modifier: Modifier = Modifier,
    content: @Composable BoxScope.() -> Unit
) {
    val animationsActive = rememberAnimationsActive()
    val isCycling = animate && animationsActive
    val cycle = if (isCycling) {
        val inf = rememberInfiniteTransition(label = "livingEmblem")
        val p by inf.animateFloat(
            initialValue = 0f,
            targetValue = 3f,
            animationSpec = infiniteRepeatable(
                animation = tween(durationMillis = 7200, easing = LinearEasing),
                repeatMode = RepeatMode.Restart
            ),
            label = "emblemPhase"
        )
        p
    } else {
        0f
    }

    val morphAB = remember { Morph(ExpressivePolygon.Cookie8, ExpressivePolygon.SoftBurst) }
    val morphBC = remember { Morph(ExpressivePolygon.SoftBurst, ExpressivePolygon.Clover4) }
    val morphCA = remember { Morph(ExpressivePolygon.Clover4, ExpressivePolygon.Cookie8) }

    val (activeMorph, localProgress) = when {
        !isCycling -> morphAB to 0f
        cycle < 1f -> morphAB to cycle
        cycle < 2f -> morphBC to (cycle - 1f)
        else -> morphCA to (cycle - 2f)
    }
    val shape = remember(activeMorph, localProgress) { MorphPolygonShape(activeMorph, localProgress) }
    val rotationDeg = if (isCycling) (cycle / 3f) * 360f else 0f

    Box(
        modifier = modifier.size(size),
        contentAlignment = Alignment.Center
    ) {
        Box(
            modifier = Modifier
                .size(size)
                .graphicsLayer { rotationZ = rotationDeg }
                .clip(shape)
                .background(containerColor)
        )
        CompositionLocalProvider(LocalContentColor provides contentColor) {
            content()
        }
    }
}

/**
 * Rolling odometer counter for live Chakra / Boosters / Pity figures with M3 spring vertical slide.
 */
@Composable
fun ExpressiveRollingCounter(
    value: Int,
    modifier: Modifier = Modifier,
    content: @Composable (Int) -> Unit
) {
    AnimatedContent(
        targetState = value,
        modifier = modifier,
        transitionSpec = {
            val slideUp = targetState >= initialState
            (slideInVertically(
                animationSpec = spring(dampingRatio = Spring.DampingRatioLowBouncy, stiffness = Spring.StiffnessMediumLow)
            ) { height -> if (slideUp) height / 2 else -height / 2 } + fadeIn(tween(180)))
                .togetherWith(
                    slideOutVertically(tween(150)) { height -> if (slideUp) -height / 2 else height / 2 } +
                        fadeOut(tween(130))
                )
                .using(SizeTransform(clip = false))
        },
        label = "rollingCounter"
    ) { target ->
        content(target)
    }
}
