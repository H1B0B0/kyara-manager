package com.kyaramanager.mobile.ui.screens

import com.kyaramanager.mobile.R
import androidx.compose.ui.res.stringResource
import android.webkit.WebView
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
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
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.rounded.Web
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.ui.draw.clip
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import com.kyaramanager.mobile.ui.components.AccountAvatar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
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
import com.kyaramanager.mobile.ui.components.BoosterControls
import com.kyaramanager.mobile.ui.components.CockpitBoostersCard
import com.kyaramanager.mobile.ui.components.CockpitBuyAndWishlistCard
import com.kyaramanager.mobile.ui.components.CockpitExpressActionsCard
import com.kyaramanager.mobile.ui.components.CockpitMissionsAndGamesCard
import com.kyaramanager.mobile.ui.components.CockpitPilotCadenceCard
import com.kyaramanager.mobile.ui.components.CockpitRecycleCard
import com.kyaramanager.mobile.ui.components.CockpitSellCard
import com.kyaramanager.mobile.ui.components.ExpressiveTonalButton
import com.kyaramanager.mobile.webview.AccountWebViewPool
import kotlinx.coroutines.delay
import org.json.JSONObject

@Composable
internal fun CockpitScreen(
    state: MobileUiState,
    pool: AccountWebViewPool,
    boosterControls: BoosterControls,
    onSyncAccount: (String) -> Unit,
    readSettings: (String) -> JSONObject,
    onSelectAccount: (String) -> Unit,
    onPatchSettings: (String, JSONObject) -> Unit,
    onRunCommand: (accountId: String, commandType: String, label: String, onDone: (Boolean, String) -> Unit) -> Unit
) {
    val cs = MaterialTheme.colorScheme
    val haptics = LocalHapticFeedback.current
    val selectedId = state.selectedAccountId
    val activeSnap = state.snapshots.firstOrNull { it.account.id == selectedId } ?: state.snapshots.firstOrNull()
    var showLegacyWebCockpit by remember { mutableStateOf(false) }
    var busyAction by remember(selectedId) { mutableStateOf<String?>(null) }
    var actionFeedback by remember(selectedId) { mutableStateOf<Pair<Boolean, String>?>(null) }

    BackHandler(enabled = showLegacyWebCockpit) {
        showLegacyWebCockpit = false
    }

    val currentSettings = remember(selectedId, state.settingsRevision) {
        readSettings(selectedId)
    }
    val mode = activeSnap?.account?.mode
    var boosterSelection by remember(selectedId, state.settingsRevision, mode) {
        mutableStateOf(boosterControls.read(selectedId))
    }
    // A cached recommendation can expire while this screen is idle.
    LaunchedEffect(selectedId, state.settingsRevision, mode) {
        while (true) {
            delay(15_000L)
            boosterSelection = boosterControls.read(selectedId)
        }
    }

    Column(
        modifier = Modifier.fillMaxSize()
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(start = 16.dp, end = 16.dp, top = 12.dp, bottom = 6.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Column {
                    Text(
                        text = stringResource(R.string.screen_cockpit),
                        color = cs.onBackground,
                        fontSize = 24.sp,
                        fontWeight = FontWeight.ExtraBold,
                        letterSpacing = (-0.5).sp
                    )
                    Text(
                        text = activeSnap?.let { stringResource(R.string.screen_native_settings_for, it.account.name) } ?: stringResource(R.string.screen_native_pilot_settings),
                        color = cs.onSurfaceVariant,
                        fontSize = 12.sp
                    )
                }
                val isOnline = activeSnap?.stats?.masterEnabled == true && activeSnap.needsLogin == false
                Surface(
                    color = if (isOnline) cs.tertiaryContainer.copy(alpha = 0.72f) else cs.surfaceContainerHigh.copy(alpha = 0.78f),
                    shape = RoundedCornerShape(999.dp)
                ) {
                    Text(
                        text = if (isOnline) stringResource(R.string.screen_active) else stringResource(R.string.screen_standby),
                        color = if (isOnline) cs.tertiary else cs.onSurfaceVariant,
                        fontSize = 12.sp,
                        fontWeight = FontWeight.SemiBold,
                        modifier = Modifier.padding(horizontal = 11.dp, vertical = 5.dp)
                    )
                }
            }

            if (state.snapshots.size > 1) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    state.snapshots.forEach { snap ->
                        val isSel = snap.account.id == selectedId
                        Surface(
                            color = if (isSel) cs.primaryContainer.copy(alpha = 0.88f) else cs.surfaceContainer.copy(alpha = 0.78f),
                            border = BorderStroke(1.dp, if (isSel) cs.primary.copy(alpha = 0.65f) else cs.outlineVariant),
                            shape = RoundedCornerShape(999.dp),
                            modifier = Modifier
                                .clip(RoundedCornerShape(999.dp))
                                .clickable {
                                    if (!isSel) {
                                        haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                                        onSelectAccount(snap.account.id)
                                    }
                                }
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                AccountAvatar(
                                    name = snap.account.name,
                                    avatarUrl = snap.stats.avatarUrl,
                                    size = 20.dp,
                                    containerColor = cs.primary.copy(alpha = 0.22f),
                                    contentColor = cs.primary
                                )
                                Text(
                                    text = snap.account.name,
                                    color = if (isSel) cs.primary else cs.onSurfaceVariant,
                                    fontSize = 12.5.sp,
                                    fontWeight = FontWeight.SemiBold,
                                    maxLines = 1
                                )
                            }
                        }
                    }
                }
            }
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
                    Text(stringResource(R.string.screen_back_to_native_cockpit), fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                }
                Text(stringResource(R.string.screen_web_tools), color = cs.onSurfaceVariant, fontSize = 11.5.sp)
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
                contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 8.dp, bottom = 124.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                item {
                    CockpitExpressActionsCard(
                        boosterSelection = boosterSelection,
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
                    key(selectedId) {
                        CockpitBoostersCard(
                            settings = currentSettings,
                            selection = boosterSelection,
                            onSelect = { boosterSelection = boosterControls.select(selectedId, it) },
                            onSync = { onSyncAccount(selectedId) },
                            onPatch = { onPatchSettings(selectedId, it) }
                        )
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
                    CockpitSellCard(currentSettings, activeSnap?.stats?.marketListingLimit ?: 10) { patch ->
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
                        Text(stringResource(R.string.screen_advanced_web_tools), fontSize = 12.5.sp, fontWeight = FontWeight.SemiBold)
                    }
                }
            }
        }
    }
}
