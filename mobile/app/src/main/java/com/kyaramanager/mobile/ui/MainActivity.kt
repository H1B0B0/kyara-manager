package com.kyaramanager.mobile.ui

import android.Manifest
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.view.MotionEvent
import android.view.ViewGroup
import android.widget.FrameLayout
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.SizeTransform
import androidx.compose.animation.animateContentSize
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.animation.expandHorizontally
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.shrinkHorizontally
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideOutHorizontally
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Home
import androidx.compose.material.icons.outlined.Language
import androidx.compose.material.icons.outlined.Settings
import androidx.compose.material.icons.outlined.SwapHoriz
import androidx.compose.material.icons.outlined.Tune
import androidx.compose.material.icons.rounded.Home
import androidx.compose.material.icons.rounded.Language
import androidx.compose.material.icons.rounded.Settings
import androidx.compose.material.icons.rounded.SwapHoriz
import androidx.compose.material.icons.rounded.Tune
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Snackbar
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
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
import com.kyaramanager.mobile.R
import com.kyaramanager.mobile.core.AppLanguage
import com.kyaramanager.mobile.core.MobileUpdateCoordinator
import com.kyaramanager.mobile.service.KyaraNotificationHelper
import com.kyaramanager.mobile.ui.components.AnimatedAuroraBackdrop
import com.kyaramanager.mobile.ui.components.BoosterControls
import com.kyaramanager.mobile.ui.components.messageId
import com.kyaramanager.mobile.ui.components.ExpressiveMotion
import com.kyaramanager.mobile.ui.components.LocalAnimationsActive
import com.kyaramanager.mobile.ui.components.MultiAccountWarningDialog
import com.kyaramanager.mobile.ui.components.ThemeOnboardingDialog
import com.kyaramanager.mobile.ui.components.UpdateModalDialog
import com.kyaramanager.mobile.ui.components.rememberAnimationsActiveRoot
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
    private var hostFrameRef: FrameLayout? = null

    private val requestNotifPermission = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) {
        runtime.refreshState()
    }

    override fun attachBaseContext(newBase: Context) {
        super.attachBaseContext(AppLanguage.localizedContext(newBase))
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        setTheme(R.style.Theme_KyaraManagerMobile)
        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.dark(android.graphics.Color.TRANSPARENT),
            navigationBarStyle = SystemBarStyle.dark(android.graphics.Color.TRANSPARENT)
        )
        super.onCreate(savedInstanceState)
        if (savedInstanceState == null) requestNotificationPermissionIfNeeded()
        handleIntentExtra(intent)

        setContent {
            val uiState by runtime.uiState.collectAsState()
            val lightTheme = uiState.prefs.lightTheme
            LaunchedEffect(lightTheme) {
                enableEdgeToEdge(
                    statusBarStyle = if (lightTheme) {
                        SystemBarStyle.light(android.graphics.Color.TRANSPARENT, android.graphics.Color.TRANSPARENT)
                    } else {
                        SystemBarStyle.dark(android.graphics.Color.TRANSPARENT)
                    },
                    navigationBarStyle = if (lightTheme) {
                        SystemBarStyle.light(android.graphics.Color.TRANSPARENT, android.graphics.Color.TRANSPARENT)
                    } else {
                        SystemBarStyle.dark(android.graphics.Color.TRANSPARENT)
                    }
                )
            }
            KyaraObsidianTheme(
                dynamicColor = uiState.prefs.dynamicColor,
                lightTheme = lightTheme
            ) {
                KyaraMobileRoot(
                    runtime = runtime,
                    onSelectLanguage = { AppLanguage.apply(this@MainActivity, it) },
                    onAttachHostFrame = { frame ->
                        hostFrameRef = frame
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

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        handleIntentExtra(intent)
    }

    private fun handleIntentExtra(intent: Intent?) {
        if (intent?.getBooleanExtra(KyaraNotificationHelper.EXTRA_OPEN_UPDATE_DIALOG, false) == true) {
            runtime.reopenUpdatePopup()
        }
        val accountId = intent?.getStringExtra(KyaraNotificationHelper.EXTRA_RECONNECT_PROFILE)
        if (accountId != null && runtime.store.getAccount(accountId) != null) {
            runtime.selectAccount(accountId)
            runtime.setActiveTab(MobileTab.KYARA_LIVE)
        }
    }

    override fun onStart() {
        super.onStart()
        KyaraNotificationHelper.ensureChannels(this)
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
        runtime.webViewPool.detachHostContainer(expectedContainer = hostFrameRef, destroyIdleViews = isFinishing)
        hostFrameRef = null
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
    onSelectLanguage: (AppLanguage) -> Unit,
    onAttachHostFrame: (FrameLayout) -> Unit,
    onRequestBatteryExemption: () -> Unit,
    onOpenAppSettings: () -> Unit,
    onOpenExternalUrl: (String) -> Unit
) {
    val state by runtime.uiState.collectAsState()
    val context = LocalContext.current
    val configuration = LocalConfiguration.current
    val language = remember(context, configuration) { AppLanguage.current(context) }
    var showMultiAccountDialog by remember { mutableStateOf(false) }
    var liveViewportBounds by remember { mutableStateOf<IntRect?>(null) }
    val snackbarHostState = remember { SnackbarHostState() }
    val density = LocalDensity.current
    val cs = MaterialTheme.colorScheme
    val boosterControls = remember(runtime) { BoosterControls(runtime.store) }

    fun runCockpitAction(id: String, cmd: String, label: String, onDone: (Boolean, String) -> Unit) {
        if (cmd == "km:cmd:open-recommended") {
            boosterControls.openRecommended(
                accountId = id,
                onWait = { onDone(false, context.getString(it.messageId)) },
                onOpen = { selection -> runtime.runCockpitAction(id, cmd, label, onDone, selection) }
            )
        } else {
            runtime.runCockpitAction(id, cmd, label, onDone)
        }
    }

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

    val animationsActive = rememberAnimationsActiveRoot()
    CompositionLocalProvider(LocalAnimationsActive provides animationsActive) {
    Box(modifier = Modifier.fillMaxSize()) {
        AnimatedAuroraBackdrop(
            enabled = state.prefs.dynamicBackground && state.activeTab != MobileTab.KYARA_LIVE,
            modifier = Modifier.fillMaxSize()
        ) {
            Scaffold(
                modifier = Modifier.fillMaxSize(),
                containerColor = Color.Transparent,
                snackbarHost = {
                    SnackbarHost(
                        hostState = snackbarHostState,
                        modifier = Modifier
                            .navigationBarsPadding()
                            .padding(bottom = 84.dp)
                    ) { data ->
                        Snackbar(
                            snackbarData = data,
                            shape = RoundedCornerShape(14.dp),
                            containerColor = cs.inverseSurface,
                            contentColor = cs.inverseOnSurface
                        )
                    }
                }
            ) { innerPadding ->
                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(top = innerPadding.calculateTopPadding())
                ) {
                    if (state.activeTab == MobileTab.KYARA_LIVE) {
                        KyaraLiveScreen(
                            state = state,
                            onSelectAccount = { runtime.selectAccount(it) },
                            onBack = { runtime.webViewPool.goBack(state.selectedAccountId) },
                            onReload = { runtime.webViewPool.reload(state.selectedAccountId) },
                            onHome = { runtime.webViewPool.loadUrl(state.selectedAccountId, AccountWebViewPool.KYARA_HOME_URL) },
                            onToggleAudio = if (runtime.webViewPool.supportsAudioMute) runtime::toggleKyaraAudio else null,
                            onViewportBoundsChanged = { liveViewportBounds = it }
                        )
                    } else {
                        AnimatedContent(
                            targetState = state.activeTab,
                            transitionSpec = {
                                val order: (MobileTab) -> Int = { t ->
                                    when (t) {
                                        MobileTab.DASHBOARD -> 0
                                        MobileTab.ACTIVITY -> 1
                                        MobileTab.COCKPIT -> 2
                                        MobileTab.SETTINGS -> 3
                                        MobileTab.KYARA_LIVE -> 4
                                    }
                                }
                                val forward = order(targetState) >= order(initialState)
                                val slideSpec = spring<androidx.compose.ui.unit.IntOffset>(
                                    dampingRatio = 0.84f,
                                    stiffness = 420f
                                )
                                (slideInHorizontally(animationSpec = slideSpec) { w -> if (forward) w / 10 else -w / 10 } +
                                    fadeIn(tween(190)) +
                                    scaleIn(initialScale = 0.97f, animationSpec = tween(220)))
                                    .togetherWith(
                                        slideOutHorizontally(animationSpec = tween(170)) { w -> if (forward) -w / 14 else w / 14 } +
                                            fadeOut(tween(120))
                                    )
                                    .using(SizeTransform(clip = false))
                            },
                            label = "mobileTabExpressive"
                        ) { tab ->
                            when (tab) {
                                MobileTab.DASHBOARD -> DashboardScreen(
                                    state = state,
                                    onSelectAccount = { runtime.selectAccount(it) },
                                    onToggleMaster = runtime::setPilotsEnabled,
                                    onCycleMode = { id, mode -> runtime.updateAccountMode(id, mode) },
                                    onSyncAccount = { runtime.syncAccount(it) },
                                    onOpenKyara = { id ->
                                        runtime.selectAccount(id)
                                        runtime.setActiveTab(MobileTab.KYARA_LIVE)
                                    },
                                    onOpenSounds = { id ->
                                        runtime.selectAccount(id)
                                        runtime.webViewPool.loadUrl(id, AccountWebViewPool.KYARA_SOUNDS_URL)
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
                                    onInstallUpdate = { runtime.downloadAndInstallUpdate() },
                                    onOpenTrades = { runtime.setActiveTab(MobileTab.ACTIVITY, activitySection = 1) },
                                    onOpenBooster = { id ->
                                        runCockpitAction(id, "km:cmd:open-recommended", context.getString(R.string.shell_booster_open)) { _, msg ->
                                            runtime.showStatusBanner(msg)
                                        }
                                    },
                                    onOpenTrophies = { runtime.setActiveTab(MobileTab.ACTIVITY, activitySection = 0) }
                                )

                                MobileTab.COCKPIT -> CockpitScreen(
                                    state = state,
                                    pool = runtime.webViewPool,
                                    boosterControls = boosterControls,
                                    onSyncAccount = runtime::syncAccount,
                                    readSettings = { runtime.readAccountSettings(it) },
                                    onSelectAccount = { runtime.selectAccount(it) },
                                    onPatchSettings = { id, patch -> runtime.patchAccountSettings(id, patch) },
                                    onRunCommand = ::runCockpitAction
                                )

                                MobileTab.ACTIVITY -> ActivityScreen(
                                    state = state,
                                    onSelectSection = { runtime.setActivitySection(it) },
                                    onUpdateAutoTradeConfig = { runtime.updateAutoTradeConfig(it) },
                                    onRunAutoTrades = { runtime.runAutoTradesNow() }
                                )

                                MobileTab.SETTINGS -> SettingsScreen(
                                    state = state,
                                    language = language,
                                    onSelectLanguage = onSelectLanguage,
                                    onUpdatePrefs = { runtime.updatePrefs(it) },
                                    onRequestBatteryExemption = onRequestBatteryExemption,
                                    onOpenAppSettings = onOpenAppSettings,
                                    onSaveDiscord = { runtime.saveDiscordConfig(it) },
                                    onTestDiscord = { cfg, cb -> runtime.sendDiscordTest(cfg, cb) },
                                    onScanTransferQr = {
                                        val opts = ScanOptions().apply {
                                            setDesiredBarcodeFormats(ScanOptions.QR_CODE)
                                            setPrompt(context.getString(R.string.shell_qr_scan_prompt))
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

            if (state.activeTab != MobileTab.KYARA_LIVE) {
                Box(
                    modifier = Modifier
                        .align(Alignment.BottomCenter)
                        .fillMaxWidth()
                        .height(112.dp)
                        .background(
                            Brush.verticalGradient(
                                0f to Color.Transparent,
                                0.55f to cs.background.copy(alpha = 0.88f),
                                1f to cs.background
                            )
                        )
                )
            }

            KyaraFloatingExpressiveDock(
                activeTab = state.activeTab,
                onSelectTab = { tab ->
                    if (tab == MobileTab.ACTIVITY) {
                        runtime.setActiveTab(MobileTab.ACTIVITY, activitySection = 1)
                    } else {
                        runtime.setActiveTab(tab)
                    }
                },
                modifier = Modifier
                    .align(Alignment.BottomCenter)
                    .navigationBarsPadding()
                    .padding(horizontal = 16.dp, vertical = 10.dp)
            )
        }

        // Render active WebView ABOVE Scaffold in Z-order during Kyara Live so touch, scroll & keyboard work directly.
        AndroidView(
            factory = { ctx ->
                PassThroughWebHostLayout(ctx).apply {
                    interactive = showLiveWebView
                    descendantFocusability = if (showLiveWebView) ViewGroup.FOCUS_AFTER_DESCENDANTS else ViewGroup.FOCUS_BLOCK_DESCENDANTS
                    onAttachHostFrame(this)
                }
            },
            update = { host ->
                host.interactive = showLiveWebView
                host.descendantFocusability = if (showLiveWebView) ViewGroup.FOCUS_AFTER_DESCENDANTS else ViewGroup.FOCUS_BLOCK_DESCENDANTS
            },
            modifier = hostModifier
        )

        if (showMultiAccountDialog) {
            MultiAccountWarningDialog(
                defaultAccountName = stringResource(R.string.shell_new_account_name, state.snapshots.size + 1),
                multiProfileSupported = state.multiProfileSupported,
                onDismiss = { showMultiAccountDialog = false },
                onConfirm = { name ->
                    showMultiAccountDialog = false
                    runtime.addAccount(name)
                }
            )
        }

        val upd = state.updateInfo
        if (MobileUpdateCoordinator.isSelfUpdateAllowed(context) &&
            upd?.hasUpdate == true &&
            (state.dismissedUpdateVersion != upd.latestVersion || state.downloadProgress != null)
        ) {
            UpdateModalDialog(
                info = upd,
                downloadProgress = state.downloadProgress,
                errorMessage = state.updateError,
                onInstallClick = { runtime.downloadAndInstallUpdate() },
                onCancelDownload = { runtime.cancelUpdateDownload() },
                onDismiss = { runtime.dismissUpdatePopup() }
            )
        }
        if (state.isHydrated && !state.prefs.themeOnboardingShown) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                ThemeOnboardingDialog(
                    lightTheme = state.prefs.lightTheme,
                    onConfirm = { useDynamic ->
                        runtime.updatePrefs {
                            it.copy(dynamicColor = useDynamic, themeOnboardingShown = true)
                        }
                    }
                )
            } else {
                LaunchedEffect(Unit) {
                    runtime.updatePrefs { it.copy(themeOnboardingShown = true) }
                }
            }
        }
    }
    }
}

private data class NavTabSpec(
    val tab: MobileTab,
    val labelRes: Int,
    val selectedIcon: androidx.compose.ui.graphics.vector.ImageVector,
    val unselectedIcon: androidx.compose.ui.graphics.vector.ImageVector
)

@Composable
private fun KyaraFloatingExpressiveDock(
    activeTab: MobileTab,
    onSelectTab: (MobileTab) -> Unit,
    modifier: Modifier = Modifier
) {
    val cs = MaterialTheme.colorScheme
    val isLight = cs.background.luminance() > 0.5f
    val haptics = LocalHapticFeedback.current
    val pillTabs = remember {
        listOf(
            NavTabSpec(MobileTab.DASHBOARD, R.string.shell_nav_home, Icons.Rounded.Home, Icons.Outlined.Home),
            NavTabSpec(MobileTab.ACTIVITY, R.string.shell_nav_activity, Icons.Rounded.SwapHoriz, Icons.Outlined.SwapHoriz),
            NavTabSpec(MobileTab.COCKPIT, R.string.shell_nav_cockpit, Icons.Rounded.Tune, Icons.Outlined.Tune),
            NavTabSpec(MobileTab.SETTINGS, R.string.shell_nav_settings, Icons.Rounded.Settings, Icons.Outlined.Settings)
        )
    }

    val dockBg = if (isLight) Color(0xFCFFFFFF) else Color(0xF5171622)
    val rimBrush = if (isLight) {
        Brush.verticalGradient(listOf(Color.Black.copy(alpha = 0.08f), Color.Black.copy(alpha = 0.03f)))
    } else {
        Brush.verticalGradient(listOf(Color.White.copy(alpha = 0.16f), Color.White.copy(alpha = 0.03f)))
    }
    val activeAccent = cs.primary
    val isKyaraLiveSelected = activeTab == MobileTab.KYARA_LIVE
    val fabInteraction = remember { MutableInteractionSource() }
    val fabPressed by fabInteraction.collectIsPressedAsState()
    val liveScale by animateFloatAsState(
        targetValue = when {
            fabPressed -> 0.91f
            isKyaraLiveSelected -> 1.05f
            else -> 1f
        },
        animationSpec = ExpressiveMotion.spatialFloat,
        label = "kyaraLiveFabScale"
    )
    val fabCorner by animateDpAsState(
        targetValue = when {
            fabPressed -> 14.dp
            isKyaraLiveSelected -> 18.dp
            else -> 30.dp
        },
        animationSpec = ExpressiveMotion.spatialDp,
        label = "kyaraLiveFabCorner"
    )

    Row(
        modifier = modifier,
        horizontalArrangement = Arrangement.spacedBy(10.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        // Left Floating Expressive Pill (4 Core Tabs with Expanding Active Pill)
        Surface(
            shape = RoundedCornerShape(999.dp),
            color = dockBg,
            border = BorderStroke(0.75.dp, rimBrush),
            shadowElevation = 18.dp,
            modifier = Modifier.height(60.dp)
        ) {
            Row(
                modifier = Modifier
                    .padding(horizontal = 6.dp)
                    .animateContentSize(
                        animationSpec = spring(
                            dampingRatio = Spring.DampingRatioLowBouncy,
                            stiffness = Spring.StiffnessMediumLow
                        )
                    ),
                horizontalArrangement = Arrangement.spacedBy(4.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                pillTabs.forEach { item ->
                    val label = stringResource(item.labelRes)
                    val isSelected = activeTab == item.tab
                    val itemInteraction = remember { MutableInteractionSource() }
                    val itemPressed by itemInteraction.collectIsPressedAsState()
                    val iconScale by animateFloatAsState(
                        targetValue = when {
                            itemPressed -> 0.90f
                            isSelected -> 1.06f
                            else -> 0.96f
                        },
                        animationSpec = ExpressiveMotion.spatialFloat,
                        label = "dockItemScale"
                    )
                    val itemBg = if (isSelected) activeAccent else Color.Transparent
                    val itemTint = if (isSelected) cs.onPrimary else cs.onSurfaceVariant.copy(alpha = 0.72f)

                    Box(
                        contentAlignment = Alignment.Center,
                        modifier = Modifier
                            .height(46.dp)
                            .graphicsLayer {
                                if (itemPressed) {
                                    scaleX = 0.94f
                                    scaleY = 0.94f
                                }
                            }
                            .clip(RoundedCornerShape(999.dp))
                            .background(itemBg)
                            .clickable(
                                interactionSource = itemInteraction,
                                indication = null
                            ) {
                                if (!isSelected || item.tab == MobileTab.ACTIVITY) {
                                    haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                                    onSelectTab(item.tab)
                                }
                            }
                            .padding(horizontal = if (isSelected) 15.dp else 12.dp)
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.Center
                        ) {
                            Icon(
                                imageVector = if (isSelected) item.selectedIcon else item.unselectedIcon,
                                contentDescription = label,
                                tint = itemTint,
                                modifier = Modifier
                                    .size(21.dp)
                                    .graphicsLayer {
                                        scaleX = iconScale
                                        scaleY = iconScale
                                    }
                            )
                            AnimatedVisibility(
                                visible = isSelected,
                                enter = expandHorizontally(
                                    animationSpec = spring(
                                        dampingRatio = Spring.DampingRatioNoBouncy,
                                        stiffness = Spring.StiffnessMedium
                                    )
                                ) + fadeIn(tween(150)),
                                exit = shrinkHorizontally(tween(140)) + fadeOut(tween(100))
                            ) {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Spacer(Modifier.width(7.dp))
                                    Text(
                                        text = label,
                                        color = cs.onPrimary,
                                        fontSize = 12.5.sp,
                                        fontWeight = FontWeight.Bold,
                                        maxLines = 1
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }

        // Right Detached Morphing Kyara Live FAB (Circle -> Expressive Squircle when active)
        Surface(
            shape = RoundedCornerShape(fabCorner),
            color = if (isKyaraLiveSelected) activeAccent else dockBg,
            border = BorderStroke(
                width = if (isKyaraLiveSelected) 1.5.dp else 0.75.dp,
                brush = if (isKyaraLiveSelected) {
                    Brush.linearGradient(listOf(Color(0xFFF5C518), Color(0xFFFF8C68)))
                } else {
                    rimBrush
                }
            ),
            shadowElevation = 18.dp,
            modifier = Modifier
                .size(60.dp)
                .graphicsLayer {
                    scaleX = liveScale
                    scaleY = liveScale
                }
                .clip(RoundedCornerShape(fabCorner))
                .clickable(
                    interactionSource = fabInteraction,
                    indication = null
                ) {
                    if (!isKyaraLiveSelected) {
                        haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                        onSelectTab(MobileTab.KYARA_LIVE)
                    }
                }
        ) {
            Box(
                contentAlignment = Alignment.Center,
                modifier = Modifier.fillMaxSize().then(
                    if (isKyaraLiveSelected) {
                        Modifier.background(
                            Brush.linearGradient(listOf(Color(0xFFFF4D2E), Color(0xFFFF7A3D)))
                        )
                    } else Modifier
                )
            ) {
                Icon(
                    imageVector = Icons.Rounded.Language,
                    contentDescription = stringResource(R.string.shell_nav_live),
                    tint = if (isKyaraLiveSelected) cs.onPrimary else activeAccent,
                    modifier = Modifier.size(25.dp)
                )
            }
        }
    }
}

private class PassThroughWebHostLayout(context: android.content.Context) : FrameLayout(context) {
    @Volatile
    var interactive: Boolean = false

    override fun dispatchTouchEvent(ev: MotionEvent?): Boolean =
        if (interactive) super.dispatchTouchEvent(ev) else false

    override fun onInterceptTouchEvent(ev: MotionEvent?): Boolean =
        if (interactive) super.onInterceptTouchEvent(ev) else false
}
