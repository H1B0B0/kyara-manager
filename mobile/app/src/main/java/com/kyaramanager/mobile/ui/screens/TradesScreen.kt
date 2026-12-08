package com.kyaramanager.mobile.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.Shield
import androidx.compose.material.icons.rounded.SwapHoriz
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ElevatedCard
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import com.kyaramanager.mobile.MobileUiState
import com.kyaramanager.mobile.core.MobileAutoTradeConfig
import com.kyaramanager.mobile.core.MobileTradeHistoryEntry
import com.kyaramanager.mobile.ui.components.ExpressiveMorphingLoader
import com.kyaramanager.mobile.ui.components.ExpressiveSwitch
import com.kyaramanager.mobile.ui.components.ExpressiveTonalButton
import com.kyaramanager.mobile.ui.components.ExpressiveWavyProgressIndicator
import com.kyaramanager.mobile.ui.components.LiquidGlassSurface
import com.kyaramanager.mobile.ui.theme.ObsidianColors
import com.kyaramanager.mobile.ui.theme.rarityAccentColor
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

@Composable
fun TradesPanelContent(
    state: MobileUiState,
    onUpdateAutoTradeConfig: ((MobileAutoTradeConfig) -> MobileAutoTradeConfig) -> Unit,
    onRunAutoTrades: () -> Unit
) {
    val cs = MaterialTheme.colorScheme
    val cfg = state.autoTradeConfig
    val st = state.autoTradeStatus
    val history = st.recentHistory
    val fmt = SimpleDateFormat("dd/MM HH:mm", Locale.FRANCE)
    val quotaNext = st.nextQuotaFreeAt?.let { SimpleDateFormat("HH:mm", Locale.FRANCE).format(Date(it)) }
    val quotaProgress = if (st.quotaLimit48h > 0) st.quotaUsed48h.toFloat() / st.quotaLimit48h else 0f

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(start = 14.dp, end = 14.dp, top = 10.dp, bottom = 104.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            LiquidGlassSurface(
                shape = RoundedCornerShape(24.dp),
                tintAlpha = 0.78f,
                borderAccent = cs.tertiary,
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text("Synergie & Échanges Auto", color = cs.onSurface, fontSize = 16.sp, fontWeight = FontWeight.Bold)
                            Text(st.lastMessage, color = cs.onSurfaceVariant, fontSize = 11.5.sp, maxLines = 2, overflow = TextOverflow.Ellipsis)
                        }
                        ExpressiveSwitch(
                            checked = cfg.enabled,
                            onCheckedChange = { enabled -> onUpdateAutoTradeConfig { it.copy(enabled = enabled) } }
                        )
                    }

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        TradeMetricCol("Transférées", "${st.cardsTransferredTotal}" + if (st.cardsTransferred24h > 0) " (+${st.cardsTransferred24h})" else "", cs.tertiary, Modifier.weight(1f))
                        TradeMetricCol("Valeur", "${st.valueExchangedTotal} ◆", ObsidianColors.Gold, Modifier.weight(1f))
                        TradeMetricCol("Bouclier", "${st.protectedDuplicateCount} prot.", ObsidianColors.Emerald, Modifier.weight(1f))
                    }

                    Column(verticalArrangement = Arrangement.spacedBy(5.dp)) {
                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            Text(
                                text = "Quota dons 48h : ${st.quotaUsed48h} / ${st.quotaLimit48h} ◆",
                                color = cs.onSurfaceVariant,
                                fontSize = 11.sp,
                                fontFamily = FontFamily.Monospace
                            )
                            if (quotaNext != null) {
                                Text("Libération $quotaNext", color = ObsidianColors.Gold, fontSize = 11.sp, fontFamily = FontFamily.Monospace)
                            }
                        }
                        ExpressiveWavyProgressIndicator(
                            progress = quotaProgress.coerceIn(0f, 1f),
                            color = cs.primary,
                            trackColor = cs.outlineVariant.copy(alpha = 0.35f),
                            animateWave = st.running,
                            modifier = Modifier.fillMaxWidth()
                        )
                    }

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = "${st.pendingSwaps} échange(s) 1-pour-1 · ${st.pendingGifts} don(s)",
                            color = cs.onSurfaceVariant,
                            fontSize = 11.5.sp
                        )
                        ExpressiveTonalButton(
                            onClick = onRunAutoTrades,
                            enabled = !st.running && state.snapshots.size >= 2
                        ) {
                            if (st.running) {
                                ExpressiveMorphingLoader(size = 16.dp, color = cs.primary)
                            } else {
                                Icon(Icons.Rounded.PlayArrow, contentDescription = null, modifier = Modifier.size(16.dp))
                            }
                            Spacer(Modifier.width(5.dp))
                            Text(if (st.running) "En cours" else "Lancer", fontSize = 12.5.sp, fontWeight = FontWeight.SemiBold)
                        }
                    }
                }
            }
        }

        item {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                FilterChip(
                    selected = cfg.priorityAccountId == null,
                    onClick = { onUpdateAutoTradeConfig { it.copy(priorityAccountId = null) } },
                    label = { Text("Parallèle", fontSize = 11.5.sp) },
                    colors = FilterChipDefaults.filterChipColors(selectedContainerColor = cs.primaryContainer, selectedLabelColor = cs.onPrimaryContainer)
                )
                state.snapshots.forEach { snap ->
                    val sel = cfg.priorityAccountId == snap.account.id
                    FilterChip(
                        selected = sel,
                        onClick = {
                            onUpdateAutoTradeConfig {
                                it.copy(priorityAccountId = if (sel) null else snap.account.id)
                            }
                        },
                        label = { Text("Priorité ${snap.account.name}", fontSize = 11.5.sp) }
                    )
                }
                FilterChip(
                    selected = cfg.protectSisterDuplicates,
                    onClick = { onUpdateAutoTradeConfig { it.copy(protectSisterDuplicates = !it.protectSisterDuplicates) } },
                    leadingIcon = { Icon(Icons.Rounded.Shield, contentDescription = null, modifier = Modifier.size(15.dp)) },
                    label = { Text("Bouclier doublons", fontSize = 11.5.sp) }
                )
                FilterChip(
                    selected = cfg.allowGifts,
                    onClick = { onUpdateAutoTradeConfig { it.copy(allowGifts = !it.allowGifts) } },
                    leadingIcon = { Icon(Icons.Rounded.SwapHoriz, contentDescription = null, modifier = Modifier.size(15.dp)) },
                    label = { Text("Dons 1 ◆", fontSize = 11.5.sp) }
                )
            }
        }

        item {
            Text(
                text = "Historique des transferts (${history.size})",
                color = cs.onSurface,
                fontSize = 14.sp,
                fontWeight = FontWeight.Bold
            )
        }

        if (history.isEmpty()) {
            item {
                ElevatedCard(
                    colors = CardDefaults.elevatedCardColors(containerColor = cs.surfaceContainer),
                    shape = MaterialTheme.shapes.medium,
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text(
                        text = if (state.snapshots.size < 2) {
                            "Ajoute au moins 2 comptes connectés (ou importe-les par QR code depuis Desktop) pour lancer les échanges inter-comptes."
                        } else {
                            "Aucun transfert enregistré pour l'instant. Active « Échanges auto » ou appuie sur « Lancer »."
                        },
                        color = cs.onSurfaceVariant,
                        fontSize = 12.5.sp,
                        lineHeight = 18.sp,
                        modifier = Modifier.padding(16.dp)
                    )
                }
            }
        } else {
            items(history, key = { it.id }) { item ->
                TradeHistoryCard(item = item, timeLabel = fmt.format(Date(item.ts)))
            }
        }
    }
}

@Composable
private fun TradeMetricCol(label: String, value: String, color: Color, modifier: Modifier = Modifier) {
    val cs = MaterialTheme.colorScheme
    Surface(
        color = cs.surfaceContainerHigh.copy(alpha = 0.6f),
        shape = RoundedCornerShape(14.dp),
        modifier = modifier
    ) {
        Column(modifier = Modifier.padding(horizontal = 10.dp, vertical = 8.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(label, color = cs.onSurfaceVariant, fontSize = 10.sp)
            Text(value, color = color, fontSize = 13.sp, fontWeight = FontWeight.Bold, fontFamily = FontFamily.Monospace, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
    }
}

@Composable
private fun TradeHistoryCard(item: MobileTradeHistoryEntry, timeLabel: String) {
    val cs = MaterialTheme.colorScheme
    val accent = rarityAccentColor(item.cardRarity)
    ElevatedCard(
        colors = CardDefaults.elevatedCardColors(containerColor = cs.surfaceContainer),
        shape = MaterialTheme.shapes.medium,
        modifier = Modifier.fillMaxWidth()
    ) {
        Row(
            modifier = Modifier.padding(12.dp),
            horizontalArrangement = Arrangement.spacedBy(10.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Box(
                modifier = Modifier
                    .size(width = 40.dp, height = 52.dp)
                    .clip(RoundedCornerShape(10.dp))
                    .background(cs.surfaceContainerHighest),
                contentAlignment = Alignment.Center
            ) {
                if (!item.cardImage.isNullOrBlank()) {
                    AsyncImage(model = item.cardImage, contentDescription = item.cardName, contentScale = ContentScale.Crop, modifier = Modifier.fillMaxSize())
                } else {
                    Text(item.cardRarity, color = accent, fontWeight = FontWeight.Bold, fontSize = 15.sp)
                }
            }

            Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                val title = if (item.kind == "swap" && !item.receivedCardName.isNullOrBlank()) {
                    "${item.cardName} ⇄ ${item.receivedCardName}"
                } else {
                    item.cardName
                }
                Text(title, color = cs.onSurface, fontSize = 13.sp, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                val arrow = if (item.kind == "swap") "⇄" else "→"
                Text("${item.fromAccountName} $arrow ${item.toAccountName}", color = cs.onSurfaceVariant, fontSize = 11.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                    Surface(
                        color = accent.copy(alpha = 0.14f),
                        border = BorderStroke(1.dp, accent.copy(alpha = 0.4f)),
                        shape = RoundedCornerShape(6.dp)
                    ) {
                        Text(
                            text = if (item.kind == "swap") "1-pour-1 · ${item.cardRarity}" else "Don ${item.counterChakra} ◆ · ${item.cardRarity}",
                            color = accent,
                            fontSize = 10.sp,
                            fontWeight = FontWeight.SemiBold,
                            modifier = Modifier.padding(horizontal = 6.dp, vertical = 1.dp)
                        )
                    }
                    if (item.estimatedValue > 0) {
                        Text("${item.estimatedValue} ◆", color = ObsidianColors.Gold, fontSize = 10.5.sp, fontFamily = FontFamily.Monospace)
                    }
                }
            }

            Text(timeLabel, color = cs.onSurfaceVariant, fontSize = 10.sp, fontFamily = FontFamily.Monospace)
        }
    }
}
