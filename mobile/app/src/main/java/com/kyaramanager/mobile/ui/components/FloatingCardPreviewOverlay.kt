package com.kyaramanager.mobile.ui.components

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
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
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import com.kyaramanager.mobile.core.PullEntry
import com.kyaramanager.mobile.ui.theme.ObsidianColors
import com.kyaramanager.mobile.ui.theme.rarityAccentColor
import com.kyaramanager.mobile.ui.theme.rarityLabel

@Composable
fun FloatingCardPreviewOverlay(
    pulls: List<PullEntry>,
    initialIndex: Int,
    onDismiss: () -> Unit
) {
    if (pulls.isEmpty()) return
    var currentIndex by remember(initialIndex, pulls.size) {
        mutableStateOf(initialIndex.coerceIn(0, pulls.lastIndex))
    }
    var sheenFlip by remember { mutableStateOf(false) }
    val scaleAnim by animateFloatAsState(
        targetValue = if (sheenFlip) 1.03f else 1f,
        animationSpec = tween(220),
        label = "cardPulse"
    )
    val pull = pulls[currentIndex]
    val accent = rarityAccentColor(pull.rarity)

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(Color(0xE6060509))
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
                .widthIn(max = 330.dp)
                .clickable(
                    interactionSource = remember { MutableInteractionSource() },
                    indication = null,
                    onClick = { sheenFlip = !sheenFlip }
                ),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            Box(
                modifier = Modifier
                    .fillMaxWidth(0.84f)
                    .aspectRatio(0.715f)
                    .graphicsLayer {
                        scaleX = scaleAnim
                        scaleY = scaleAnim
                    }
                    .shadow(24.dp, RoundedCornerShape(16.dp), ambientColor = accent, spotColor = accent)
                    .clip(RoundedCornerShape(16.dp))
                    .background(ObsidianColors.SurfaceElevated)
            ) {
                if (!pull.image.isNullOrBlank()) {
                    AsyncImage(
                        model = pull.image,
                        contentDescription = pull.name,
                        contentScale = ContentScale.Crop,
                        modifier = Modifier.fillMaxSize()
                    )
                } else {
                    Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                        Text(
                            text = pull.name,
                            color = ObsidianColors.TextPrimary,
                            fontWeight = FontWeight.Bold,
                            modifier = Modifier.padding(16.dp)
                        )
                    }
                }
            }

            // Minimal floating caption pill (no bulky surrounding card)
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                if (pulls.size > 1) {
                    IconButton(
                        onClick = {
                            currentIndex = if (currentIndex == 0) pulls.lastIndex else currentIndex - 1
                        },
                        modifier = Modifier
                            .size(36.dp)
                            .background(ObsidianColors.Surface.copy(alpha = 0.88f), CircleShape)
                    ) {
                        Icon(Icons.Rounded.ChevronLeft, contentDescription = "Précédent", tint = ObsidianColors.TextPrimary)
                    }
                }

                Surface(
                    color = ObsidianColors.Surface.copy(alpha = 0.92f),
                    border = BorderStroke(1.dp, accent.copy(alpha = 0.55f)),
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier.weight(1f, fill = false)
                ) {
                    Column(
                        modifier = Modifier.padding(horizontal = 14.dp, vertical = 9.dp),
                        horizontalAlignment = Alignment.CenterHorizontally
                    ) {
                        Text(
                            text = pull.name,
                            color = ObsidianColors.TextPrimary,
                            fontWeight = FontWeight.Bold,
                            fontSize = 14.sp,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                        val priceText = if (pull.medianPrice > 0) " · ${pull.medianPrice} ◆" else ""
                        Text(
                            text = "${rarityLabel(pull.rarity)} · ${pull.series}$priceText",
                            color = accent,
                            fontSize = 11.5.sp,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                }

                if (pulls.size > 1) {
                    IconButton(
                        onClick = {
                            currentIndex = if (currentIndex == pulls.lastIndex) 0 else currentIndex + 1
                        },
                        modifier = Modifier
                            .size(36.dp)
                            .background(ObsidianColors.Surface.copy(alpha = 0.88f), CircleShape)
                    ) {
                        Icon(Icons.Rounded.ChevronRight, contentDescription = "Suivant", tint = ObsidianColors.TextPrimary)
                    }
                }
            }
        }

        IconButton(
            onClick = onDismiss,
            modifier = Modifier
                .align(Alignment.TopEnd)
                .padding(top = 44.dp, end = 18.dp)
                .size(40.dp)
                .background(ObsidianColors.Surface.copy(alpha = 0.85f), CircleShape)
        ) {
            Icon(Icons.Rounded.Close, contentDescription = "Fermer", tint = ObsidianColors.TextPrimary)
        }
    }
}
