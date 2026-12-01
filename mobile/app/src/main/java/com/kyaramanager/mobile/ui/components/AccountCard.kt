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
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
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
    val st = snap.stats
    val borderColor = if (selected) ObsidianColors.Vermilion.copy(alpha = 0.6f) else ObsidianColors.Border
    val statusColor = when {
        snap.needsLogin -> ObsidianColors.Warning
        st.masterEnabled -> ObsidianColors.Emerald
        else -> ObsidianColors.TextMuted
    }

    Surface(
        color = ObsidianColors.Surface,
        border = BorderStroke(1.dp, borderColor),
        shape = RoundedCornerShape(14.dp),
        modifier = Modifier
            .fillMaxWidth()
            .clickable(onClick = onSelect)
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
                            .size(34.dp)
                            .background(ObsidianColors.SurfaceElevated, RoundedCornerShape(9.dp)),
                        contentAlignment = Alignment.Center
                    ) {
                        val initial = (st.pseudo ?: snap.account.name).take(1).uppercase()
                        Text(initial, color = ObsidianColors.Vermilion, fontWeight = FontWeight.Bold, fontSize = 15.sp)
                    }
                    Column(modifier = Modifier.weight(1f)) {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            Box(modifier = Modifier.size(7.dp).clip(CircleShape).background(statusColor))
                            Text(
                                text = snap.account.name,
                                color = ObsidianColors.TextPrimary,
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
                        Text(sub, color = ObsidianColors.TextSecondary, fontSize = 11.5.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    }
                }

                if (!snap.needsLogin) {
                    Switch(
                        checked = st.masterEnabled,
                        onCheckedChange = onToggleMaster,
                        colors = SwitchDefaults.colors(
                            checkedThumbColor = ObsidianColors.TextPrimary,
                            checkedTrackColor = ObsidianColors.Vermilion,
                            uncheckedThumbColor = ObsidianColors.TextMuted,
                            uncheckedTrackColor = ObsidianColors.SurfaceElevated
                        )
                    )
                }
            }

            if (snap.loading) {
                LinearProgressIndicator(
                    color = ObsidianColors.Vermilion,
                    trackColor = ObsidianColors.SurfaceElevated,
                    modifier = Modifier.fillMaxWidth().height(2.dp)
                )
            }

            if (snap.needsLogin) {
                Button(
                    onClick = onOpenKyara,
                    colors = ButtonDefaults.buttonColors(containerColor = ObsidianColors.Vermilion),
                    shape = RoundedCornerShape(10.dp),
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
                        modifier = Modifier.weight(1f)
                    )
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                    StatTile(label = "MARCHÉ", value = "${st.marketActive}/${st.marketMax}", accent = ObsidianColors.Rare, modifier = Modifier.weight(1f))
                    StatTile(label = "PITIÉ MYTHIQUE", value = "${st.pity}/250", accent = ObsidianColors.Mythic, modifier = Modifier.weight(1f))
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    OutlinedButton(
                        onClick = onOpenCockpit,
                        border = BorderStroke(1.dp, ObsidianColors.BorderStrong),
                        shape = RoundedCornerShape(9.dp),
                        contentPadding = PaddingValues(horizontal = 10.dp, vertical = 6.dp),
                        modifier = Modifier.weight(1f)
                    ) {
                        Icon(Icons.Rounded.Tune, contentDescription = null, tint = ObsidianColors.TextPrimary, modifier = Modifier.size(15.dp))
                        Spacer(Modifier.width(5.dp))
                        Text("Cockpit", color = ObsidianColors.TextPrimary, fontSize = 12.sp)
                    }

                    OutlinedButton(
                        onClick = onOpenKyara,
                        border = BorderStroke(1.dp, ObsidianColors.BorderStrong),
                        shape = RoundedCornerShape(9.dp),
                        contentPadding = PaddingValues(horizontal = 10.dp, vertical = 6.dp),
                        modifier = Modifier.weight(1f)
                    ) {
                        Icon(Icons.Rounded.OpenInBrowser, contentDescription = null, tint = ObsidianColors.TextPrimary, modifier = Modifier.size(15.dp))
                        Spacer(Modifier.width(5.dp))
                        Text("Kyara", color = ObsidianColors.TextPrimary, fontSize = 12.sp)
                    }

                    OutlinedButton(
                        onClick = onCycleMode,
                        border = BorderStroke(1.dp, ObsidianColors.Border),
                        shape = RoundedCornerShape(9.dp),
                        contentPadding = PaddingValues(horizontal = 10.dp, vertical = 6.dp)
                    ) {
                        val modeLabel = when (snap.account.mode) {
                            AccountMode.SILENT -> "Auto"
                            AccountMode.HYBRID -> "Hybride"
                            AccountMode.MANUAL -> "Manuel"
                        }
                        Text(modeLabel, color = ObsidianColors.TextSecondary, fontSize = 11.5.sp)
                    }

                    IconButton(onClick = onSync, modifier = Modifier.size(34.dp)) {
                        Icon(Icons.Rounded.Refresh, contentDescription = "Sync", tint = ObsidianColors.TextSecondary, modifier = Modifier.size(18.dp))
                    }

                    if (canDelete) {
                        IconButton(onClick = onDelete, modifier = Modifier.size(34.dp)) {
                            Icon(Icons.Rounded.DeleteOutline, contentDescription = "Supprimer", tint = ObsidianColors.Mythic, modifier = Modifier.size(18.dp))
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun StatTile(label: String, value: String, accent: Color, modifier: Modifier = Modifier) {
    Surface(
        color = ObsidianColors.Background,
        border = BorderStroke(1.dp, ObsidianColors.Border),
        shape = RoundedCornerShape(10.dp),
        modifier = modifier
    ) {
        Column(modifier = Modifier.padding(horizontal = 10.dp, vertical = 8.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(label, color = ObsidianColors.TextMuted, fontSize = 10.sp, fontWeight = FontWeight.SemiBold, letterSpacing = 0.4.sp)
            Text(value, color = accent, fontSize = 15.sp, fontWeight = FontWeight.Bold, fontFamily = FontFamily.Monospace)
        }
    }
}
