package com.kyaramanager.mobile.ui.components

import com.kyaramanager.mobile.R
import androidx.compose.ui.res.stringResource
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.ChevronLeft
import androidx.compose.material.icons.rounded.ChevronRight
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.kyaramanager.mobile.core.PullEntry
import com.kyaramanager.mobile.ui.theme.ObsidianColors
import com.kyaramanager.mobile.ui.theme.rarityAccentColor
import com.kyaramanager.mobile.ui.theme.rarityLabel
import androidx.compose.ui.platform.LocalConfiguration

@Composable
fun FloatingCardPreviewOverlay(
    pulls: List<PullEntry>,
    initialIndex: Int,
    onDismiss: () -> Unit
) {
    if (pulls.isEmpty()) return
    var currentIndex by remember(initialIndex, pulls.size) {
        mutableIntStateOf(initialIndex.coerceIn(0, pulls.lastIndex))
    }
    var targetTiltX by remember { mutableFloatStateOf(0f) }
    var targetTiltY by remember { mutableFloatStateOf(0f) }
    var sheenFlip by remember { mutableStateOf(false) }

    val rotX by animateFloatAsState(
        targetValue = targetTiltX,
        animationSpec = spring(dampingRatio = 0.65f, stiffness = Spring.StiffnessMediumLow),
        label = "cardTiltX"
    )
    val rotY by animateFloatAsState(
        targetValue = targetTiltY,
        animationSpec = spring(dampingRatio = 0.65f, stiffness = Spring.StiffnessMediumLow),
        label = "cardTiltY"
    )
    val scaleAnim by animateFloatAsState(
        targetValue = if (sheenFlip) 1.03f else 1f,
        animationSpec = tween(220),
        label = "cardPulse"
    )

    val densityPx = LocalDensity.current.density
    val pull = pulls[currentIndex]
    val accent = rarityAccentColor(pull.rarity)
    val upper = pull.rarity.uppercase()

    Dialog(
        onDismissRequest = onDismiss,
        properties = DialogProperties(
            usePlatformDefaultWidth = false,
            decorFitsSystemWindows = false
        )
    ) {
    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(Color(0xEB050508))
            .clickable(
                interactionSource = remember { MutableInteractionSource() },
                indication = null,
                onClick = onDismiss
            ),
        contentAlignment = Alignment.Center
    ) {
        Column(
            modifier = Modifier
                .padding(horizontal = 24.dp)
                .widthIn(max = 336.dp)
                .clickable(
                    interactionSource = remember { MutableInteractionSource() },
                    indication = null,
                    onClick = { sheenFlip = !sheenFlip }
                ),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(16.dp)
        ) {
            Box(
                modifier = Modifier.fillMaxWidth(),
                contentAlignment = Alignment.Center
            ) {
                KyaraCardRarityAura(
                    rarity = pull.rarity,
                    modifier = Modifier
                        .fillMaxWidth()
                        .aspectRatio(0.75f)
                )
                Box(
                    modifier = Modifier
                        .fillMaxWidth(0.84f)
                        .graphicsLayer {
                            rotationX = rotX
                            rotationY = rotY
                            scaleX = scaleAnim
                            scaleY = scaleAnim
                            cameraDistance = 12f * densityPx
                        }
                        .pointerInput(currentIndex) {
                            detectDragGestures(
                                onDragEnd = {
                                    targetTiltX = 0f
                                    targetTiltY = 0f
                                },
                                onDragCancel = {
                                    targetTiltX = 0f
                                    targetTiltY = 0f
                                }
                            ) { change, dragAmount ->
                                change.consume()
                                targetTiltY = (targetTiltY + dragAmount.x * 0.14f).coerceIn(-16f, 16f)
                                targetTiltX = (targetTiltX - dragAmount.y * 0.14f).coerceIn(-16f, 16f)
                            }
                        }
                ) {
                    KyaraFullBleedCard(
                        pull = pull,
                        compact = false,
                        modifier = Modifier.fillMaxWidth()
                    )
                    if (upper == "M" || upper == "L" || upper == "E") {
                        val sheenShift = (rotY - rotX) / 32f
                        val glintAlpha = (0.08f + kotlin.math.abs(sheenShift) * 0.24f).coerceIn(0f, 0.34f)
                        Box(
                            modifier = Modifier
                                .matchParentSize()
                                .clip(RoundedCornerShape(14.dp))
                                .background(
                                    Brush.linearGradient(
                                        0f to Color.Transparent,
                                        (0.35f + sheenShift).coerceIn(0.1f, 0.7f) to Color.White.copy(alpha = glintAlpha),
                                        1f to Color.Transparent
                                    )
                                )
                        )
                    }
                }
            }

            // Kyara-faithful floating bottom controls (no redundant heavy card box)
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                if (pulls.size > 1) {
                    IconButton(
                        onClick = {
                            targetTiltX = 0f
                            targetTiltY = 0f
                            currentIndex = if (currentIndex == 0) pulls.lastIndex else currentIndex - 1
                        },
                        modifier = Modifier
                            .size(38.dp)
                            .background(Color(0xD814131D), CircleShape)
                    ) {
                        Icon(Icons.Rounded.ChevronLeft, contentDescription = stringResource(R.string.screen_previous), tint = ObsidianColors.TextPrimary)
                    }
                }

                Surface(
                    color = Color(0xCC12111B),
                    border = BorderStroke(1.dp, accent.copy(alpha = 0.45f)),
                    shape = RoundedCornerShape(999.dp),
                    modifier = Modifier.weight(1f, fill = false)
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 14.dp, vertical = 8.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Text(
                            text = rarityLabel(pull.rarity),
                            color = accent,
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Bold
                        )
                        if (pull.packName.isNotBlank()) {
                            Text(
                                text = "· ${pull.packName}",
                                color = ObsidianColors.TextSecondary,
                                fontSize = 11.5.sp,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                        if (pull.medianPrice > 0) {
                            val formattedPrice = String.format(LocalConfiguration.current.locales[0], "%,d", pull.medianPrice)
                                .replace('\u00A0', ' ')
                                .replace('\u202F', ' ')
                            Text(
                                text = "$formattedPrice ◆",
                                color = ObsidianColors.Gold,
                                fontSize = 11.5.sp,
                                fontWeight = FontWeight.Bold,
                                fontFamily = FontFamily.Monospace
                            )
                        }
                    }
                }

                if (pulls.size > 1) {
                    IconButton(
                        onClick = {
                            targetTiltX = 0f
                            targetTiltY = 0f
                            currentIndex = if (currentIndex == pulls.lastIndex) 0 else currentIndex + 1
                        },
                        modifier = Modifier
                            .size(38.dp)
                            .background(Color(0xD814131D), CircleShape)
                    ) {
                        Icon(Icons.Rounded.ChevronRight, contentDescription = stringResource(R.string.screen_next), tint = ObsidianColors.TextPrimary)
                    }
                }
            }

            Text(
                text = stringResource(R.string.screen_card_tilt_hint),
                color = ObsidianColors.TextMuted,
                fontSize = 11.sp
            )
        }

        IconButton(
            onClick = onDismiss,
            modifier = Modifier
                .align(Alignment.TopEnd)
                .padding(top = 44.dp, end = 18.dp)
                .size(40.dp)
                .background(ObsidianColors.Surface.copy(alpha = 0.85f), CircleShape)
        ) {
            Icon(Icons.Rounded.Close, contentDescription = stringResource(R.string.screen_close), tint = ObsidianColors.TextPrimary)
        }
    }
    }
}
