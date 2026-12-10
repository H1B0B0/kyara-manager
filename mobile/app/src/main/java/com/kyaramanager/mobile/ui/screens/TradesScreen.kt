package com.kyaramanager.mobile.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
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
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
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
import com.kyaramanager.mobile.ui.components.AccountAvatar
import com.kyaramanager.mobile.ui.components.ExpressiveButton
import com.kyaramanager.mobile.ui.components.ExpressiveMorphingLoader
import com.kyaramanager.mobile.ui.components.ExpressiveMorphingSegmentedRow
import com.kyaramanager.mobile.ui.components.ExpressiveSwitch
import com.kyaramanager.mobile.ui.components.ExpressiveWavyProgressIndicator
import com.kyaramanager.mobile.ui.theme.ObsidianColors
import com.kyaramanager.mobile.ui.theme.rarityAccentColor
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

private val BentoRadius = 28.dp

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
    val fmt = remember { SimpleDateFormat("dd/MM HH:mm", Locale.FRANCE) }
    val quotaFmt = remember { SimpleDateFormat("HH:mm", Locale.FRANCE) }
    val quotaNext = remember(st.nextQuotaFreeAt) {
        st.nextQuotaFreeAt?.let { quotaFmt.format(Date(it)) }
    }
    val quotaProgress = if (st.quotaLimit48h > 0) st.quotaUsed48h.toFloat() / st.quotaLimit48h else 0f
    val firstAcc = state.snapshots.getOrNull(0)
    val secondAcc = state.snapshots.getOrNull(1)

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 8.dp, bottom = 124.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        // 1. Account Pair & Auto-Trade Bento Tile
        item {
            Surface(
                color = cs.surfaceContainer.copy(alpha = 0.84f),
                border = BorderStroke(1.dp, cs.outlineVariant),
                shape = RoundedCornerShape(BentoRadius),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Row(
                            modifier = Modifier.weight(1f),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            AccountAvatar(
                                name = firstAcc?.account?.name ?: "Principal",
                                avatarUrl = firstAcc?.stats?.avatarUrl,
                                size = 34.dp,
                                containerColor = cs.primaryContainer,
                                contentColor = cs.primary
                            )
                            Icon(
                                imageVector = Icons.Rounded.SwapHoriz,
                                contentDescription = null,
                                tint = cs.primary,
                                modifier = Modifier.size(18.dp)
                            )
                            AccountAvatar(
                                name = secondAcc?.account?.name ?: "2ᵉ compte",
                                avatarUrl = secondAcc?.stats?.avatarUrl,
                                size = 34.dp,
                                containerColor = cs.tertiaryContainer,
                                contentColor = cs.tertiary
                            )
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = if (firstAcc != null && secondAcc != null) {
                                        "${firstAcc.account.name} ⇄ ${secondAcc.account.name}"
                                    } else {
                                        "Synergie Inter-Comptes"
                                    },
                                    color = cs.onSurface,
                                    fontSize = 14.sp,
                                    fontWeight = FontWeight.Bold,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                                Text(
                                    text = st.lastMessage,
                                    color = cs.onSurfaceVariant,
                                    fontSize = 11.5.sp,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                            }
                        }
                        ExpressiveSwitch(
                            checked = cfg.enabled,
                            onCheckedChange = { enabled -> onUpdateAutoTradeConfig { it.copy(enabled = enabled) } }
                        )
                    }

                    // Flat inline stat strip (no nested inner boxes!)
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 2.dp),
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        InlineTradeStat(
                            label = "Transférées",
                            value = "${st.cardsTransferredTotal}" + if (st.cardsTransferred24h > 0) " (+${st.cardsTransferred24h})" else "",
                            color = cs.tertiary
                        )
                        InlineTradeStat(
                            label = "Valeur",
                            value = "${st.valueExchangedTotal} ◆",
                            color = cs.secondary
                        )
                        InlineTradeStat(
                            label = "Bouclier",
                            value = "${st.protectedDuplicateCount} prot.",
                            color = ObsidianColors.Emerald
                        )
                    }

                    Column(verticalArrangement = Arrangement.spacedBy(5.dp)) {
                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            Text(
                                text = "Quota dons 48h · ${st.quotaUsed48h} / ${st.quotaLimit48h} ◆",
                                color = cs.onSurfaceVariant,
                                fontSize = 11.5.sp
                            )
                            if (quotaNext != null) {
                                Text(
                                    text = "Libération $quotaNext",
                                    color = cs.secondary,
                                    fontSize = 11.5.sp,
                                    fontWeight = FontWeight.SemiBold
                                )
                            }
                        }
                        ExpressiveWavyProgressIndicator(
                            progress = quotaProgress.coerceIn(0f, 1f),
                            color = cs.primary,
                            trackColor = cs.outlineVariant,
                            animateWave = st.running,
                            modifier = Modifier.fillMaxWidth()
                        )
                    }

                    ExpressiveButton(
                        onClick = onRunAutoTrades,
                        enabled = !st.running && state.snapshots.size >= 2,
                        contentPadding = PaddingValues(horizontal = 16.dp, vertical = 11.dp),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        if (st.running) {
                            ExpressiveMorphingLoader(size = 16.dp, color = cs.onPrimary)
                        } else {
                            Icon(Icons.Rounded.PlayArrow, contentDescription = null, modifier = Modifier.size(17.dp))
                        }
                        Spacer(Modifier.width(6.dp))
                        Text(
                            text = if (st.running) "Échange en cours…" else "Lancer échange auto (${st.pendingSwaps} · ${st.pendingGifts})",
                            fontSize = 13.sp,
                            fontWeight = FontWeight.SemiBold
                        )
                    }
                }
            }
        }

        // 2. Controls Bento Tile (Priority + Anti-Sell Shield + 1-Chakra Gifts)
        item {
            Surface(
                color = cs.surfaceContainer.copy(alpha = 0.84f),
                border = BorderStroke(1.dp, cs.outlineVariant),
                shape = RoundedCornerShape(BentoRadius),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text("Priorité de collection", color = cs.onSurface, fontSize = 13.5.sp, fontWeight = FontWeight.SemiBold)
                            Text(
                                text = state.snapshots.firstOrNull { it.account.id == cfg.priorityAccountId }?.account?.name ?: "Parallèle",
                                color = cs.onSurfaceVariant,
                                fontSize = 12.sp
                            )
                        }
                        if (state.snapshots.size <= 3) {
                            val options = remember(state.snapshots) {
                                buildList {
                                    add(null as String? to "Parallèle")
                                    state.snapshots.forEach { add(it.account.id as String? to it.account.name) }
                                }
                            }
                            ExpressiveMorphingSegmentedRow(
                                items = options,
                                selected = cfg.priorityAccountId,
                                onSelect = { chosen ->
                                    onUpdateAutoTradeConfig { it.copy(priorityAccountId = chosen) }
                                }
                            )
                        } else {
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .horizontalScroll(rememberScrollState()),
                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                PriorityPill(
                                    label = "Parallèle",
                                    selected = cfg.priorityAccountId == null,
                                    onClick = { onUpdateAutoTradeConfig { it.copy(priorityAccountId = null) } }
                                )
                                state.snapshots.forEach { snap ->
                                    val sel = cfg.priorityAccountId == snap.account.id
                                    PriorityPill(
                                        label = snap.account.name,
                                        selected = sel,
                                        onClick = {
                                            onUpdateAutoTradeConfig {
                                                it.copy(priorityAccountId = if (sel) null else snap.account.id)
                                            }
                                        }
                                    )
                                }
                            }
                        }
                    }

                    HorizontalDivider(color = cs.outlineVariant.copy(alpha = 0.6f))

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        Box(
                            modifier = Modifier
                                .size(36.dp)
                                .background(cs.secondaryContainer.copy(alpha = 0.7f), RoundedCornerShape(12.dp)),
                            contentAlignment = Alignment.Center
                        ) {
                            Icon(Icons.Rounded.Shield, contentDescription = null, tint = cs.secondary, modifier = Modifier.size(18.dp))
                        }
                        Column(modifier = Modifier.weight(1f)) {
                            Text("Bouclier anti-vente", color = cs.onSurface, fontSize = 13.5.sp, fontWeight = FontWeight.SemiBold)
                            Text("Protège les doubles utiles à l’autre compte", color = cs.onSurfaceVariant, fontSize = 11.5.sp)
                        }
                        ExpressiveSwitch(
                            checked = cfg.protectSisterDuplicates,
                            onCheckedChange = { v -> onUpdateAutoTradeConfig { it.copy(protectSisterDuplicates = v) } }
                        )
                    }

                    HorizontalDivider(color = cs.outlineVariant.copy(alpha = 0.6f))

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        Box(
                            modifier = Modifier
                                .size(36.dp)
                                .background(cs.primaryContainer.copy(alpha = 0.7f), RoundedCornerShape(12.dp)),
                            contentAlignment = Alignment.Center
                        ) {
                            Icon(Icons.Rounded.SwapHoriz, contentDescription = null, tint = cs.primary, modifier = Modifier.size(18.dp))
                        }
                        Column(modifier = Modifier.weight(1f)) {
                            Text("Dons asymétriques (1 ◆)", color = cs.onSurface, fontSize = 13.5.sp, fontWeight = FontWeight.SemiBold)
                            Text("Complète un compte même sans double en face", color = cs.onSurfaceVariant, fontSize = 11.5.sp)
                        }
                        ExpressiveSwitch(
                            checked = cfg.allowGifts,
                            onCheckedChange = { v -> onUpdateAutoTradeConfig { it.copy(allowGifts = v) } }
                        )
                    }
                }
            }
        }

        // 3. Transfer History Header & Rows
        item {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 2.dp, vertical = 2.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text("Transferts récents", color = cs.onBackground, fontSize = 15.sp, fontWeight = FontWeight.Bold)
                Text("${history.size} opération(s)", color = cs.onSurfaceVariant, fontSize = 12.sp)
            }
        }

        if (history.isEmpty()) {
            item {
                Surface(
                    color = cs.surfaceContainer.copy(alpha = 0.80f),
                    border = BorderStroke(1.dp, cs.outlineVariant),
                    shape = RoundedCornerShape(22.dp),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text(
                        text = if (state.snapshots.size < 2) {
                            "Ajoute au moins 2 comptes connectés (ou importe-les par QR code depuis Desktop) pour lancer les échanges inter-comptes."
                        } else {
                            "Aucun transfert enregistré pour l'instant. Active « Échanges auto » ou appuie sur « Lancer échange auto »."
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
private fun PriorityPill(label: String, selected: Boolean, onClick: () -> Unit) {
    val cs = MaterialTheme.colorScheme
    Surface(
        color = if (selected) cs.primaryContainer.copy(alpha = 0.88f) else cs.surfaceContainerHigh.copy(alpha = 0.72f),
        border = BorderStroke(1.dp, if (selected) cs.primary.copy(alpha = 0.65f) else cs.outlineVariant),
        shape = RoundedCornerShape(999.dp),
        modifier = Modifier
            .clip(RoundedCornerShape(999.dp))
            .clickable(onClick = onClick)
    ) {
        Text(
            text = label,
            color = if (selected) cs.primary else cs.onSurfaceVariant,
            fontSize = 12.sp,
            fontWeight = FontWeight.SemiBold,
            maxLines = 1,
            modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp)
        )
    }
}

@Composable
private fun InlineTradeStat(label: String, value: String, color: Color) {
    val cs = MaterialTheme.colorScheme
    Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
        Text(label, color = cs.onSurfaceVariant, fontSize = 11.sp)
        Text(value, color = color, fontSize = 14.sp, fontWeight = FontWeight.Bold)
    }
}

@Composable
private fun TradeHistoryCard(item: MobileTradeHistoryEntry, timeLabel: String) {
    val cs = MaterialTheme.colorScheme
    val accent = rarityAccentColor(item.cardRarity)
    Surface(
        color = cs.surfaceContainer.copy(alpha = 0.80f),
        border = BorderStroke(1.dp, cs.outlineVariant),
        shape = RoundedCornerShape(22.dp),
        modifier = Modifier.fillMaxWidth()
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 14.dp, vertical = 12.dp),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Box(
                modifier = Modifier
                    .size(width = 38.dp, height = 52.dp)
                    .clip(RoundedCornerShape(10.dp))
                    .background(cs.surfaceContainerHigh),
                contentAlignment = Alignment.Center
            ) {
                if (!item.cardImage.isNullOrBlank()) {
                    AsyncImage(model = item.cardImage, contentDescription = item.cardName, contentScale = ContentScale.Crop, modifier = Modifier.fillMaxSize())
                } else {
                    Text(item.cardRarity, color = accent, fontWeight = FontWeight.Bold, fontSize = 14.sp)
                }
            }

            Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                val title = if (item.kind == "swap" && !item.receivedCardName.isNullOrBlank()) {
                    "${item.cardName} ⇄ ${item.receivedCardName}"
                } else {
                    item.cardName
                }
                Text(title, color = cs.onSurface, fontSize = 13.5.sp, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                val arrow = if (item.kind == "swap") "⇄" else "→"
                Text("${item.fromAccountName} $arrow ${item.toAccountName}", color = cs.onSurfaceVariant, fontSize = 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }

            Column(horizontalAlignment = Alignment.End, verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(
                    text = if (item.estimatedValue > 0) "${item.estimatedValue} ◆" else item.cardRarity,
                    color = accent,
                    fontSize = 12.sp,
                    fontWeight = FontWeight.SemiBold
                )
                Text(timeLabel, color = cs.onSurfaceVariant, fontSize = 11.sp, fontFamily = FontFamily.Monospace)
            }
        }
    }
}
