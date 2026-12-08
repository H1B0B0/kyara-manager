package com.kyaramanager.mobile.ui.screens

import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.animateIntAsState
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.KeyboardArrowRight
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.AutoAwesome
import androidx.compose.material.icons.rounded.Bolt
import androidx.compose.material.icons.rounded.DeleteOutline
import androidx.compose.material.icons.rounded.Diamond
import androidx.compose.material.icons.rounded.Language
import androidx.compose.material.icons.rounded.Layers
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material.icons.rounded.SmartToy
import androidx.compose.material.icons.rounded.SwapHoriz
import androidx.compose.material.icons.rounded.Tune
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilledTonalIconButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.IconButtonDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import com.kyaramanager.mobile.BuildConfig
import com.kyaramanager.mobile.MobileUiState
import com.kyaramanager.mobile.core.AccountMode
import com.kyaramanager.mobile.core.AccountSnapshot
import com.kyaramanager.mobile.core.PullEntry
import com.kyaramanager.mobile.ui.components.ExpressiveButton
import com.kyaramanager.mobile.ui.components.ExpressiveMorphingLoader
import com.kyaramanager.mobile.ui.components.ExpressiveMotion
import com.kyaramanager.mobile.ui.components.ExpressiveSwitch
import com.kyaramanager.mobile.ui.components.ExpressiveTonalButton
import com.kyaramanager.mobile.ui.components.ExpressiveWavyProgressIndicator
import com.kyaramanager.mobile.ui.theme.ObsidianColors
import com.kyaramanager.mobile.ui.theme.rarityLabel
import kotlinx.coroutines.delay
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

private val BentoRadius = 28.dp

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun DashboardScreen(
    state: MobileUiState,
    onSelectAccount: (String) -> Unit,
    onToggleMaster: (String, Boolean) -> Unit,
    onCycleMode: (String, AccountMode) -> Unit,
    onSyncAccount: (String) -> Unit,
    onOpenKyara: (String) -> Unit,
    onOpenCockpit: (String) -> Unit,
    onDeleteAccount: (String) -> Unit,
    onRequestAddAccount: () -> Unit,
    onRequestBatteryExemption: () -> Unit,
    onSyncAll: () -> Unit,
    onInstallUpdate: () -> Unit,
    onOpenTrades: () -> Unit = {},
    onOpenBooster: (String) -> Unit = {},
    onOpenTrophies: () -> Unit = {}
) {
    val haptics = LocalHapticFeedback.current
    val cs = MaterialTheme.colorScheme

    var scopeKey by rememberSaveable { mutableStateOf("ALL") }
    LaunchedEffect(state.snapshots.size, state.selectedAccountId) {
        if (state.snapshots.size <= 1) {
            scopeKey = state.snapshots.firstOrNull()?.account?.id ?: "ALL"
        } else if (scopeKey != "ALL" && state.snapshots.none { it.account.id == scopeKey }) {
            scopeKey = "ALL"
        }
    }

    val isAllScope = scopeKey == "ALL" && state.snapshots.size >= 2
    val scopedSnapshots = remember(state.snapshots, scopeKey, isAllScope) {
        if (isAllScope) state.snapshots
        else listOfNotNull(
            state.snapshots.firstOrNull { it.account.id == scopeKey }
                ?: state.snapshots.firstOrNull { it.account.id == state.selectedAccountId }
                ?: state.snapshots.firstOrNull()
        )
    }
    val targetSnap = scopedSnapshots.firstOrNull { !it.needsLogin } ?: scopedSnapshots.firstOrNull()
    val scopedPulls = remember(state.pulls, scopeKey, isAllScope) {
        val base = if (isAllScope) state.pulls else state.pulls.filter { it.accountId == scopeKey }
        base.take(10)
    }

    val activePilots = state.snapshots.count { it.stats.masterEnabled && !it.needsLogin }
    val totalAccounts = state.snapshots.size.coerceAtLeast(1)
    val totalChakra = scopedSnapshots.sumOf { it.stats.chakra }
    val boostersCount = scopedSnapshots.sumOf { it.stats.boostersCount }
    val boostersMax = scopedSnapshots.sumOf { it.stats.boostersMax.coerceAtLeast(1) }.coerceAtLeast(10)
    val bonusPacks = scopedSnapshots.sumOf { it.stats.bonusPacks }
    val pityValue = scopedSnapshots.maxOfOrNull { it.stats.pity } ?: 0
    val lastCycleAt = scopedSnapshots.maxOfOrNull { it.stats.lastCycleAt } ?: 0L

    var isRefreshing by remember { mutableStateOf(false) }
    LaunchedEffect(isRefreshing) {
        if (isRefreshing) {
            delay(1_100L)
            isRefreshing = false
        }
    }

    PullToRefreshBox(
        isRefreshing = isRefreshing,
        onRefresh = {
            haptics.performHapticFeedback(HapticFeedbackType.LongPress)
            isRefreshing = true
            if (isAllScope) onSyncAll() else targetSnap?.let { onSyncAccount(it.account.id) } ?: onSyncAll()
        },
        modifier = Modifier.fillMaxSize()
    ) {
        LazyColumn(
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 10.dp, bottom = 108.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp)
        ) {
            // 1. Minimal Open Top Bar (no hero card!)
            item {
                OpenTopBar(
                    version = BuildConfig.VERSION_NAME,
                    activePilots = activePilots,
                    totalAccounts = totalAccounts,
                    serviceRunning = state.serviceRunning,
                    isSyncing = isRefreshing,
                    onStatusClick = {
                        targetSnap?.let { onOpenCockpit(it.account.id) }
                    },
                    onSync = {
                        haptics.performHapticFeedback(HapticFeedbackType.LongPress)
                        isRefreshing = true
                        if (isAllScope) onSyncAll() else targetSnap?.let { onSyncAccount(it.account.id) } ?: onSyncAll()
                    }
                )
            }

            // 2. Monumental Open-Canvas Chakra Balance floating directly on Aurora
            item {
                OpenChakraHero(
                    totalChakra = totalChakra,
                    isAllScope = isAllScope,
                    activeSnap = targetSnap,
                    lastCycleAt = lastCycleAt
                )
            }

            // 3. Account Switcher Pill Row
            item {
                AccountSwitcherPillRow(
                    snapshots = state.snapshots,
                    scopeKey = scopeKey,
                    isAllScope = isAllScope,
                    onSelectScope = { key ->
                        haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                        scopeKey = key
                        if (key != "ALL") onSelectAccount(key)
                    },
                    onAddAccount = {
                        haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                        onRequestAddAccount()
                    }
                )
            }

            if (state.updateInfo?.hasUpdate == true) {
                item {
                    UpdateAvailableCard(
                        latestVersion = state.updateInfo.latestVersion,
                        downloadProgress = state.downloadProgress,
                        onInstallClick = onInstallUpdate
                    )
                }
            }

            if (!state.ignoringBatteryOptimizations && state.prefs.backgroundServiceEnabled && activePilots > 0) {
                item {
                    BatteryOptimizationBanner(onClick = onRequestBatteryExemption)
                }
            }

            // 4. Asymmetric M3 Expressive Bento Grid (Boosters tall tile + Pity ring / Échanges stack)
            item {
                AsymmetricBentoGrid(
                    boostersCount = boostersCount,
                    boostersMax = boostersMax,
                    bonusPacks = bonusPacks,
                    pity = pityValue,
                    cardsTransferred = state.autoTradeStatus.cardsTransferredTotal,
                    protectedDuplicates = state.autoTradeStatus.protectedDuplicateCount,
                    firstMonogram = state.snapshots.getOrNull(0)?.account?.name?.firstOrNull()?.uppercaseChar()?.toString() ?: "P",
                    secondMonogram = state.snapshots.getOrNull(1)?.account?.name?.firstOrNull()?.uppercaseChar()?.toString() ?: "S",
                    hasMultipleAccounts = state.snapshots.size >= 2,
                    onOpenBooster = {
                        val snap = targetSnap
                        if (snap != null) {
                            if (snap.needsLogin) onOpenKyara(snap.account.id)
                            else onOpenBooster(snap.account.id)
                        }
                    },
                    onOpenTrades = onOpenTrades
                )
            }

            // 5. Full-Width Pilote Auto Capsule
            if (targetSnap != null) {
                item {
                    PiloteAutoCapsule(
                        snap = targetSnap,
                        isAllScope = isAllScope,
                        activePilots = activePilots,
                        totalAccounts = totalAccounts,
                        canDelete = !isAllScope && state.snapshots.size > 1,
                        onToggleMaster = { enabled ->
                            if (isAllScope) {
                                state.snapshots.forEach { onToggleMaster(it.account.id, enabled) }
                            } else {
                                onToggleMaster(targetSnap.account.id, enabled)
                            }
                        },
                        onCycleMode = {
                            val next = when (targetSnap.account.mode) {
                                AccountMode.SILENT -> AccountMode.HYBRID
                                AccountMode.HYBRID -> AccountMode.MANUAL
                                AccountMode.MANUAL -> AccountMode.SILENT
                            }
                            onCycleMode(targetSnap.account.id, next)
                        },
                        onOpenCockpit = { onOpenCockpit(targetSnap.account.id) },
                        onOpenKyara = { onOpenKyara(targetSnap.account.id) },
                        onDeleteAccount = { onDeleteAccount(targetSnap.account.id) }
                    )
                }
            }

            // 6. Collector's Trophy Strip
            item {
                CollectorTrophyStrip(
                    pulls = scopedPulls,
                    onSeeAll = onOpenTrophies
                )
            }
        }
    }
}

@Composable
private fun OpenTopBar(
    version: String,
    activePilots: Int,
    totalAccounts: Int,
    serviceRunning: Boolean,
    isSyncing: Boolean,
    onStatusClick: () -> Unit,
    onSync: () -> Unit
) {
    val cs = MaterialTheme.colorScheme
    val isLive = activePilots > 0 && serviceRunning
    val pillBg = if (activePilots > 0) cs.tertiaryContainer.copy(alpha = 0.72f) else cs.surfaceContainerHigh.copy(alpha = 0.75f)
    val pillText = if (activePilots > 0) cs.tertiary else cs.onSurfaceVariant

    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(top = 4.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Box(
                modifier = Modifier
                    .size(36.dp)
                    .background(cs.primaryContainer.copy(alpha = 0.85f), RoundedCornerShape(12.dp)),
                contentAlignment = Alignment.Center
            ) {
                Icon(
                    imageVector = Icons.Rounded.Diamond,
                    contentDescription = null,
                    tint = cs.primary,
                    modifier = Modifier.size(20.dp)
                )
            }
            Row(
                verticalAlignment = Alignment.Bottom,
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                Text(
                    text = "Kyara",
                    color = cs.onBackground,
                    fontSize = 21.sp,
                    fontWeight = FontWeight.ExtraBold,
                    letterSpacing = (-0.5).sp
                )
                Text(
                    text = "v$version",
                    color = cs.onSurfaceVariant.copy(alpha = 0.72f),
                    fontSize = 11.sp,
                    fontFamily = FontFamily.Monospace,
                    modifier = Modifier.padding(bottom = 2.dp)
                )
            }
        }

        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Surface(
                color = pillBg,
                shape = RoundedCornerShape(999.dp),
                modifier = Modifier
                    .clip(RoundedCornerShape(999.dp))
                    .clickable(onClick = onStatusClick)
            ) {
                Row(
                    modifier = Modifier.padding(horizontal = 11.dp, vertical = 6.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Box(
                        modifier = Modifier
                            .size(7.dp)
                            .clip(CircleShape)
                            .background(if (isLive || activePilots > 0) ObsidianColors.Emerald else cs.outline)
                    )
                    Text(
                        text = if (isLive) "Natif · $activePilots/$totalAccounts" else "Pilotes · $activePilots/$totalAccounts",
                        color = pillText,
                        fontSize = 12.sp,
                        fontWeight = FontWeight.SemiBold
                    )
                }
            }

            val refreshInteraction = remember { MutableInteractionSource() }
            val refreshPressed by refreshInteraction.collectIsPressedAsState()
            val refreshScale by animateFloatAsState(
                targetValue = if (refreshPressed) 0.88f else 1f,
                animationSpec = ExpressiveMotion.spatialFloat,
                label = "syncBounce"
            )
            FilledTonalIconButton(
                onClick = onSync,
                interactionSource = refreshInteraction,
                colors = IconButtonDefaults.filledTonalIconButtonColors(
                    containerColor = cs.surfaceContainer.copy(alpha = 0.82f),
                    contentColor = cs.onSurfaceVariant
                ),
                modifier = Modifier
                    .size(38.dp)
                    .border(1.dp, cs.outlineVariant, CircleShape)
                    .graphicsLayer { scaleX = refreshScale; scaleY = refreshScale }
            ) {
                if (isSyncing) {
                    ExpressiveMorphingLoader(size = 18.dp, color = cs.primary)
                } else {
                    Icon(
                        imageVector = Icons.Rounded.Refresh,
                        contentDescription = "Synchroniser",
                        modifier = Modifier.size(18.dp)
                    )
                }
            }
        }
    }
}

@Composable
private fun OpenChakraHero(
    totalChakra: Int,
    isAllScope: Boolean,
    activeSnap: AccountSnapshot?,
    lastCycleAt: Long
) {
    val cs = MaterialTheme.colorScheme
    val animatedChakra by animateIntAsState(
        targetValue = totalChakra,
        animationSpec = tween(durationMillis = 480),
        label = "openChakraCounter"
    )
    val formattedChakra = remember(animatedChakra) { formatNumberWithSpaces(animatedChakra) }
    val cycleTime = remember(lastCycleAt) {
        if (lastCycleAt > 0L) SimpleDateFormat("HH:mm", Locale.FRANCE).format(Date(lastCycleAt)) else null
    }
    val statusText = when {
        activeSnap == null -> "Aucun compte configuré"
        activeSnap.needsLogin && !isAllScope -> "${activeSnap.account.name} · Connexion requise"
        isAllScope -> "Solde cumulé synchronisé"
        else -> "${activeSnap.account.name} · Session active"
    }
    val chipText = when {
        activeSnap?.needsLogin == true && !isAllScope -> "Hors ligne"
        cycleTime != null -> "Cycle $cycleTime"
        else -> "Prêt"
    }
    val chipBg = if (activeSnap?.needsLogin == true && !isAllScope) ObsidianColors.WarningSoft else cs.tertiaryContainer.copy(alpha = 0.72f)
    val chipFg = if (activeSnap?.needsLogin == true && !isAllScope) ObsidianColors.Warning else cs.tertiary

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 2.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Text(
                text = formattedChakra,
                color = cs.onBackground,
                fontSize = 44.sp,
                fontWeight = FontWeight.ExtraBold,
                letterSpacing = (-1.2).sp,
                fontFamily = FontFamily.SansSerif,
                maxLines = 1
            )
            Icon(
                imageVector = Icons.Rounded.Diamond,
                contentDescription = "Chakra",
                tint = cs.primary,
                modifier = Modifier
                    .size(22.dp)
                    .offset(y = (-2).dp)
            )
        }

        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Surface(
                color = chipBg,
                shape = RoundedCornerShape(999.dp)
            ) {
                Text(
                    text = chipText,
                    color = chipFg,
                    fontSize = 12.sp,
                    fontWeight = FontWeight.SemiBold,
                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp)
                )
            }
            Text(
                text = statusText,
                color = cs.onSurfaceVariant,
                fontSize = 12.5.sp,
                fontWeight = FontWeight.Medium,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }
    }
}

@Composable
private fun AccountSwitcherPillRow(
    snapshots: List<AccountSnapshot>,
    scopeKey: String,
    isAllScope: Boolean,
    onSelectScope: (String) -> Unit,
    onAddAccount: () -> Unit
) {
    val cs = MaterialTheme.colorScheme

    Row(
        modifier = Modifier
            .fillMaxWidth()
            .horizontalScroll(rememberScrollState()),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        if (snapshots.size >= 2) {
            val activeBg = if (isAllScope) cs.primaryContainer.copy(alpha = 0.85f) else cs.surfaceContainer.copy(alpha = 0.78f)
            val activeFg = if (isAllScope) cs.primary else cs.onSurfaceVariant
            val activeBorder = if (isAllScope) cs.primary.copy(alpha = 0.65f) else cs.outlineVariant

            Surface(
                color = activeBg,
                border = BorderStroke(1.dp, activeBorder),
                shape = RoundedCornerShape(999.dp),
                modifier = Modifier
                    .clip(RoundedCornerShape(999.dp))
                    .clickable { onSelectScope("ALL") }
            ) {
                Row(
                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 7.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Row(horizontalArrangement = Arrangement.spacedBy((-6).dp)) {
                        snapshots.take(2).forEachIndexed { idx, s ->
                            val badgeColor = if (idx == 0) ObsidianColors.Indigo else ObsidianColors.Emerald
                            Box(
                                modifier = Modifier
                                    .size(20.dp)
                                    .clip(CircleShape)
                                    .background(badgeColor)
                                    .border(1.5.dp, cs.background, CircleShape),
                                contentAlignment = Alignment.Center
                            ) {
                                Text(
                                    text = s.account.name.firstOrNull()?.uppercaseChar()?.toString() ?: "${idx + 1}",
                                    color = Color.White,
                                    fontSize = 10.sp,
                                    fontWeight = FontWeight.Bold
                                )
                            }
                        }
                    }
                    Text(
                        text = "Tous",
                        color = activeFg,
                        fontSize = 13.sp,
                        fontWeight = FontWeight.SemiBold
                    )
                }
            }
        }

        snapshots.forEach { snap ->
            val selected = !isAllScope && (scopeKey == snap.account.id || snapshots.size == 1)
            val bg = if (selected) cs.primaryContainer.copy(alpha = 0.85f) else cs.surfaceContainer.copy(alpha = 0.78f)
            val fg = if (selected) cs.primary else cs.onSurfaceVariant
            val border = if (selected) cs.primary.copy(alpha = 0.65f) else cs.outlineVariant
            val statusColor = when {
                snap.needsLogin -> ObsidianColors.Warning
                snap.stats.masterEnabled -> ObsidianColors.Emerald
                else -> cs.outline
            }
            val monogram = snap.account.name.firstOrNull()?.uppercaseChar()?.toString() ?: "K"

            Surface(
                color = bg,
                border = BorderStroke(1.dp, border),
                shape = RoundedCornerShape(999.dp),
                modifier = Modifier
                    .clip(RoundedCornerShape(999.dp))
                    .clickable { onSelectScope(snap.account.id) }
            ) {
                Row(
                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 7.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Box(modifier = Modifier.size(20.dp)) {
                        Box(
                            modifier = Modifier
                                .fillMaxSize()
                                .clip(CircleShape)
                                .background(cs.primary.copy(alpha = 0.22f)),
                            contentAlignment = Alignment.Center
                        ) {
                            Text(
                                text = monogram,
                                color = cs.primary,
                                fontSize = 10.sp,
                                fontWeight = FontWeight.Bold
                            )
                        }
                        Box(
                            modifier = Modifier
                                .align(Alignment.BottomEnd)
                                .size(7.dp)
                                .clip(CircleShape)
                                .background(statusColor)
                                .border(1.dp, cs.background, CircleShape)
                        )
                    }
                    Text(
                        text = snap.account.name,
                        color = fg,
                        fontSize = 13.sp,
                        fontWeight = FontWeight.SemiBold,
                        maxLines = 1
                    )
                }
            }
        }

        Surface(
            color = cs.surfaceContainer.copy(alpha = 0.72f),
            border = BorderStroke(1.dp, cs.outlineVariant),
            shape = RoundedCornerShape(999.dp),
            modifier = Modifier
                .clip(RoundedCornerShape(999.dp))
                .clickable(onClick = onAddAccount)
        ) {
            Row(
                modifier = Modifier.padding(horizontal = 10.dp, vertical = 7.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(4.dp)
            ) {
                Icon(
                    imageVector = Icons.Rounded.Add,
                    contentDescription = "Ajouter un compte",
                    tint = cs.onSurfaceVariant,
                    modifier = Modifier.size(16.dp)
                )
            }
        }
    }
}

@Composable
private fun AsymmetricBentoGrid(
    boostersCount: Int,
    boostersMax: Int,
    bonusPacks: Int,
    pity: Int,
    cardsTransferred: Int,
    protectedDuplicates: Int,
    firstMonogram: String,
    secondMonogram: String,
    hasMultipleAccounts: Boolean,
    onOpenBooster: () -> Unit,
    onOpenTrades: () -> Unit
) {
    val cs = MaterialTheme.colorScheme
    val boosterProgress = (boostersCount.toFloat() / boostersMax.coerceAtLeast(1).toFloat()).coerceIn(0f, 1f)
    val boosterChip = when {
        bonusPacks > 0 -> "+$bonusPacks bonus"
        boostersCount > 0 -> "Prêt"
        else -> "Recharge"
    }
    val pityClamped = pity.coerceIn(0, 250)
    val pityTargetFraction = (pityClamped / 250f).coerceIn(0f, 1f)
    val pitySweepFraction by animateFloatAsState(
        targetValue = pityTargetFraction,
        animationSpec = spring(dampingRatio = Spring.DampingRatioLowBouncy, stiffness = Spring.StiffnessLow),
        label = "pityRadial"
    )
    val pityPct = (pityTargetFraction * 100f).toInt()
    val pityRemaining = (250 - pityClamped).coerceAtLeast(0)

    Row(
        modifier = Modifier
            .fillMaxWidth()
            .height(IntrinsicSize.Min),
        horizontalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        // Tall Left Tile: Boosters
        Surface(
            color = cs.surfaceContainer.copy(alpha = 0.80f),
            border = BorderStroke(1.dp, cs.outlineVariant),
            shape = RoundedCornerShape(BentoRadius),
            modifier = Modifier
                .weight(1f)
                .fillMaxHeight()
        ) {
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(16.dp),
                verticalArrangement = Arrangement.SpaceBetween
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.Top
                ) {
                    Box(
                        modifier = Modifier
                            .size(40.dp)
                            .background(cs.primaryContainer.copy(alpha = 0.85f), RoundedCornerShape(14.dp)),
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.Layers,
                            contentDescription = null,
                            tint = cs.primary,
                            modifier = Modifier.size(20.dp)
                        )
                    }
                    Surface(
                        color = cs.surfaceContainerHigh.copy(alpha = 0.85f),
                        shape = RoundedCornerShape(999.dp)
                    ) {
                        Text(
                            text = boosterChip,
                            color = cs.onSurfaceVariant,
                            fontSize = 11.5.sp,
                            fontWeight = FontWeight.Medium,
                            modifier = Modifier.padding(horizontal = 9.dp, vertical = 4.dp)
                        )
                    }
                }

                Column(
                    modifier = Modifier.padding(vertical = 12.dp),
                    verticalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    Text(
                        text = "Boosters prêts",
                        color = cs.onSurfaceVariant,
                        fontSize = 13.sp,
                        fontWeight = FontWeight.Medium
                    )
                    Row(
                        verticalAlignment = Alignment.Bottom,
                        horizontalArrangement = Arrangement.spacedBy(4.dp)
                    ) {
                        Text(
                            text = "$boostersCount",
                            color = cs.onSurface,
                            fontSize = 30.sp,
                            fontWeight = FontWeight.ExtraBold
                        )
                        Text(
                            text = "/ $boostersMax",
                            color = cs.onSurfaceVariant.copy(alpha = 0.72f),
                            fontSize = 15.5.sp,
                            fontWeight = FontWeight.SemiBold,
                            modifier = Modifier.padding(bottom = 3.dp)
                        )
                    }
                    Spacer(Modifier.height(4.dp))
                    ExpressiveWavyProgressIndicator(
                        progress = boosterProgress,
                        color = cs.primary,
                        trackColor = cs.outlineVariant,
                        animateWave = boostersCount > 0,
                        modifier = Modifier.fillMaxWidth()
                    )
                }

                ExpressiveButton(
                    onClick = onOpenBooster,
                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 10.dp),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Icon(Icons.Rounded.Bolt, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(6.dp))
                    Text("Ouvrir", fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                }
            }
        }

        // Right Column Stack: Pitié Mythique (Radial Ring) + Échanges
        Column(
            modifier = Modifier
                .weight(1f)
                .fillMaxHeight(),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            // Top Right Tile: Pitié Mythique
            Surface(
                color = cs.surfaceContainer.copy(alpha = 0.80f),
                border = BorderStroke(1.dp, cs.outlineVariant),
                shape = RoundedCornerShape(BentoRadius),
                modifier = Modifier
                    .fillMaxWidth()
                    .weight(1f)
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(14.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Column(
                        modifier = Modifier.weight(1f),
                        verticalArrangement = Arrangement.spacedBy(2.dp)
                    ) {
                        Text(
                            text = "Pitié Mythique",
                            color = cs.onSurfaceVariant,
                            fontSize = 12.5.sp,
                            fontWeight = FontWeight.Medium,
                            maxLines = 1
                        )
                        Row(
                            verticalAlignment = Alignment.Bottom,
                            horizontalArrangement = Arrangement.spacedBy(3.dp)
                        ) {
                            Text(
                                text = "$pityClamped",
                                color = cs.onSurface,
                                fontSize = 21.sp,
                                fontWeight = FontWeight.Bold
                            )
                            Text(
                                text = "/ 250",
                                color = cs.onSurfaceVariant.copy(alpha = 0.7f),
                                fontSize = 11.5.sp,
                                modifier = Modifier.padding(bottom = 2.dp)
                            )
                        }
                        Text(
                            text = "$pityRemaining restant(s)",
                            color = cs.secondary,
                            fontSize = 11.5.sp,
                            fontWeight = FontWeight.Medium,
                            maxLines = 1
                        )
                    }

                    Spacer(Modifier.width(6.dp))

                    Box(
                        modifier = Modifier.size(54.dp),
                        contentAlignment = Alignment.Center
                    ) {
                        val trackColor = cs.outlineVariant
                        val arcColor = cs.secondary
                        Canvas(modifier = Modifier.fillMaxSize()) {
                            val strokePx = 5.dp.toPx()
                            drawArc(
                                color = trackColor,
                                startAngle = -90f,
                                sweepAngle = 360f,
                                useCenter = false,
                                style = Stroke(width = strokePx, cap = StrokeCap.Round)
                            )
                            drawArc(
                                color = arcColor,
                                startAngle = -90f,
                                sweepAngle = 360f * pitySweepFraction,
                                useCenter = false,
                                style = Stroke(width = strokePx, cap = StrokeCap.Round)
                            )
                        }
                        Text(
                            text = "$pityPct%",
                            color = cs.onSurface,
                            fontSize = 11.5.sp,
                            fontWeight = FontWeight.Bold
                        )
                    }
                }
            }

            // Bottom Right Tile: Échanges
            Surface(
                color = cs.surfaceContainer.copy(alpha = 0.80f),
                border = BorderStroke(1.dp, cs.outlineVariant),
                shape = RoundedCornerShape(BentoRadius),
                modifier = Modifier
                    .fillMaxWidth()
                    .weight(1f)
                    .clip(RoundedCornerShape(BentoRadius))
                    .clickable(onClick = onOpenTrades)
            ) {
                Column(
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(14.dp),
                    verticalArrangement = Arrangement.SpaceBetween
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(4.dp)
                        ) {
                            Box(
                                modifier = Modifier
                                    .size(24.dp)
                                    .clip(CircleShape)
                                    .background(cs.primaryContainer),
                                contentAlignment = Alignment.Center
                            ) {
                                Text(firstMonogram, color = cs.primary, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                            }
                            Icon(
                                imageVector = Icons.Rounded.SwapHoriz,
                                contentDescription = null,
                                tint = cs.onSurfaceVariant,
                                modifier = Modifier.size(15.dp)
                            )
                            Box(
                                modifier = Modifier
                                    .size(24.dp)
                                    .clip(CircleShape)
                                    .background(if (hasMultipleAccounts) cs.tertiaryContainer else cs.surfaceContainerHighest),
                                contentAlignment = Alignment.Center
                            ) {
                                Text(
                                    text = if (hasMultipleAccounts) secondMonogram else "·",
                                    color = if (hasMultipleAccounts) cs.tertiary else cs.onSurfaceVariant,
                                    fontSize = 11.sp,
                                    fontWeight = FontWeight.Bold
                                )
                            }
                        }
                        Icon(
                            imageVector = Icons.AutoMirrored.Rounded.KeyboardArrowRight,
                            contentDescription = "Ouvrir Échanges",
                            tint = cs.onSurfaceVariant,
                            modifier = Modifier.size(18.dp)
                        )
                    }

                    Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        Text(
                            text = "Échanges",
                            color = cs.onSurface,
                            fontSize = 13.5.sp,
                            fontWeight = FontWeight.SemiBold
                        )
                        Text(
                            text = "$cardsTransferred transf. · $protectedDuplicates prot.",
                            color = cs.onSurfaceVariant,
                            fontSize = 11.5.sp,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun PiloteAutoCapsule(
    snap: AccountSnapshot,
    isAllScope: Boolean,
    activePilots: Int,
    totalAccounts: Int,
    canDelete: Boolean,
    onToggleMaster: (Boolean) -> Unit,
    onCycleMode: () -> Unit,
    onOpenCockpit: () -> Unit,
    onOpenKyara: () -> Unit,
    onDeleteAccount: () -> Unit
) {
    val cs = MaterialTheme.colorScheme
    val isEnabled = if (isAllScope) activePilots > 0 else snap.stats.masterEnabled
    val modeLabel = when (snap.account.mode) {
        AccountMode.SILENT -> "Silencieux"
        AccountMode.HYBRID -> "Hybride"
        AccountMode.MANUAL -> "Manuel"
    }
    val title = when {
        snap.needsLogin && !isAllScope -> "Connexion requise (${snap.account.name})"
        isAllScope && isEnabled -> "Pilote actif ($activePilots/$totalAccounts)"
        isEnabled -> "Pilote actif"
        else -> "Pilote en pause"
    }
    val subtitle = when {
        snap.needsLogin && !isAllScope -> "Ouvre Kyara Live pour te connecter"
        isAllScope -> "Synchronisation globale multi-comptes"
        else -> "Mode $modeLabel · Toucher pour changer"
    }
    val badgeBg = when {
        snap.needsLogin && !isAllScope -> ObsidianColors.WarningSoft
        isEnabled -> cs.tertiaryContainer.copy(alpha = 0.85f)
        else -> cs.surfaceContainerHigh
    }
    val badgeTint = when {
        snap.needsLogin && !isAllScope -> ObsidianColors.Warning
        isEnabled -> cs.tertiary
        else -> cs.onSurfaceVariant
    }

    Surface(
        color = cs.surfaceContainer.copy(alpha = 0.82f),
        border = BorderStroke(1.dp, cs.outlineVariant),
        shape = RoundedCornerShape(BentoRadius),
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(
            modifier = Modifier.padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Row(
                    modifier = Modifier
                        .weight(1f)
                        .clip(RoundedCornerShape(14.dp))
                        .clickable(enabled = !isAllScope && !snap.needsLogin, onClick = onCycleMode),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    Box(
                        modifier = Modifier
                            .size(40.dp)
                            .background(badgeBg, RoundedCornerShape(14.dp)),
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.SmartToy,
                            contentDescription = null,
                            tint = badgeTint,
                            modifier = Modifier.size(20.dp)
                        )
                    }
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = title,
                            color = cs.onSurface,
                            fontSize = 14.5.sp,
                            fontWeight = FontWeight.SemiBold,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                        Text(
                            text = subtitle,
                            color = cs.onSurfaceVariant,
                            fontSize = 12.sp,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                }

                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    if (canDelete) {
                        IconButton(
                            onClick = onDeleteAccount,
                            modifier = Modifier.size(34.dp)
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.DeleteOutline,
                                contentDescription = "Supprimer le compte",
                                tint = cs.onSurfaceVariant.copy(alpha = 0.72f),
                                modifier = Modifier.size(18.dp)
                            )
                        }
                    }
                    ExpressiveSwitch(
                        checked = isEnabled,
                        onCheckedChange = onToggleMaster
                    )
                }
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                ExpressiveTonalButton(
                    onClick = onOpenCockpit,
                    colors = ButtonDefaults.filledTonalButtonColors(
                        containerColor = cs.surfaceContainerHigh,
                        contentColor = cs.onSurface
                    ),
                    modifier = Modifier.weight(1f)
                ) {
                    Icon(Icons.Rounded.Tune, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(6.dp))
                    Text("Cockpit", fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                }
                ExpressiveTonalButton(
                    onClick = onOpenKyara,
                    colors = ButtonDefaults.filledTonalButtonColors(
                        containerColor = cs.primaryContainer,
                        contentColor = cs.primary
                    ),
                    modifier = Modifier.weight(1f)
                ) {
                    Icon(Icons.Rounded.Language, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(6.dp))
                    Text("Kyara Live", fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                }
            }
        }
    }
}

@Composable
private fun CollectorTrophyStrip(
    pulls: List<PullEntry>,
    onSeeAll: () -> Unit
) {
    val cs = MaterialTheme.colorScheme

    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 2.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Text(
                text = "Derniers drops rares",
                color = cs.onBackground,
                fontSize = 15.5.sp,
                fontWeight = FontWeight.Bold
            )
            Row(
                verticalAlignment = Alignment.CenterVertically,
                modifier = Modifier
                    .clip(RoundedCornerShape(999.dp))
                    .clickable(onClick = onSeeAll)
                    .padding(horizontal = 6.dp, vertical = 2.dp)
            ) {
                Text(
                    text = "Voir tout",
                    color = cs.primary,
                    fontSize = 12.5.sp,
                    fontWeight = FontWeight.SemiBold
                )
                Icon(
                    imageVector = Icons.AutoMirrored.Rounded.KeyboardArrowRight,
                    contentDescription = null,
                    tint = cs.primary,
                    modifier = Modifier.size(16.dp)
                )
            }
        }

        if (pulls.isEmpty()) {
            Surface(
                color = cs.surfaceContainer.copy(alpha = 0.72f),
                border = BorderStroke(1.dp, cs.outlineVariant),
                shape = RoundedCornerShape(24.dp),
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(24.dp))
                    .clickable(onClick = onSeeAll)
            ) {
                Row(
                    modifier = Modifier.padding(16.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    Box(
                        modifier = Modifier
                            .size(38.dp)
                            .background(cs.primaryContainer.copy(alpha = 0.8f), RoundedCornerShape(12.dp)),
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.AutoAwesome,
                            contentDescription = null,
                            tint = cs.primary,
                            modifier = Modifier.size(20.dp)
                        )
                    }
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = "Collection prête à briller",
                            color = cs.onSurface,
                            fontSize = 13.5.sp,
                            fontWeight = FontWeight.SemiBold
                        )
                        Text(
                            text = "Les prochaines cartes Mythiques & Légendaires apparaîtront ici.",
                            color = cs.onSurfaceVariant,
                            fontSize = 12.sp
                        )
                    }
                }
            }
        } else {
            LazyRow(
                horizontalArrangement = Arrangement.spacedBy(10.dp),
                contentPadding = PaddingValues(end = 4.dp)
            ) {
                items(pulls, key = { p -> "${p.accountId}_${p.characterId}_${p.pulledAt}" }) { pull ->
                    FoilTrophyCard(pull = pull, onClick = onSeeAll)
                }
            }
        }
    }
}

@Composable
private fun FoilTrophyCard(
    pull: PullEntry,
    onClick: () -> Unit
) {
    val foilGradient = remember(pull.rarity) {
        when (pull.rarity.uppercase()) {
            "M" -> Brush.linearGradient(listOf(Color(0xFF2D1F5E), Color(0xFF7C3AED), Color(0xFFF59E0B)))
            "L" -> Brush.linearGradient(listOf(Color(0xFF102A43), Color(0xFF2563EB), Color(0xFF38BDF8)))
            "E" -> Brush.linearGradient(listOf(Color(0xFF2A1635), Color(0xFFA21CAF), Color(0xFFF472B6)))
            else -> Brush.linearGradient(listOf(Color(0xFF132A24), Color(0xFF059669), Color(0xFF34D399)))
        }
    }

    Box(
        modifier = Modifier
            .width(146.dp)
            .height(132.dp)
            .clip(RoundedCornerShape(24.dp))
            .background(foilGradient)
            .border(1.dp, Color.White.copy(alpha = 0.22f), RoundedCornerShape(24.dp))
            .clickable(onClick = onClick)
    ) {
        if (!pull.image.isNullOrBlank()) {
            AsyncImage(
                model = pull.image,
                contentDescription = pull.name,
                contentScale = ContentScale.Crop,
                modifier = Modifier
                    .fillMaxSize()
                    .alpha(0.32f)
            )
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .background(
                        Brush.verticalGradient(
                            colors = listOf(Color.Black.copy(alpha = 0.15f), Color.Black.copy(alpha = 0.65f))
                        )
                    )
            )
        } else {
            Icon(
                imageVector = Icons.Rounded.Diamond,
                contentDescription = null,
                tint = Color.White.copy(alpha = 0.22f),
                modifier = Modifier
                    .align(Alignment.Center)
                    .size(36.dp)
            )
        }

        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(12.dp),
            verticalArrangement = Arrangement.SpaceBetween
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Surface(
                    color = Color.Black.copy(alpha = 0.35f),
                    shape = RoundedCornerShape(999.dp)
                ) {
                    Text(
                        text = rarityLabel(pull.rarity),
                        color = Color.White,
                        fontSize = 10.5.sp,
                        fontWeight = FontWeight.SemiBold,
                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp)
                    )
                }
            }

            Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(
                    text = pull.name,
                    color = Color.White,
                    fontSize = 13.sp,
                    fontWeight = FontWeight.Bold,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
                Text(
                    text = pull.accountName,
                    color = Color.White.copy(alpha = 0.80f),
                    fontSize = 11.sp,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }
        }
    }
}

private fun formatNumberWithSpaces(value: Int): String =
    String.format(Locale.FRANCE, "%,d", value).replace('\u00A0', ' ').replace('\u202F', ' ')
