package com.kyaramanager.mobile.ui.screens

import android.webkit.WebView
import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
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
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.rounded.Web
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import com.kyaramanager.mobile.MobileUiState
import com.kyaramanager.mobile.ui.components.CockpitBoostersCard
import com.kyaramanager.mobile.ui.components.CockpitBuyAndWishlistCard
import com.kyaramanager.mobile.ui.components.CockpitExpressActionsCard
import com.kyaramanager.mobile.ui.components.CockpitMissionsAndGamesCard
import com.kyaramanager.mobile.ui.components.CockpitPilotCadenceCard
import com.kyaramanager.mobile.ui.components.CockpitRecycleCard
import com.kyaramanager.mobile.ui.components.CockpitSellCard
import com.kyaramanager.mobile.ui.components.ExpressiveTonalButton
import com.kyaramanager.mobile.webview.AccountWebViewPool
import org.json.JSONObject

@Composable
fun CockpitScreen(
    state: MobileUiState,
    pool: AccountWebViewPool,
    readSettings: (String) -> JSONObject,
    onSelectAccount: (String) -> Unit,
    onPatchSettings: (String, JSONObject) -> Unit,
    onRunCommand: (accountId: String, commandType: String, label: String, onDone: (Boolean, String) -> Unit) -> Unit
) {
    val cs = MaterialTheme.colorScheme
    val selectedId = state.selectedAccountId
    var showLegacyWebCockpit by remember { mutableStateOf(false) }
    var busyAction by remember { mutableStateOf<String?>(null) }
    var actionFeedback by remember { mutableStateOf<Pair<Boolean, String>?>(null) }

    val currentSettings = remember(selectedId, state.settingsRevision) {
        readSettings(selectedId)
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(cs.background)
    ) {
        if (state.snapshots.size > 1) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(cs.surfaceContainer)
                    .horizontalScroll(rememberScrollState())
                    .padding(horizontal = 12.dp, vertical = 6.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                state.snapshots.forEach { snap ->
                    val isSel = snap.account.id == selectedId
                    FilterChip(
                        selected = isSel,
                        onClick = { onSelectAccount(snap.account.id) },
                        label = {
                            Text(
                                text = snap.account.name,
                                fontSize = 12.sp,
                                fontWeight = if (isSel) FontWeight.SemiBold else FontWeight.Normal
                            )
                        },
                        colors = FilterChipDefaults.filterChipColors(
                            selectedContainerColor = cs.secondaryContainer,
                            selectedLabelColor = cs.onSecondaryContainer
                        )
                    )
                }
            }
            HorizontalDivider(color = cs.outlineVariant, thickness = 1.dp)
        }

        if (showLegacyWebCockpit) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(cs.surfaceContainerLow)
                    .padding(horizontal = 12.dp, vertical = 8.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                ExpressiveTonalButton(onClick = { showLegacyWebCockpit = false }) {
                    Icon(Icons.AutoMirrored.Rounded.ArrowBack, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(6.dp))
                    Text("Retour au Cockpit natif", fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                }
                Text("Outils Web", color = cs.onSurfaceVariant, fontSize = 11.5.sp)
            }
            key(selectedId) {
                val activeWebView = remember(selectedId) { mutableStateOf<WebView?>(null) }
                DisposableEffect(selectedId) {
                    onDispose {
                        activeWebView.value?.let { pool.releaseCockpitWebView(selectedId, it) }
                        activeWebView.value = null
                    }
                }
                AndroidView(
                    factory = { ctx ->
                        pool.createCockpitWebView(ctx, selectedId).also { activeWebView.value = it }
                    },
                    onRelease = { wv ->
                        pool.releaseCockpitWebView(selectedId, wv)
                        activeWebView.value = null
                    },
                    modifier = Modifier.fillMaxSize()
                )
            }
        } else {
            LazyColumn(
                modifier = Modifier.fillMaxSize(),
                contentPadding = PaddingValues(14.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                item {
                    CockpitExpressActionsCard(
                        busyAction = busyAction,
                        feedback = actionFeedback,
                        onRunCommand = { cmd, label ->
                            busyAction = label
                            actionFeedback = null
                            onRunCommand(selectedId, cmd, label) { ok, msg ->
                                busyAction = null
                                actionFeedback = Pair(ok, msg)
                            }
                        }
                    )
                }
                item {
                    CockpitPilotCadenceCard(currentSettings) { patch ->
                        onPatchSettings(selectedId, patch)
                    }
                }
                item {
                    CockpitBoostersCard(currentSettings) { patch ->
                        onPatchSettings(selectedId, patch)
                    }
                }
                item {
                    CockpitMissionsAndGamesCard(currentSettings) { patch ->
                        onPatchSettings(selectedId, patch)
                    }
                }
                item {
                    CockpitRecycleCard(currentSettings) { patch ->
                        onPatchSettings(selectedId, patch)
                    }
                }
                item {
                    CockpitSellCard(currentSettings) { patch ->
                        onPatchSettings(selectedId, patch)
                    }
                }
                item {
                    CockpitBuyAndWishlistCard(currentSettings) { patch ->
                        onPatchSettings(selectedId, patch)
                    }
                }
                item {
                    ExpressiveTonalButton(
                        onClick = { showLegacyWebCockpit = true },
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Icon(Icons.Rounded.Web, contentDescription = null, modifier = Modifier.size(17.dp))
                        Spacer(Modifier.width(8.dp))
                        Text("Outils web avancés (Extension)", fontSize = 12.5.sp, fontWeight = FontWeight.SemiBold)
                    }
                }
            }
        }
    }
}
