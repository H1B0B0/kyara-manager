package com.kyaramanager.mobile.ui.components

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
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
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
import androidx.compose.ui.graphics.StrokeCap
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
            title = { Text("Supprimer ${snap.account.name} ?") },
            text = {
                Text(
                    "Ce profil mobile et ses réglages locaux seront supprimés (ton compte Kyara.games lui-même reste intact).",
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
                    Text("Supprimer")
                }
            },
            dismissButton = {
                TextButton(onClick = { confirmDelete = false }) { Text("Annuler") }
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
                                snap.needsLogin -> "Connexion à kyara.games requise"
                                !st.pseudo.isNullOrBlank() -> "${st.pseudo} · ${st.ownedCount}/${if (st.totalCatalog > 0) st.totalCatalog else "?"} cartes"
                                else -> "Session connectée"
                            }
                            Text(sub, color = cs.onSurfaceVariant, fontSize = 11.5.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        }
                    }

                    if (!snap.needsLogin) {
                        Switch(
                            checked = st.masterEnabled,
                            onCheckedChange = {
                                haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                                onToggleMaster(it)
                            }
                        )
                    }
                }

                if (snap.loading) {
                    LinearProgressIndicator(
                        strokeCap = StrokeCap.Round,
                        modifier = Modifier.fillMaxWidth().height(3.dp)
                    )
                }

                if (snap.needsLogin) {
                    Button(
                        onClick = onOpenKyara,
                        shape = MaterialTheme.shapes.small,
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Icon(Icons.AutoMirrored.Rounded.Login, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.width(8.dp))
                        Text("Se connecter à Kyara.games", fontWeight = FontWeight.SemiBold)
                    }
                } else {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                        StatTile(label = "CHAKRA", value = "${st.chakra} ◆", accent = ObsidianColors.Gold, modifier = Modifier.weight(1f))
                        StatTile(
                            label = "BOOSTERS",
                            value = "${st.boostersCount}/${st.boostersMax}" + if (st.bonusPacks > 0) " +${st.bonusPacks}" else "",
                            accent = ObsidianColors.Emerald,
                            progress = st.boostersCount.toFloat() / st.boostersMax.coerceAtLeast(1).toFloat(),
                            modifier = Modifier.weight(1f)
                        )
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                        StatTile(label = "MARCHÉ", value = "${st.marketActive}/${st.marketMax}", accent = ObsidianColors.Rare, modifier = Modifier.weight(1f))
                        StatTile(
                            label = "PITIÉ MYTHIQUE",
                            value = "${st.pity}/250",
                            accent = ObsidianColors.Mythic,
                            progress = st.pity.toFloat() / 250f,
                            modifier = Modifier.weight(1f)
                        )
                    }

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        FilledTonalButton(
                            onClick = onOpenCockpit,
                            shape = MaterialTheme.shapes.small,
                            contentPadding = PaddingValues(horizontal = 10.dp, vertical = 6.dp),
                            modifier = Modifier.weight(1f)
                        ) {
                            Icon(Icons.Rounded.Tune, contentDescription = null, modifier = Modifier.size(15.dp))
                            Spacer(Modifier.width(5.dp))
                            Text("Cockpit", fontSize = 12.sp)
                        }

                        FilledTonalButton(
                            onClick = onOpenKyara,
                            shape = MaterialTheme.shapes.small,
                            contentPadding = PaddingValues(horizontal = 10.dp, vertical = 6.dp),
                            modifier = Modifier.weight(1f)
                        ) {
                            Icon(Icons.Rounded.OpenInBrowser, contentDescription = null, modifier = Modifier.size(15.dp))
                            Spacer(Modifier.width(5.dp))
                            Text("Kyara", fontSize = 12.sp)
                        }

                        val modeLabel = when (snap.account.mode) {
                            AccountMode.SILENT -> "Auto"
                            AccountMode.HYBRID -> "Hybride"
                            AccountMode.MANUAL -> "Manuel"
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
                            Icon(Icons.Rounded.Refresh, contentDescription = "Synchroniser", tint = cs.onSurfaceVariant, modifier = Modifier.size(18.dp))
                        }

                        if (canDelete) {
                            IconButton(onClick = { confirmDelete = true }, modifier = Modifier.size(34.dp)) {
                                Icon(Icons.Rounded.DeleteOutline, contentDescription = "Supprimer", tint = cs.error, modifier = Modifier.size(18.dp))
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun StatTile(
    label: String,
    value: String,
    accent: Color,
    progress: Float? = null,
    modifier: Modifier = Modifier
) {
    val cs = MaterialTheme.colorScheme
    Surface(
        color = cs.surfaceContainerHighest.copy(alpha = 0.65f),
        shape = MaterialTheme.shapes.small,
        modifier = modifier
    ) {
        Column(modifier = Modifier.padding(horizontal = 10.dp, vertical = 9.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(label, color = cs.onSurfaceVariant, fontSize = 10.sp, fontWeight = FontWeight.SemiBold, letterSpacing = 0.4.sp)
            Text(value, color = accent, fontSize = 15.sp, fontWeight = FontWeight.Bold, fontFamily = FontFamily.Monospace)
            if (progress != null) {
                LinearProgressIndicator(
                    progress = { progress.coerceIn(0f, 1f) },
                    color = accent,
                    trackColor = cs.outlineVariant.copy(alpha = 0.35f),
                    strokeCap = StrokeCap.Round,
                    modifier = Modifier.fillMaxWidth().height(3.dp)
                )
            }
        }
    }
}
