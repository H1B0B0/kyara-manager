package com.kyaramanager.mobile.ui.screens

import com.kyaramanager.mobile.R
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateDpAsState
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
import androidx.compose.foundation.layout.aspectRatio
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
import androidx.compose.foundation.lazy.itemsIndexed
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
import androidx.compose.material.icons.rounded.MusicNote
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material.icons.rounded.SmartToy
import androidx.compose.material.icons.rounded.SwapHoriz
import androidx.compose.material.icons.rounded.Tune
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilledTonalIconButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.IconButtonDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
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
import androidx.compose.ui.draw.clip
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
import com.kyaramanager.mobile.ui.components.AccountAvatar
import com.kyaramanager.mobile.ui.components.ExpressiveButton
import com.kyaramanager.mobile.ui.components.ExpressiveCircularWavyProgressIndicator
import com.kyaramanager.mobile.ui.components.ExpressiveLivingEmblem
import com.kyaramanager.mobile.ui.components.ExpressiveMorphingIconBadge
import com.kyaramanager.mobile.ui.components.ExpressiveMorphingLoader
import com.kyaramanager.mobile.ui.components.ExpressiveMotion
import com.kyaramanager.mobile.ui.components.ExpressivePolygon
import com.kyaramanager.mobile.ui.components.ExpressiveRollingCounter
import com.kyaramanager.mobile.ui.components.ExpressiveSwitch
import com.kyaramanager.mobile.ui.components.ExpressiveTonalButton
import com.kyaramanager.mobile.ui.components.ExpressiveWavyProgressIndicator
import com.kyaramanager.mobile.ui.components.FloatingCardPreviewOverlay
import com.kyaramanager.mobile.ui.components.KyaraFullBleedCard
import com.kyaramanager.mobile.ui.theme.ObsidianColors
import com.kyaramanager.mobile.ui.theme.rarityAccentColor
import com.kyaramanager.mobile.ui.theme.rarityLabel
import kotlinx.coroutines.delay
import java.text.DateFormat
import java.text.NumberFormat
import java.util.Date

private val BentoRadius = 28.dp

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun DashboardScreen(
    state: MobileUiState,
    onSelectAccount: (String) -> Unit,
    onToggleMaster: (List<String>, Boolean) -> Unit,
    onCycleMode: (String, AccountMode) -> Unit,
    onSyncAccount: (String) -> Unit,
    onOpenKyara: (String) -> Unit,
    onOpenSounds: (String) -> Unit,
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
    val recordsSnap = scopedSnapshots.firstOrNull { !it.needsLogin && it.account.id == state.selectedAccountId }
        ?: targetSnap?.takeUnless { it.needsLogin }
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
    var previewPullIndex by remember { mutableStateOf<Int?>(null) }
    var pendingDeleteAccount by remember { mutableStateOf<AccountSnapshot?>(null) }
    LaunchedEffect(isRefreshing) {
        if (isRefreshing) {
            delay(1_100L)
            isRefreshing = false
        }
    }

    Box(modifier = Modifier.fillMaxSize()) {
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
            contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 10.dp, bottom = 124.dp),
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
                    firstSnap = state.snapshots.getOrNull(0),
                    secondSnap = state.snapshots.getOrNull(1),
                    hasMultipleAccounts = state.snapshots.size >= 2,
                    onOpenBooster = {
                        // The overview must never open another profile's pack.
                        val snap = scopedSnapshots.firstOrNull { it.account.id == state.selectedAccountId }
                            ?: scopedSnapshots.singleOrNull()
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
                            val accountIds = if (isAllScope) state.snapshots.map { it.account.id }
                                else listOf(targetSnap.account.id)
                            onToggleMaster(accountIds, enabled)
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
                        onDeleteAccount = { pendingDeleteAccount = targetSnap }
                    )
                }
            }

            // 6. Collector's Trophy Strip
            item {
                CollectorTrophyStrip(
                    pulls = scopedPulls,
                    onSeeAll = onOpenTrophies,
                    onCardClick = { idx -> previewPullIndex = idx }
                )
            }

            if (recordsSnap != null) {
                item {
                    KyaraRecordsCard(recordsSnap, showAccount = isAllScope) {
                        onOpenSounds(recordsSnap.account.id)
                    }
                }
            }
        }
        }

        val activeIdx = previewPullIndex
        if (activeIdx != null && activeIdx in scopedPulls.indices) {
            FloatingCardPreviewOverlay(
                pulls = scopedPulls,
                initialIndex = activeIdx,
                onDismiss = { previewPullIndex = null }
            )
        }

        val toDelete = pendingDeleteAccount
        if (toDelete != null) {
            AlertDialog(
                onDismissRequest = { pendingDeleteAccount = null },
                title = {
                    Text(
                        text = stringResource(R.string.screen_delete_named_profile, toDelete.account.name),
                        fontWeight = FontWeight.Bold
                    )
                },
                text = {
                    Text(
                        text = stringResource(R.string.screen_delete_confirm_message, toDelete.account.name),
                        color = cs.onSurfaceVariant,
                        fontSize = 13.5.sp
                    )
                },
                confirmButton = {
                    TextButton(
                        onClick = {
                            pendingDeleteAccount = null
                            onDeleteAccount(toDelete.account.id)
                        }
                    ) {
                        Text(
                            text = stringResource(R.string.screen_delete),
                            color = cs.error,
                            fontWeight = FontWeight.Bold
                        )
                    }
                },
                dismissButton = {
                    TextButton(onClick = { pendingDeleteAccount = null }) {
                        Text(stringResource(R.string.screen_cancel))
                    }
                }
            )
        }
    }
}

@Composable
private fun KyaraRecordsCard(snap: AccountSnapshot, showAccount: Boolean, onOpen: () -> Unit) {
    val cs = MaterialTheme.colorScheme
    val sounds = snap.stats.sounds
    val title = stringResource(R.string.screen_kyara_records)
    Surface(
        onClick = onOpen,
        modifier = Modifier.fillMaxWidth(),
        color = cs.surfaceContainer.copy(alpha = 0.82f),
        border = BorderStroke(1.dp, cs.outlineVariant),
        shape = RoundedCornerShape(BentoRadius)
    ) {
        Row(
            modifier = Modifier.padding(16.dp),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Icon(Icons.Rounded.MusicNote, contentDescription = null, tint = cs.primary)
            Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(
                    text = if (showAccount) "$title · ${snap.account.name}" else title,
                    color = cs.onSurface,
                    style = MaterialTheme.typography.titleSmall,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
                Text(
                    text = if (sounds == null) stringResource(R.string.screen_records_open)
                        else stringResource(R.string.screen_records_progress, sounds.owned, sounds.total, sounds.notes),
                    color = cs.onSurfaceVariant,
                    style = MaterialTheme.typography.bodySmall
                )
                if (sounds != null && sounds.total > 0) {
                    ExpressiveWavyProgressIndicator(
                        progress = (sounds.owned.toFloat() / sounds.total).coerceIn(0f, 1f),
                        color = cs.primary,
                        trackColor = cs.outlineVariant,
                        animateWave = false,
                        modifier = Modifier.fillMaxWidth()
                    )
                }
            }
            Icon(Icons.AutoMirrored.Rounded.KeyboardArrowRight, contentDescription = null, tint = cs.onSurfaceVariant)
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
            ExpressiveMorphingIconBadge(
                morphed = isSyncing || isLive,
                from = ExpressivePolygon.Squircle,
                to = ExpressivePolygon.Clover4,
                rotateWhenActive = isSyncing,
                containerColor = cs.primaryContainer.copy(alpha = 0.88f),
                contentColor = cs.primary,
                size = 38.dp
            ) {
                Icon(
                    imageVector = Icons.Rounded.Diamond,
                    contentDescription = null,
                    tint = cs.primary,
                    modifier = Modifier.size(19.dp)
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
                        text = if (isLive) stringResource(R.string.screen_dashboard_native_activity, activePilots, totalAccounts) else stringResource(R.string.screen_dashboard_pilots_activity, activePilots, totalAccounts),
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
                        contentDescription = stringResource(R.string.screen_sync),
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
    val locale = LocalConfiguration.current.locales[0]
    val integerFormat = remember(locale) { NumberFormat.getIntegerInstance(locale) }
    val formattedChakra = remember(animatedChakra, integerFormat) { integerFormat.format(animatedChakra) }
    val timeFmt = remember(locale) { DateFormat.getTimeInstance(DateFormat.SHORT, locale) }
    val cycleTime = remember(lastCycleAt, timeFmt) {
        if (lastCycleAt > 0L) timeFmt.format(Date(lastCycleAt)) else null
    }
    val statusText = when {
        activeSnap == null -> stringResource(R.string.screen_no_accounts_configured)
        activeSnap.stats.isGuest && !isAllScope -> stringResource(R.string.screen_account_link_discord, activeSnap.account.name)
        activeSnap.needsLogin && !isAllScope -> stringResource(R.string.screen_account_sign_in_required, activeSnap.account.name)
        isAllScope -> stringResource(R.string.screen_balance_synced)
        else -> stringResource(R.string.screen_account_session_active, activeSnap.account.name)
    }
    val chipText = when {
        activeSnap?.stats?.isGuest == true && !isAllScope -> stringResource(R.string.screen_guest_session)
        activeSnap?.needsLogin == true && !isAllScope -> stringResource(R.string.screen_offline)
        cycleTime != null -> stringResource(R.string.screen_last_cycle_time, cycleTime)
        else -> stringResource(R.string.screen_ready)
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
                contentDescription = stringResource(R.string.screen_chakra),
                tint = cs.secondary,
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
                            val badgeColor = if (idx == 0) ObsidianColors.Vermilion else ObsidianColors.Gold
                            AccountAvatar(
                                name = s.account.name,
                                avatarUrl = s.stats.avatarUrl,
                                size = 20.dp,
                                containerColor = badgeColor,
                                contentColor = if (idx == 0) Color.White else Color(0xFF1F1600),
                                modifier = Modifier.border(1.5.dp, cs.background, CircleShape)
                            )
                        }
                    }
                    Text(
                        text = stringResource(R.string.screen_all_accounts_short),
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
            val pillCorner by animateDpAsState(
                targetValue = if (selected) 24.dp else 14.dp,
                animationSpec = ExpressiveMotion.spatialDp,
                label = "accountPillCorner"
            )
            val statusColor = when {
                snap.needsLogin -> ObsidianColors.Warning
                snap.stats.masterEnabled -> ObsidianColors.Emerald
                else -> cs.outline
            }

            Surface(
                color = bg,
                border = BorderStroke(1.dp, border),
                shape = RoundedCornerShape(pillCorner),
                modifier = Modifier
                    .clip(RoundedCornerShape(pillCorner))
                    .clickable { onSelectScope(snap.account.id) }
            ) {
                Row(
                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 7.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Box(modifier = Modifier.size(22.dp)) {
                        AccountAvatar(
                            name = snap.account.name,
                            avatarUrl = snap.stats.avatarUrl,
                            size = 22.dp,
                            containerColor = cs.primary.copy(alpha = 0.22f),
                            contentColor = cs.primary
                        )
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
                    contentDescription = stringResource(R.string.screen_add_account),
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
    firstSnap: AccountSnapshot?,
    secondSnap: AccountSnapshot?,
    hasMultipleAccounts: Boolean,
    onOpenBooster: () -> Unit,
    onOpenTrades: () -> Unit
) {
    val cs = MaterialTheme.colorScheme
    val boosterProgress = (boostersCount.toFloat() / boostersMax.coerceAtLeast(1).toFloat()).coerceIn(0f, 1f)
    val boosterChip = when {
        bonusPacks > 0 -> stringResource(R.string.screen_bonus_pack_count, bonusPacks)
        boostersCount > 0 -> stringResource(R.string.screen_ready)
        else -> stringResource(R.string.screen_recharging)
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
                    ExpressiveMorphingIconBadge(
                        morphed = boostersCount > 0 || bonusPacks > 0,
                        from = ExpressivePolygon.Squircle,
                        to = ExpressivePolygon.Cookie8,
                        rotateWhenActive = false,
                        containerColor = cs.primaryContainer.copy(alpha = 0.88f),
                        contentColor = cs.primary,
                        size = 42.dp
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
                        text = stringResource(R.string.screen_boosters_ready),
                        color = cs.onSurfaceVariant,
                        fontSize = 13.sp,
                        fontWeight = FontWeight.Medium
                    )
                    Row(
                        verticalAlignment = Alignment.Bottom,
                        horizontalArrangement = Arrangement.spacedBy(4.dp)
                    ) {
                        ExpressiveRollingCounter(value = boostersCount) { count ->
                            Text(
                                text = "$count",
                                color = cs.onSurface,
                                fontSize = 30.sp,
                                fontWeight = FontWeight.ExtraBold
                            )
                        }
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
                        animateWave = false,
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
                    Text(stringResource(R.string.screen_open), fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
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
                            text = stringResource(R.string.screen_mythic_pity),
                            color = cs.onSurfaceVariant,
                            fontSize = 12.5.sp,
                            fontWeight = FontWeight.Medium,
                            maxLines = 1
                        )
                        Row(
                            verticalAlignment = Alignment.Bottom,
                            horizontalArrangement = Arrangement.spacedBy(3.dp)
                        ) {
                            ExpressiveRollingCounter(value = pityClamped) { count ->
                                Text(
                                    text = "$count",
                                    color = cs.onSurface,
                                    fontSize = 21.sp,
                                    fontWeight = FontWeight.Bold
                                )
                            }
                            Text(
                                text = "/ 250",
                                color = cs.onSurfaceVariant.copy(alpha = 0.7f),
                                fontSize = 11.5.sp,
                                modifier = Modifier.padding(bottom = 2.dp)
                            )
                        }
                        Text(
                            text = pluralStringResource(R.plurals.screen_mythic_pity_remaining, pityRemaining, pityRemaining),
                            color = cs.secondary,
                            fontSize = 11.5.sp,
                            fontWeight = FontWeight.Medium,
                            maxLines = 1
                        )
                    }

                    Spacer(Modifier.width(6.dp))

                    Box(
                        modifier = Modifier.size(60.dp),
                        contentAlignment = Alignment.Center
                    ) {
                        ExpressiveCircularWavyProgressIndicator(
                            progress = pitySweepFraction,
                            color = if (pityClamped >= 200) cs.primary else cs.secondary,
                            trackColor = cs.outlineVariant,
                            strokeWidth = 4.2.dp,
                            amplitude = 2.dp,
                            lobes = 10,
                            animateWave = false,
                            modifier = Modifier.fillMaxSize()
                        )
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
                            AccountAvatar(
                                name = firstSnap?.account?.name ?: stringResource(R.string.screen_primary_account_initial),
                                avatarUrl = firstSnap?.stats?.avatarUrl,
                                size = 24.dp,
                                containerColor = cs.primaryContainer,
                                contentColor = cs.primary
                            )
                            Icon(
                                imageVector = Icons.Rounded.SwapHoriz,
                                contentDescription = null,
                                tint = cs.onSurfaceVariant,
                                modifier = Modifier.size(15.dp)
                            )
                            AccountAvatar(
                                name = if (hasMultipleAccounts) secondSnap?.account?.name ?: stringResource(R.string.screen_secondary_account_initial) else "·",
                                avatarUrl = if (hasMultipleAccounts) secondSnap?.stats?.avatarUrl else null,
                                size = 24.dp,
                                containerColor = if (hasMultipleAccounts) cs.tertiaryContainer else cs.surfaceContainerHighest,
                                contentColor = if (hasMultipleAccounts) cs.tertiary else cs.onSurfaceVariant
                            )
                        }
                        Icon(
                            imageVector = Icons.AutoMirrored.Rounded.KeyboardArrowRight,
                            contentDescription = stringResource(R.string.screen_open_trades),
                            tint = cs.onSurfaceVariant,
                            modifier = Modifier.size(18.dp)
                        )
                    }

                    Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        Text(
                            text = stringResource(R.string.screen_trades),
                            color = cs.onSurface,
                            fontSize = 13.5.sp,
                            fontWeight = FontWeight.SemiBold
                        )
                        Text(
                            text = stringResource(R.string.screen_synergy_status_short, cardsTransferred, protectedDuplicates),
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
        AccountMode.SILENT -> stringResource(R.string.screen_mode_silent)
        AccountMode.HYBRID -> stringResource(R.string.screen_mode_hybrid)
        AccountMode.MANUAL -> stringResource(R.string.screen_mode_manual)
    }
    val title = when {
        snap.stats.isGuest && !isAllScope -> stringResource(R.string.screen_named_guest_session, snap.account.name)
        snap.needsLogin && !isAllScope -> stringResource(R.string.screen_named_sign_in_required, snap.account.name)
        isAllScope && isEnabled -> stringResource(R.string.screen_pilot_active_count, activePilots, totalAccounts)
        isEnabled -> stringResource(R.string.screen_pilot_active)
        else -> stringResource(R.string.screen_pilot_paused)
    }
    val subtitle = when {
        snap.stats.isGuest && !isAllScope -> stringResource(R.string.screen_connect_discord_live)
        snap.needsLogin && !isAllScope -> stringResource(R.string.screen_sign_in_kyara_live)
        isAllScope -> stringResource(R.string.screen_multi_account_sync)
        else -> stringResource(R.string.screen_touch_for_mode, modeLabel)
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
                    ExpressiveMorphingIconBadge(
                        morphed = isEnabled,
                        from = ExpressivePolygon.Squircle,
                        to = ExpressivePolygon.Cookie8,
                        rotateWhenActive = false,
                        containerColor = badgeBg,
                        contentColor = badgeTint,
                        size = 42.dp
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
                                contentDescription = stringResource(R.string.screen_delete_account),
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
                    Text(stringResource(R.string.screen_cockpit), fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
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
    onSeeAll: () -> Unit,
    onCardClick: (Int) -> Unit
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
                text = stringResource(R.string.screen_recent_rare_drops),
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
                    text = stringResource(R.string.screen_view_all),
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
                    ExpressiveLivingEmblem(
                        containerColor = cs.primaryContainer.copy(alpha = 0.85f),
                        contentColor = cs.primary,
                        size = 42.dp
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
                            text = stringResource(R.string.screen_collection_ready),
                            color = cs.onSurface,
                            fontSize = 13.5.sp,
                            fontWeight = FontWeight.SemiBold
                        )
                        Text(
                            text = stringResource(R.string.screen_upcoming_rare_drops),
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
                itemsIndexed(pulls, key = { idx, p -> "${idx}_${p.accountId}_${p.characterId}_${p.pulledAt}" }) { idx, pull ->
                    FoilTrophyCard(pull = pull, onClick = { onCardClick(idx) })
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
    KyaraFullBleedCard(
        pull = pull,
        compact = true,
        modifier = Modifier.width(126.dp),
        onClick = onClick
    )
}
