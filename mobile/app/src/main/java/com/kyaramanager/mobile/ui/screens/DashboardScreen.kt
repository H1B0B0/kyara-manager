package com.kyaramanager.mobile.ui.screens

import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.animateIntAsState
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ElevatedCard
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilledTonalIconButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButtonDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedCard
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.kyaramanager.mobile.BuildConfig
import com.kyaramanager.mobile.MobileUiState
import com.kyaramanager.mobile.core.AccountMode
import com.kyaramanager.mobile.ui.components.AccountDashboardCard
import com.kyaramanager.mobile.ui.components.ExpressiveButton
import com.kyaramanager.mobile.ui.components.ExpressiveMorphingLoader
import com.kyaramanager.mobile.ui.components.ExpressiveMotion
import com.kyaramanager.mobile.ui.components.ExpressiveWavyProgressIndicator
import com.kyaramanager.mobile.ui.components.LiquidGlassSurface
import com.kyaramanager.mobile.ui.theme.ObsidianColors
import kotlinx.coroutines.delay
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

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
    onOpenTrades: () -> Unit = {}
) {
    val haptics = LocalHapticFeedback.current
    val cs = MaterialTheme.colorScheme
    val activePilots = state.snapshots.count { it.stats.masterEnabled && !it.needsLogin }
    val totalChakra = state.snapshots.sumOf { it.stats.chakra }
    val lastCycleAt = state.snapshots.maxOfOrNull { it.stats.lastCycleAt } ?: 0L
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
            onSyncAll()
        },
        modifier = Modifier.fillMaxSize()
    ) {
        LazyColumn(
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(start = 14.dp, end = 14.dp, top = 14.dp, bottom = 104.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            item {
                DashboardHeader(
                    version = BuildConfig.VERSION_NAME,
                    totalChakra = totalChakra,
                    activePilots = activePilots,
                    totalAccounts = state.snapshots.size,
                    serviceRunning = state.serviceRunning,
                    lastCycleAt = lastCycleAt,
                    isSyncing = isRefreshing,
                    onSyncAll = {
                        haptics.performHapticFeedback(HapticFeedbackType.LongPress)
                        isRefreshing = true
                        onSyncAll()
                    }
                )
            }

            if (state.snapshots.size >= 2) {
                item {
                    SynergyBannerCard(status = state.autoTradeStatus, onClick = onOpenTrades)
                }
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

            items(state.snapshots, key = { it.account.id }) { snap ->
                AccountDashboardCard(
                    snap = snap,
                    selected = snap.account.id == state.selectedAccountId,
                    canDelete = state.snapshots.size > 1,
                    onSelect = { onSelectAccount(snap.account.id) },
                    onToggleMaster = { enabled -> onToggleMaster(snap.account.id, enabled) },
                    onCycleMode = {
                        val next = when (snap.account.mode) {
                            AccountMode.SILENT -> AccountMode.HYBRID
                            AccountMode.HYBRID -> AccountMode.MANUAL
                            AccountMode.MANUAL -> AccountMode.SILENT
                        }
                        onCycleMode(snap.account.id, next)
                    },
                    onSync = { onSyncAccount(snap.account.id) },
                    onOpenKyara = { onOpenKyara(snap.account.id) },
                    onOpenCockpit = { onOpenCockpit(snap.account.id) },
                    onDelete = { onDeleteAccount(snap.account.id) }
                )
            }

            item {
                OutlinedCard(
                    colors = CardDefaults.outlinedCardColors(containerColor = cs.surfaceContainerLow),
                    border = BorderStroke(1.dp, cs.outlineVariant),
                    shape = MaterialTheme.shapes.medium,
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(MaterialTheme.shapes.medium)
                        .clickable {
                            haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                            onRequestAddAccount()
                        }
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 14.dp, vertical = 14.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        Box(
                            modifier = Modifier
                                .size(38.dp)
                                .background(cs.primaryContainer, RoundedCornerShape(11.dp)),
                            contentAlignment = Alignment.Center
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.Add,
                                contentDescription = null,
                                tint = cs.onPrimaryContainer,
                                modifier = Modifier.size(20.dp)
                            )
                        }
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = "Ajouter un compte (multicompte)",
                                color = cs.onSurface,
                                fontSize = 14.sp,
                                fontWeight = FontWeight.SemiBold
                            )
                            Text(
                                text = "Optionnel — session WebView isolée. Un compte suffit pour farmer léger.",
                                color = cs.onSurfaceVariant,
                                fontSize = 11.5.sp
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun DashboardHeader(
    version: String,
    totalChakra: Int,
    activePilots: Int,
    totalAccounts: Int,
    serviceRunning: Boolean,
    lastCycleAt: Long,
    isSyncing: Boolean,
    onSyncAll: () -> Unit
) {
    val cs = MaterialTheme.colorScheme
    val animatedChakra by animateIntAsState(
        targetValue = totalChakra,
        animationSpec = tween(durationMillis = 450),
        label = "chakraCounter"
    )

    LiquidGlassSurface(
        shape = RoundedCornerShape(24.dp),
        tintAlpha = 0.78f,
        borderAccent = cs.primary,
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
                modifier = Modifier.fillMaxWidth()
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(11.dp)
                ) {
                    Box(
                        modifier = Modifier
                            .size(40.dp)
                            .background(cs.primary, RoundedCornerShape(12.dp)),
                        contentAlignment = Alignment.Center
                    ) {
                        Text("キ", color = cs.onPrimary, fontWeight = FontWeight.Black, fontSize = 20.sp)
                    }
                    Column {
                        Text(
                            text = "KYARA MANAGER",
                            color = cs.onSurface,
                            fontWeight = FontWeight.Bold,
                            fontSize = 14.5.sp,
                            letterSpacing = 0.6.sp
                        )
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            val activeDot = if (serviceRunning && activePilots > 0) ObsidianColors.Emerald else cs.outline
                            Box(modifier = Modifier.size(7.dp).clip(CircleShape).background(activeDot))
                            Text(
                                text = "v$version · $activePilots/$totalAccounts pilote(s) actif(s)",
                                color = cs.onSurfaceVariant,
                                fontSize = 11.5.sp
                            )
                        }
                    }
                }

                val refreshInteraction = remember { MutableInteractionSource() }
                val refreshPressed by refreshInteraction.collectIsPressedAsState()
                val refreshScale by animateFloatAsState(
                    targetValue = if (refreshPressed) 0.88f else 1f,
                    animationSpec = ExpressiveMotion.spatialFloat,
                    label = "refreshBounce"
                )
                FilledTonalIconButton(
                    onClick = onSyncAll,
                    interactionSource = refreshInteraction,
                    colors = IconButtonDefaults.filledTonalIconButtonColors(
                        containerColor = cs.secondaryContainer,
                        contentColor = cs.onSecondaryContainer
                    ),
                    modifier = Modifier.graphicsLayer { scaleX = refreshScale; scaleY = refreshScale }
                ) {
                    if (isSyncing) {
                        ExpressiveMorphingLoader(size = 18.dp, color = cs.onSecondaryContainer)
                    } else {
                        Icon(
                            imageVector = Icons.Rounded.Refresh,
                            contentDescription = "Synchroniser tous les comptes",
                            modifier = Modifier.size(19.dp)
                        )
                    }
                }
            }

            Surface(
                color = cs.surfaceContainerHighest,
                shape = RoundedCornerShape(14.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                Row(
                    modifier = Modifier.padding(horizontal = 14.dp, vertical = 11.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Text(
                        text = "CHAKRA TOTAL",
                        color = cs.onSurfaceVariant,
                        fontSize = 11.sp,
                        fontWeight = FontWeight.SemiBold,
                        letterSpacing = 0.5.sp
                    )
                    Text(
                        text = "$animatedChakra ◆",
                        color = ObsidianColors.Gold,
                        fontSize = 18.sp,
                        fontWeight = FontWeight.Bold,
                        fontFamily = FontFamily.Monospace
                    )
                }
            }

            if (serviceRunning && activePilots > 0) {
                val cycleLabel = remember(lastCycleAt) {
                    if (lastCycleAt > 0L) SimpleDateFormat("HH:mm", Locale.FRANCE).format(Date(lastCycleAt)) else null
                }
                Surface(
                    color = ObsidianColors.EmeraldSoft,
                    border = BorderStroke(1.dp, ObsidianColors.Emerald.copy(alpha = 0.35f)),
                    shape = RoundedCornerShape(999.dp),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            Box(modifier = Modifier.size(6.dp).clip(CircleShape).background(ObsidianColors.Emerald))
                            Text(
                                text = "Moteur natif actif",
                                color = ObsidianColors.Emerald,
                                fontSize = 11.sp,
                                fontWeight = FontWeight.SemiBold
                            )
                        }
                        if (cycleLabel != null) {
                            Text(
                                text = "Dernier cycle $cycleLabel",
                                color = cs.onSurfaceVariant,
                                fontSize = 11.sp,
                                fontFamily = FontFamily.Monospace
                            )
                        }
                    }
                }
            }
        }
    }
}
