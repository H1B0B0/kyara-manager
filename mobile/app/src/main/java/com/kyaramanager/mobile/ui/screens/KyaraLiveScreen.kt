package com.kyaramanager.mobile.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.rounded.Home
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.positionInWindow
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.IntRect
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.kyaramanager.mobile.MobileUiState
import com.kyaramanager.mobile.ui.theme.ObsidianColors
import kotlin.math.roundToInt

@Composable
fun KyaraLiveScreen(
    state: MobileUiState,
    onSelectAccount: (String) -> Unit,
    onBack: () -> Unit,
    onReload: () -> Unit,
    onHome: () -> Unit,
    onViewportBoundsChanged: (IntRect) -> Unit
) {
    val activeSnap = state.snapshots.firstOrNull { it.account.id == state.selectedAccountId }
        ?: state.snapshots.firstOrNull()

    Column(modifier = Modifier.fillMaxSize()) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .background(ObsidianColors.Surface)
        ) {
            if (state.snapshots.size > 1) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .horizontalScroll(rememberScrollState())
                        .padding(horizontal = 12.dp, vertical = 4.dp),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    state.snapshots.forEach { snap ->
                        val isSel = snap.account.id == state.selectedAccountId
                        FilterChip(
                            selected = isSel,
                            onClick = { onSelectAccount(snap.account.id) },
                            label = {
                                Text(
                                    text = snap.account.name,
                                    fontSize = 11.5.sp,
                                    fontWeight = if (isSel) FontWeight.SemiBold else FontWeight.Normal
                                )
                            },
                            colors = FilterChipDefaults.filterChipColors(
                                selectedContainerColor = ObsidianColors.VermilionSoft,
                                selectedLabelColor = ObsidianColors.TextPrimary,
                                containerColor = ObsidianColors.SurfaceElevated,
                                labelColor = ObsidianColors.TextSecondary
                            )
                        )
                    }
                }
            }

            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 6.dp, vertical = 4.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(2.dp)
            ) {
                IconButton(onClick = onBack, modifier = Modifier.size(36.dp)) {
                    Icon(Icons.AutoMirrored.Rounded.ArrowBack, contentDescription = "Retour", tint = ObsidianColors.TextPrimary, modifier = Modifier.size(19.dp))
                }
                IconButton(onClick = onHome, modifier = Modifier.size(36.dp)) {
                    Icon(Icons.Rounded.Home, contentDescription = "Accueil Kyara", tint = ObsidianColors.TextPrimary, modifier = Modifier.size(19.dp))
                }
                IconButton(onClick = onReload, modifier = Modifier.size(36.dp)) {
                    Icon(Icons.Rounded.Refresh, contentDescription = "Recharger", tint = ObsidianColors.TextPrimary, modifier = Modifier.size(19.dp))
                }

                val statusDotColor = when {
                    activeSnap == null -> ObsidianColors.TextMuted
                    activeSnap.needsLogin -> ObsidianColors.Warning
                    activeSnap.stats.masterEnabled -> ObsidianColors.Emerald
                    else -> ObsidianColors.TextMuted
                }
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    modifier = Modifier
                        .weight(1f)
                        .padding(horizontal = 6.dp)
                ) {
                    Box(modifier = Modifier.size(7.dp).clip(CircleShape).background(statusDotColor))
                    Text(
                        text = (activeSnap?.url ?: "https://kyara.games/").removePrefix("https://"),
                        color = ObsidianColors.TextSecondary,
                        fontSize = 11.5.sp,
                        fontFamily = FontFamily.Monospace,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
            }

            if (activeSnap?.loading == true) {
                LinearProgressIndicator(
                    color = ObsidianColors.Vermilion,
                    trackColor = ObsidianColors.SurfaceElevated,
                    modifier = Modifier.fillMaxWidth().height(2.dp)
                )
            } else {
                HorizontalDivider(color = ObsidianColors.Border, thickness = 1.dp)
            }
        }

        // Transparent viewport window revealing the live pooled Kyara WebView beneath Compose
        Box(
            modifier = Modifier
                .weight(1f)
                .fillMaxWidth()
                .background(Color.Transparent)
                .onGloballyPositioned { coords ->
                    val topLeft = coords.positionInWindow()
                    val left = topLeft.x.roundToInt()
                    val top = topLeft.y.roundToInt()
                    val right = left + coords.size.width
                    val bottom = top + coords.size.height
                    onViewportBoundsChanged(IntRect(left, top, right, bottom))
                }
        )
    }
}
