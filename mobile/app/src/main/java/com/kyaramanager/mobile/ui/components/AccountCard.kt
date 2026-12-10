package com.kyaramanager.mobile.ui.components

import com.kyaramanager.mobile.R
import androidx.compose.ui.res.stringResource
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.Login
import androidx.compose.material.icons.rounded.DeleteOutline
import androidx.compose.material.icons.rounded.OpenInBrowser
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material.icons.rounded.Tune
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.AssistChip
import androidx.compose.material3.AssistChipDefaults
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ElevatedCard
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.kyaramanager.mobile.core.AccountMode
import com.kyaramanager.mobile.core.AccountSnapshot
import com.kyaramanager.mobile.ui.theme.ObsidianColors

@Composable
fun AccountDashboardCard(
    snap: AccountSnapshot,
    selected: Boolean,
    canDelete: Boolean,
    onSelect: () -> Unit,
    onToggleMaster: (Boolean) -> Unit,
    onCycleMode: () -> Unit,
    onSync: () -> Unit,
    onOpenKyara: () -> Unit,
    onOpenCockpit: () -> Unit,
    onDelete: () -> Unit
) {
    val cs = MaterialTheme.colorScheme
    val haptics = LocalHapticFeedback.current
    val st = snap.stats
    var confirmDelete by remember { mutableStateOf(false) }

    val borderStroke = if (selected) BorderStroke(1.5.dp, cs.primary.copy(alpha = 0.75f))
    else BorderStroke(1.dp, cs.outlineVariant.copy(alpha = 0.65f))

    val statusColor = when {
        snap.needsLogin -> ObsidianColors.Warning
        st.masterEnabled -> ObsidianColors.Emerald
        else -> cs.outline
    }

    if (confirmDelete) {
        AlertDialog(
            onDismissRequest = { confirmDelete = false },
            containerColor = cs.surfaceContainerHigh,
            title = { Text(stringResource(R.string.screen_delete_named_profile, snap.account.name)) },
            text = {
                Text(
                    stringResource(R.string.screen_delete_local_profile),
                    color = cs.onSurfaceVariant
                )
            },
            confirmButton = {
                Button(
                    onClick = {
                        confirmDelete = false
                        onDelete()
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = cs.error, contentColor = cs.onError)
                ) {
                    Text(stringResource(R.string.screen_delete))
                }
            },
            dismissButton = {
                TextButton(onClick = { confirmDelete = false }) { Text(stringResource(R.string.screen_cancel)) }
            }
        )
    }

    ElevatedCard(
        colors = CardDefaults.elevatedCardColors(
            containerColor = if (selected) cs.surfaceContainer else cs.surfaceContainerLow
        ),
        shape = MaterialTheme.shapes.large,
        elevation = CardDefaults.elevatedCardElevation(defaultElevation = if (selected) 3.dp else 1.dp),
        modifier = Modifier
            .fillMaxWidth()
            .clip(MaterialTheme.shapes.large)
            .clickable(onClick = onSelect)
    ) {
        Surface(
            color = Color.Transparent,
            border = borderStroke,
            shape = MaterialTheme.shapes.large,
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween,
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                        modifier = Modifier.weight(1f)
                    ) {
                        Box(
                            modifier = Modifier
                                .size(38.dp)
                                .background(cs.primaryContainer, RoundedCornerShape(11.dp)),
                            contentAlignment = Alignment.Center
                        ) {
                            val initial = (st.pseudo ?: snap.account.name).take(1).uppercase()
                            Text(initial, color = cs.onPrimaryContainer, fontWeight = FontWeight.Bold, fontSize = 16.sp)
                        }
                        Column(modifier = Modifier.weight(1f)) {
                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                Box(modifier = Modifier.size(7.dp).clip(CircleShape).background(statusColor))
                                Text(
                                    text = snap.account.name,
                                    color = cs.onSurface,
                                    fontWeight = FontWeight.Bold,
                                    fontSize = 15.sp,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                            }
                            val sub = when {
                                snap.needsLogin -> stringResource(R.string.screen_kyara_login_required)
                                !st.pseudo.isNullOrBlank() -> stringResource(R.string.screen_profile_cards, st.pseudo.orEmpty(), st.ownedCount, if (st.totalCatalog > 0) st.totalCatalog.toString() else "?")
                                else -> stringResource(R.string.screen_connected_session)
                            }
                            Text(sub, color = cs.onSurfaceVariant, fontSize = 11.5.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        }
                    }

                    if (!snap.needsLogin) {
                        ExpressiveSwitch(
                            checked = st.masterEnabled,
                            onCheckedChange = onToggleMaster
                        )
                    }
                }

                if (snap.loading) {
                    ExpressiveWavyLoadingBar(modifier = Modifier.fillMaxWidth())
                }

                if (snap.needsLogin) {
                    ExpressiveButton(
                        onClick = onOpenKyara,
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Icon(Icons.AutoMirrored.Rounded.Login, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.width(8.dp))
                        Text(stringResource(R.string.screen_sign_in_to_kyara), fontWeight = FontWeight.SemiBold)
                    }
                } else {
                    Surface(
                        color = cs.surfaceContainerHigh.copy(alpha = 0.72f),
                        border = BorderStroke(1.dp, cs.outlineVariant.copy(alpha = 0.45f)),
                        shape = RoundedCornerShape(18.dp),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(
                            modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
                            verticalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            Row(horizontalArrangement = Arrangement.spacedBy(12.dp), modifier = Modifier.fillMaxWidth()) {
                                MetricCell(label = stringResource(R.string.screen_chakra_metric), value = "${st.chakra} ◆", accent = ObsidianColors.Gold, modifier = Modifier.weight(1f))
                                MetricCell(
                                    label = stringResource(R.string.screen_boosters_metric),
                                    value = "${st.boostersCount}/${st.boostersMax}" + if (st.bonusPacks > 0) " +${st.bonusPacks}" else "",
                                    accent = ObsidianColors.Emerald,
                                    progress = st.boostersCount.toFloat() / st.boostersMax.coerceAtLeast(1).toFloat(),
                                    modifier = Modifier.weight(1f)
                                )
                            }
                            HorizontalDivider(color = cs.outlineVariant.copy(alpha = 0.35f), thickness = 1.dp)
                            Row(horizontalArrangement = Arrangement.spacedBy(12.dp), modifier = Modifier.fillMaxWidth()) {
                                MetricCell(label = stringResource(R.string.screen_market_metric), value = "${st.marketActive}/${st.marketMax}", accent = ObsidianColors.Rare, modifier = Modifier.weight(1f))
                                MetricCell(
                                    label = stringResource(R.string.screen_mythic_pity_metric),
                                    value = "${st.pity}/250",
                                    accent = ObsidianColors.Mythic,
                                    progress = st.pity.toFloat() / 250f,
                                    modifier = Modifier.weight(1f)
                                )
                            }
                        }
                    }

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        ExpressiveConnectedButtonRow(
                            items = listOf(
                                ExpressiveConnectedItem(stringResource(R.string.screen_cockpit), Icons.Rounded.Tune, onClick = onOpenCockpit),
                                ExpressiveConnectedItem("Kyara", Icons.Rounded.OpenInBrowser, onClick = onOpenKyara)
                            ),
                            modifier = Modifier.weight(1f)
                        )

                        val modeLabel = when (snap.account.mode) {
                            AccountMode.SILENT -> stringResource(R.string.screen_mode_auto)
                            AccountMode.HYBRID -> stringResource(R.string.screen_mode_hybrid)
                            AccountMode.MANUAL -> stringResource(R.string.screen_mode_manual)
                        }
                        AssistChip(
                            onClick = {
                                haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                                onCycleMode()
                            },
                            label = { Text(modeLabel, fontSize = 11.5.sp) },
                            colors = AssistChipDefaults.assistChipColors(containerColor = cs.surfaceContainerHigh)
                        )

                        IconButton(
                            onClick = {
                                haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                                onSync()
                            },
                            modifier = Modifier.size(34.dp)
                        ) {
                            Icon(Icons.Rounded.Refresh, contentDescription = stringResource(R.string.screen_sync), tint = cs.onSurfaceVariant, modifier = Modifier.size(18.dp))
                        }

                        if (canDelete) {
                            IconButton(onClick = { confirmDelete = true }, modifier = Modifier.size(34.dp)) {
                                Icon(Icons.Rounded.DeleteOutline, contentDescription = stringResource(R.string.screen_delete), tint = cs.error, modifier = Modifier.size(18.dp))
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun MetricCell(
    label: String,
    value: String,
    accent: Color,
    progress: Float? = null,
    modifier: Modifier = Modifier
) {
    val cs = MaterialTheme.colorScheme
    Column(modifier = modifier, verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(5.dp)
        ) {
            Box(modifier = Modifier.size(6.dp).clip(CircleShape).background(accent))
            Text(label, color = cs.onSurfaceVariant, fontSize = 10.sp, fontWeight = FontWeight.SemiBold, letterSpacing = 0.4.sp)
        }
        Text(value, color = accent, fontSize = 15.sp, fontWeight = FontWeight.Bold, fontFamily = FontFamily.Monospace)
        if (progress != null) {
            ExpressiveWavyProgressIndicator(
                progress = progress.coerceIn(0f, 1f),
                color = accent,
                trackColor = cs.outlineVariant.copy(alpha = 0.35f),
                modifier = Modifier.fillMaxWidth()
            )
        }
    }
}
