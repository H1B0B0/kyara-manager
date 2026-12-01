package com.kyaramanager.mobile.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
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
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.height
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.BatteryChargingFull
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material.icons.rounded.SystemUpdate
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.kyaramanager.mobile.BuildConfig
import com.kyaramanager.mobile.MobileUiState
import com.kyaramanager.mobile.core.AccountMode
import com.kyaramanager.mobile.ui.components.AccountDashboardCard
import com.kyaramanager.mobile.ui.theme.ObsidianColors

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
    onInstallUpdate: () -> Unit
) {
    val activePilots = state.snapshots.count { it.stats.masterEnabled && !it.needsLogin }
    val totalChakra = state.snapshots.sumOf { it.stats.chakra }

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .background(ObsidianColors.Background),
        contentPadding = PaddingValues(horizontal = 14.dp, vertical = 14.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            DashboardHeader(
                version = BuildConfig.VERSION_NAME,
                totalChakra = totalChakra,
                activePilots = activePilots,
                totalAccounts = state.snapshots.size,
                serviceRunning = state.serviceRunning,
                onSyncAll = onSyncAll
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
            Surface(
                color = ObsidianColors.Surface,
                border = BorderStroke(1.dp, ObsidianColors.Border),
                shape = RoundedCornerShape(12.dp),
                modifier = Modifier
                    .fillMaxWidth()
                    .clickable(onClick = onRequestAddAccount)
            ) {
                Row(
                    modifier = Modifier.padding(horizontal = 14.dp, vertical = 14.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    Box(
                        modifier = Modifier
                            .size(34.dp)
                            .background(ObsidianColors.VermilionSoft, RoundedCornerShape(9.dp)),
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.Add,
                            contentDescription = null,
                            tint = ObsidianColors.Vermilion,
                            modifier = Modifier.size(20.dp)
                        )
                    }
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = "Ajouter un compte (multicompte)",
                            color = ObsidianColors.TextPrimary,
                            fontSize = 14.sp,
                            fontWeight = FontWeight.SemiBold
                        )
                        Text(
                            text = "Optionnel — session WebView isolée. Un compte suffit pour farmer léger.",
                            color = ObsidianColors.TextMuted,
                            fontSize = 11.5.sp
                        )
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
    onSyncAll: () -> Unit
) {
    Surface(
        color = ObsidianColors.Surface,
        border = BorderStroke(1.dp, ObsidianColors.Border),
        shape = RoundedCornerShape(14.dp),
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
                modifier = Modifier.fillMaxWidth()
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Box(
                        modifier = Modifier
                            .size(36.dp)
                            .background(ObsidianColors.Vermilion, RoundedCornerShape(9.dp)),
                        contentAlignment = Alignment.Center
                    ) {
                        Text("キ", color = ObsidianColors.TextPrimary, fontWeight = FontWeight.Black, fontSize = 19.sp)
                    }
                    Column {
                        Text(
                            text = "KYARA MANAGER MOBILE",
                            color = ObsidianColors.TextPrimary,
                            fontWeight = FontWeight.Bold,
                            fontSize = 14.sp,
                            letterSpacing = 0.6.sp
                        )
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            Box(
                                modifier = Modifier
                                    .size(7.dp)
                                    .clip(CircleShape)
                                    .background(if (serviceRunning && activePilots > 0) ObsidianColors.Emerald else ObsidianColors.TextMuted)
                            )
                            Text(
                                text = "v$version · $activePilots/$totalAccounts pilote(s) actif(s)",
                                color = ObsidianColors.TextSecondary,
                                fontSize = 11.5.sp
                            )
                        }
                    }
                }

                IconButton(
                    onClick = onSyncAll,
                    modifier = Modifier
                        .size(36.dp)
                        .background(ObsidianColors.SurfaceElevated, RoundedCornerShape(9.dp))
                ) {
                    Icon(
                        imageVector = Icons.Rounded.Refresh,
                        contentDescription = "Synchroniser",
                        tint = ObsidianColors.TextPrimary,
                        modifier = Modifier.size(18.dp)
                    )
                }
            }

            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(ObsidianColors.Background, RoundedCornerShape(10.dp))
                    .padding(horizontal = 12.dp, vertical = 10.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Text("CHAKRA TOTAL", color = ObsidianColors.TextMuted, fontSize = 11.sp, fontWeight = FontWeight.SemiBold)
                Text(
                    text = "$totalChakra ◆",
                    color = ObsidianColors.Gold,
                    fontSize = 17.sp,
                    fontWeight = FontWeight.Bold,
                    fontFamily = FontFamily.Monospace
                )
            }
        }
    }
}

@Composable
private fun UpdateAvailableCard(
    latestVersion: String,
    downloadProgress: Int?,
    onInstallClick: () -> Unit
) {
    Surface(
        color = ObsidianColors.VermilionSoft,
        border = BorderStroke(1.dp, ObsidianColors.Vermilion.copy(alpha = 0.55f)),
        shape = RoundedCornerShape(12.dp),
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                Icon(
                    imageVector = Icons.Rounded.SystemUpdate,
                    contentDescription = null,
                    tint = ObsidianColors.Vermilion,
                    modifier = Modifier.size(20.dp)
                )
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = "Mise à jour v$latestVersion disponible",
                        color = ObsidianColors.TextPrimary,
                        fontSize = 13.5.sp,
                        fontWeight = FontWeight.Bold
                    )
                    Text(
                        text = if (downloadProgress != null) "Téléchargement en cours : $downloadProgress %" else "Installation directe en 1 clic dans l'app.",
                        color = ObsidianColors.TextSecondary,
                        fontSize = 11.5.sp
                    )
                }
            }
            if (downloadProgress != null) {
                LinearProgressIndicator(
                    progress = { (downloadProgress / 100f).coerceIn(0f, 1f) },
                    color = ObsidianColors.Vermilion,
                    trackColor = ObsidianColors.SurfaceElevated,
                    modifier = Modifier.fillMaxWidth().height(4.dp)
                )
            } else {
                Button(
                    onClick = onInstallClick,
                    colors = ButtonDefaults.buttonColors(containerColor = ObsidianColors.Vermilion),
                    shape = RoundedCornerShape(9.dp),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text("Télécharger & Installer v$latestVersion", fontWeight = FontWeight.SemiBold, fontSize = 12.5.sp)
                }
            }
            Spacer(Modifier.height(1.dp))
        }
    }
}

@Composable
private fun BatteryOptimizationBanner(onClick: () -> Unit) {
    Surface(
        color = ObsidianColors.WarningSoft,
        border = BorderStroke(1.dp, ObsidianColors.Warning.copy(alpha = 0.45f)),
        shape = RoundedCornerShape(12.dp),
        modifier = Modifier
            .fillMaxWidth()
            .clickable(onClick = onClick)
    ) {
        Row(
            modifier = Modifier.padding(12.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Icon(
                imageVector = Icons.Rounded.BatteryChargingFull,
                contentDescription = null,
                tint = ObsidianColors.Warning,
                modifier = Modifier.size(20.dp)
            )
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = "Autoriser le farming écran éteint",
                    color = ObsidianColors.TextPrimary,
                    fontSize = 13.sp,
                    fontWeight = FontWeight.SemiBold
                )
                Text(
                    text = "Touchez ici pour désactiver la mise en veille Android pour Kyara Manager.",
                    color = ObsidianColors.TextSecondary,
                    fontSize = 11.5.sp
                )
            }
        }
    }
}

