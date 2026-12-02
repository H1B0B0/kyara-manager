package com.kyaramanager.mobile.ui

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.widget.FrameLayout
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.Crossfade
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.AutoAwesome
import androidx.compose.material.icons.rounded.Home
import androidx.compose.material.icons.rounded.Language
import androidx.compose.material.icons.rounded.Settings
import androidx.compose.material.icons.rounded.Tune
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Snackbar
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntRect
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import com.journeyapps.barcodescanner.ScanContract
import com.journeyapps.barcodescanner.ScanOptions
import com.kyaramanager.mobile.KyaraApp
import com.kyaramanager.mobile.KyaraRuntime
import com.kyaramanager.mobile.MobileTab
import com.kyaramanager.mobile.service.KyaraNotificationHelper
import com.kyaramanager.mobile.ui.components.MultiAccountWarningDialog
import com.kyaramanager.mobile.ui.screens.ActivityScreen
import com.kyaramanager.mobile.ui.screens.CockpitScreen
import com.kyaramanager.mobile.ui.screens.DashboardScreen
import com.kyaramanager.mobile.ui.screens.KyaraLiveScreen
import com.kyaramanager.mobile.ui.screens.SettingsScreen
import com.kyaramanager.mobile.ui.theme.KyaraObsidianTheme
import com.kyaramanager.mobile.webview.AccountWebViewPool

class MainActivity : ComponentActivity() {
    private val runtime: KyaraRuntime
        get() = (application as KyaraApp).runtime

    private val requestNotifPermission = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) {
        runtime.refreshState()
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.dark(android.graphics.Color.TRANSPARENT),
            navigationBarStyle = SystemBarStyle.dark(android.graphics.Color.TRANSPARENT)
        )
        super.onCreate(savedInstanceState)
        requestNotificationPermissionIfNeeded()

        setContent {
            val uiState by runtime.uiState.collectAsState()
            KyaraObsidianTheme(dynamicColor = uiState.prefs.dynamicColor) {
                KyaraMobileRoot(
                    runtime = runtime,
                    onAttachHostFrame = { frame ->
                        runtime.webViewPool.attachHostContainer(this@MainActivity, frame)
                    },
                    onRequestBatteryExemption = {
                        runCatching {
                            startActivity(KyaraNotificationHelper.buildIgnoreBatteryIntent(this@MainActivity))
                        }
                    },
                    onOpenAppSettings = {
                        runCatching {
                            startActivity(KyaraNotificationHelper.buildAppDetailsIntent(this@MainActivity))
                        }
                    },
                    onOpenExternalUrl = { url ->
                        runCatching {
                            startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
                        }
                    }
                )
            }
        }
    }

    override fun onStart() {
        super.onStart()
        runtime.onAppForegroundChanged(true)
    }

    override fun onResume() {
        super.onResume()
        runtime.refreshState()
    }

    override fun onStop() {
        runtime.onAppForegroundChanged(false)
        super.onStop()
    }

    override fun onDestroy() {
        runtime.webViewPool.detachHostContainer()
        super.onDestroy()
    }

    private fun requestNotificationPermissionIfNeeded() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            val granted = ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) ==
                PackageManager.PERMISSION_GRANTED
            if (!granted) {
                requestNotifPermission.launch(Manifest.permission.POST_NOTIFICATIONS)
            }
        }
    }
}

@Composable
private fun KyaraMobileRoot(
    runtime: KyaraRuntime,
    onAttachHostFrame: (FrameLayout) -> Unit,
    onRequestBatteryExemption: () -> Unit,
    onOpenAppSettings: () -> Unit,
    onOpenExternalUrl: (String) -> Unit
) {
    val state by runtime.uiState.collectAsState()
    var showMultiAccountDialog by remember { mutableStateOf(false) }
    var liveViewportBounds by remember { mutableStateOf<IntRect?>(null) }
    val snackbarHostState = remember { SnackbarHostState() }
    val density = LocalDensity.current
    val cs = MaterialTheme.colorScheme

    val qrLauncher = rememberLauncherForActivityResult(ScanContract()) { scanResult ->
        val contents = scanResult?.contents
        if (!contents.isNullOrBlank()) {
            runtime.importTransferCode(contents)
        }
    }

    LaunchedEffect(state.statusBanner) {
        val msg = state.statusBanner
        if (!msg.isNullOrBlank()) {
            snackbarHostState.showSnackbar(msg)
            runtime.clearStatusBanner()
        }
    }

    BackHandler(enabled = state.activeTab != MobileTab.DASHBOARD) {
        if (state.activeTab == MobileTab.KYARA_LIVE) {
            if (!runtime.webViewPool.goBack(state.selectedAccountId)) {
                runtime.setActiveTab(MobileTab.DASHBOARD)
            }
        } else {
            runtime.setActiveTab(MobileTab.DASHBOARD)
        }
    }

    val showLiveWebView = state.activeTab == MobileTab.KYARA_LIVE && !showMultiAccountDialog && liveViewportBounds != null
    val hostModifier = if (showLiveWebView) {
        val b = liveViewportBounds!!
        with(density) {
            Modifier
                .offset { IntOffset(b.left, b.top) }
                .size((b.right - b.left).coerceAtLeast(1).toDp(), (b.bottom - b.top).coerceAtLeast(1).toDp())
        }
    } else {
        Modifier
            .fillMaxSize()
            .offset((-10000).dp, (-10000).dp)
    }

    Box(modifier = Modifier.fillMaxSize()) {
        Scaffold(
            modifier = Modifier.fillMaxSize(),
            containerColor = if (state.activeTab == MobileTab.KYARA_LIVE) Color.Transparent else cs.background,
            snackbarHost = {
                SnackbarHost(snackbarHostState) { data ->
                    Snackbar(
                        snackbarData = data,
                        shape = RoundedCornerShape(14.dp),
                        containerColor = cs.inverseSurface,
                        contentColor = cs.inverseOnSurface
                    )
                }
            },
            bottomBar = {
                ObsidianBottomBar(
                    activeTab = state.activeTab,
                    onSelectTab = { runtime.setActiveTab(it) }
                )
            }
        ) { innerPadding ->
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(innerPadding)
            ) {
                if (state.activeTab == MobileTab.KYARA_LIVE) {
                    KyaraLiveScreen(
                        state = state,
                        onSelectAccount = { runtime.selectAccount(it) },
                        onBack = { runtime.webViewPool.goBack(state.selectedAccountId) },
                        onReload = { runtime.webViewPool.reload(state.selectedAccountId) },
                        onHome = { runtime.webViewPool.loadUrl(state.selectedAccountId, AccountWebViewPool.KYARA_HOME_URL) },
                        onViewportBoundsChanged = { liveViewportBounds = it }
                    )
                } else {
                    Crossfade(
                        targetState = state.activeTab,
                        animationSpec = tween(durationMillis = 160),
                        label = "mobileTabCrossfade"
                    ) { tab ->
                        when (tab) {
                            MobileTab.DASHBOARD -> DashboardScreen(
                                state = state,
                                onSelectAccount = { runtime.selectAccount(it) },
                                onToggleMaster = { id, on -> runtime.setAccountMasterEnabled(id, on) },
                                onCycleMode = { id, mode -> runtime.updateAccountMode(id, mode) },
                                onSyncAccount = { runtime.syncAccount(it) },
                                onOpenKyara = { id ->
                                    runtime.selectAccount(id)
                                    runtime.setActiveTab(MobileTab.KYARA_LIVE)
                                },
                                onOpenCockpit = { id ->
                                    runtime.selectAccount(id)
                                    runtime.setActiveTab(MobileTab.COCKPIT)
                                },
                                onDeleteAccount = { runtime.deleteAccount(it) },
                                onRequestAddAccount = { showMultiAccountDialog = true },
                                onRequestBatteryExemption = onRequestBatteryExemption,
                                onSyncAll = { runtime.syncAllAccounts() },
                                onInstallUpdate = { runtime.downloadAndInstallUpdate() }
                            )

                            MobileTab.COCKPIT -> CockpitScreen(
                                state = state,
                                pool = runtime.webViewPool,
                                readSettings = { runtime.readAccountSettings(it) },
                                onSelectAccount = { runtime.selectAccount(it) },
                                onPatchSettings = { id, patch -> runtime.patchAccountSettings(id, patch) },
                                onRunCommand = { id, cmd, label, onDone -> runtime.runCockpitAction(id, cmd, label, onDone) }
                            )

                            MobileTab.ACTIVITY -> ActivityScreen(state = state)

                            MobileTab.SETTINGS -> SettingsScreen(
                                state = state,
                                onUpdatePrefs = { runtime.updatePrefs(it) },
                                onRequestBatteryExemption = onRequestBatteryExemption,
                                onOpenAppSettings = onOpenAppSettings,
                                onSaveDiscord = { runtime.saveDiscordConfig(it) },
                                onTestDiscord = { cfg, cb -> runtime.sendDiscordTest(cfg, cb) },
                                onScanTransferQr = {
                                    val opts = ScanOptions().apply {
                                        setDesiredBarcodeFormats(ScanOptions.QR_CODE)
                                        setPrompt("Scanne le QR code dans Kyara Desktop → Réglages")
                                        setBeepEnabled(false)
                                        setOrientationLocked(true)
                                    }
                                    qrLauncher.launch(opts)
                                },
                                onImportTransferCode = { code -> runtime.importTransferCode(code) },
                                onImportJson = { raw -> runtime.importExtensionJson(state.selectedAccountId, raw) },
                                onExportJson = { runtime.exportExtensionJson(state.selectedAccountId) },
                                onCheckUpdates = { runtime.checkForUpdates(silent = false) },
                                onInstallUpdate = { runtime.downloadAndInstallUpdate() },
                                onOpenUrl = onOpenExternalUrl
                            )

                            MobileTab.KYARA_LIVE -> Unit
                        }
                    }
                }
            }
        }

        // Render active WebView ABOVE Scaffold in Z-order during Kyara Live so touch, scroll & keyboard work directly.
        AndroidView(
            factory = { ctx ->
                FrameLayout(ctx).apply {
                    onAttachHostFrame(this)
                }
            },
            modifier = hostModifier
        )

        if (showMultiAccountDialog) {
            MultiAccountWarningDialog(
                defaultAccountName = "Compte ${state.snapshots.size + 1}",
                multiProfileSupported = state.multiProfileSupported,
                onDismiss = { showMultiAccountDialog = false },
                onConfirm = { name ->
                    showMultiAccountDialog = false
                    runtime.addAccount(name)
                }
            )
        }
    }
}

@Composable
private fun ObsidianBottomBar(activeTab: MobileTab, onSelectTab: (MobileTab) -> Unit) {
    val cs = MaterialTheme.colorScheme
    val haptics = LocalHapticFeedback.current
    Column {
        HorizontalDivider(color = cs.outlineVariant.copy(alpha = 0.6f), thickness = 1.dp)
        NavigationBar(
            containerColor = cs.surfaceContainer,
            tonalElevation = 0.dp
        ) {
            val items = listOf(
                Triple(MobileTab.DASHBOARD, "Accueil", Icons.Rounded.Home),
                Triple(MobileTab.COCKPIT, "Cockpit", Icons.Rounded.Tune),
                Triple(MobileTab.ACTIVITY, "Activité", Icons.Rounded.AutoAwesome),
                Triple(MobileTab.KYARA_LIVE, "Kyara", Icons.Rounded.Language),
                Triple(MobileTab.SETTINGS, "Réglages", Icons.Rounded.Settings)
            )
            items.forEach { (tab, label, icon) ->
                val isSelected = activeTab == tab
                val iconScale by animateFloatAsState(
                    targetValue = if (isSelected) 1.12f else 1f,
                    animationSpec = spring(dampingRatio = Spring.DampingRatioMediumBouncy, stiffness = Spring.StiffnessMedium),
                    label = "navIconScale"
                )
                NavigationBarItem(
                    selected = isSelected,
                    onClick = {
                        if (!isSelected) {
                            haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                            onSelectTab(tab)
                        }
                    },
                    icon = {
                        Icon(
                            icon,
                            contentDescription = label,
                            modifier = Modifier.graphicsLayer { scaleX = iconScale; scaleY = iconScale }
                        )
                    },
                    label = { Text(label, fontSize = 11.sp, maxLines = 1) },
                    colors = NavigationBarItemDefaults.colors(
                        selectedIconColor = cs.onSecondaryContainer,
                        selectedTextColor = cs.onSurface,
                        indicatorColor = cs.secondaryContainer,
                        unselectedIconColor = cs.onSurfaceVariant,
                        unselectedTextColor = cs.onSurfaceVariant
                    )
                )
            }
        }
    }
}
