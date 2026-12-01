package com.kyaramanager.mobile.ui.screens

import android.webkit.WebView
import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import com.kyaramanager.mobile.MobileUiState
import com.kyaramanager.mobile.ui.theme.ObsidianColors
import com.kyaramanager.mobile.webview.AccountWebViewPool

@Composable
fun CockpitScreen(
    state: MobileUiState,
    pool: AccountWebViewPool,
    onSelectAccount: (String) -> Unit
) {
    val selectedId = state.selectedAccountId

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(ObsidianColors.Background)
    ) {
        if (state.snapshots.size > 1) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(ObsidianColors.Surface)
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
                            selectedContainerColor = ObsidianColors.VermilionSoft,
                            selectedLabelColor = ObsidianColors.TextPrimary,
                            containerColor = ObsidianColors.SurfaceElevated,
                            labelColor = ObsidianColors.TextSecondary
                        )
                    )
                }
            }
            HorizontalDivider(color = ObsidianColors.Border, thickness = 1.dp)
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
                    pool.createCockpitWebView(ctx, selectedId).also {
                        activeWebView.value = it
                    }
                },
                onRelease = { wv ->
                    pool.releaseCockpitWebView(selectedId, wv)
                    activeWebView.value = null
                },
                modifier = Modifier.fillMaxSize()
            )
        }
    }
}
