package com.kyaramanager.mobile

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.webkit.CookieManager
import com.kyaramanager.mobile.core.AccountMode
import com.kyaramanager.mobile.core.AccountSnapshot
import com.kyaramanager.mobile.core.AccountStore
import com.kyaramanager.mobile.core.AppLanguage
import com.kyaramanager.mobile.core.AutoTradeStore
import com.kyaramanager.mobile.core.BoosterSelection
import com.kyaramanager.mobile.core.DiscordConfig
import com.kyaramanager.mobile.core.DiscordDropNotifier
import com.kyaramanager.mobile.core.ExtensionMigrationResult
import com.kyaramanager.mobile.core.MobileAutoTradeConfig
import com.kyaramanager.mobile.core.MobilePrefs
import com.kyaramanager.mobile.core.MobileTransferCodec
import com.kyaramanager.mobile.core.MobileTransferImportResult
import com.kyaramanager.mobile.core.MobileUpdateCoordinator
import com.kyaramanager.mobile.service.AutoTraderStrings
import com.kyaramanager.mobile.service.ForegroundServiceAdmission
import com.kyaramanager.mobile.service.KyaraForegroundService
import com.kyaramanager.mobile.service.KyaraKeepAliveScheduler
import com.kyaramanager.mobile.service.KyaraNotificationHelper
import com.kyaramanager.mobile.service.NativeAutoTrader
import com.kyaramanager.mobile.service.NativeKyaraEngine
import com.kyaramanager.mobile.webview.AccountWebViewPool
import com.kyaramanager.mobile.webview.BridgeWebViewHooks
import com.kyaramanager.mobile.webview.ChromeBridge
import com.kyaramanager.mobile.webview.CockpitWebViewHelper
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import org.json.JSONArray
import org.json.JSONObject
import java.util.concurrent.CompletableFuture
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

class KyaraRuntime(private val appContext: Context) {
    private val mainHandler = Handler(Looper.getMainLooper())
    private val scope = CoroutineScope(Dispatchers.IO + SupervisorJob())
    private val pilotExecutor = Executors.newSingleThreadExecutor { task ->
        Thread(task, "kyara-pilot-settings").apply { isDaemon = true }
    }
    private val serviceAdmissionPrefs = appContext.getSharedPreferences("kyara_fgs_admission", Context.MODE_PRIVATE)
    internal val foregroundServiceAdmission = ForegroundServiceAdmission(
        initiallyBlocked = serviceAdmissionPrefs.getBoolean("blocked_until_foreground", false),
        persistBlocked = { blocked ->
            serviceAdmissionPrefs.edit().putBoolean("blocked_until_foreground", blocked).apply()
        }
    )
    private val serviceSyncQueued = AtomicBoolean(false)
    private var requestedServiceState: Boolean? = null
    private val refreshQueued = AtomicBoolean(false)
    private val pendingSettingsBump = AtomicBoolean(false)
    @Volatile private var cachedMultiProfileSupported: Boolean? = null

    val store = AccountStore(appContext.filesDir, asyncLocalPersist = true)
    val autoTradeStore = AutoTradeStore(store.rootDir)
    val bridge = ChromeBridge(store)
    val nativeEngine = NativeKyaraEngine(store, bridge.sharedHub, onMythicWaiting = { accountId ->
        KyaraNotificationHelper.notifyMythicWaiting(appContext, accountId)
    })
    val autoTrader = NativeAutoTrader(
        store = store,
        autoTradeStore = autoTradeStore,
        stringsProvider = { AutoTraderStrings.fromContext(AppLanguage.localizedContext(appContext)) }
    )
    @Volatile private var lastAutoTradeTickAtMs = 0L
    private val transferAssembler = MobileTransferCodec.ChunkAssembler()

    val discordNotifier = DiscordDropNotifier(
        store = store,
        onLocalDropAlert = { pull -> KyaraNotificationHelper.notifyRareDrop(appContext, pull) },
        seedOnInit = false
    )

    val webViewPool = AccountWebViewPool(
        appContext = appContext,
        store = store,
        bridge = bridge,
        onMetaUpdated = { refreshState() }
    )

    private val _uiState = MutableStateFlow(
        store.getPrefs().let { initialPrefs ->
            MobileUiState(
                selectedAccountId = initialPrefs.selectedAccountId,
                prefs = initialPrefs,
                discordConfig = store.getDiscordConfig(),
                autoTradeConfig = autoTradeStore.getConfig(),
                dismissedUpdateVersion = initialPrefs.dismissedUpdateVersion.ifBlank { null },
                isHydrated = false
            )
        }
    )
    val uiState: StateFlow<MobileUiState> = _uiState.asStateFlow()
    private val updater = MobileUpdateCoordinator(appContext, store, scope, mainHandler, _uiState)

    init {
        store.addStorageListener { accountId, area, changes ->
            if (area == "local" && changes.containsKey("kmBestPulls")) {
                val arr = changes["kmBestPulls"]?.second as? JSONArray
                scope.launch { discordNotifier.handleBestPullsChange(accountId, arr) }
            }
            if (area == "local" && ("settings" in changes || "kmDashboard" in changes ||
                    AccountStore.ANDROID_SESSION_PAUSED_AT in changes)) {
                pendingSettingsBump.set(true)
            }
            if (area == "local" && (changes.containsKey("settings") || changes.containsKey("kmDashboard") || changes.containsKey("kmOwnedIds") || changes.containsKey("kmOwnedCounts") || changes.containsKey("kmCatalogCache"))) {
                autoTrader.invalidateCache()
            }
            if (area == "local" && (changes.containsKey("settings") || changes.containsKey("kmDashboard"))) {
                requestBackgroundServiceSync()
            }
            refreshState()
        }

        bridge.attachHooks(object : BridgeWebViewHooks {
            override fun deliverMessageToAccount(accountId: String, role: String, reqId: String, messageJson: String): Boolean =
                webViewPool.deliverMessage(accountId, role, reqId, messageJson)

            override fun setCycleWake(accountId: String, active: Boolean) =
                webViewPool.setAccountCycleWake(accountId, active)

            override fun hasAttachedWebViewHost(): Boolean = webViewPool.hasAttachedHost()

            override fun runNativeHeadlessCycle(accountId: String): CompletableFuture<String?> {
                val future = CompletableFuture<String?>()
                scope.launch {
                    runCatching { nativeEngine.runCycle(accountId).toString() }
                        .onSuccess { future.complete(it) }
                        .onFailure { future.completeExceptionally(it) }
                }
                return future
            }

            override fun readAccountCookie(accountId: String): String =
                CockpitWebViewHelper.readKyaraCookie(
                    accountId = accountId,
                    isPrimary = webViewPool.isPrimaryAccount(accountId),
                    multiProfileSupported = webViewPool.isMultiProfileSupported
                )

            override fun ensureGamesView(accountId: String, onReady: (Boolean) -> Unit) =
                webViewPool.ensureGamesView(accountId, onReady)

            override fun closeGamesView(accountId: String) =
                webViewPool.closeGamesView(accountId)

            override fun broadcastStorageChanged(accountId: String, area: String, changesJson: String) =
                webViewPool.broadcastStorageChanged(accountId, area, changesJson)

            override fun openKyaraUrl(accountId: String, url: String?) {
                selectAccount(accountId)
                if (!url.isNullOrBlank()) webViewPool.loadUrl(accountId, url)
                setActiveTab(MobileTab.KYARA_LIVE)
            }

            override fun openExternalUrl(url: String) {
                runCatching {
                    val intent = Intent(Intent.ACTION_VIEW, Uri.parse(url))
                        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    appContext.startActivity(intent)
                }
            }

            override fun openCockpitTab(accountId: String) {
                selectAccount(accountId)
                setActiveTab(MobileTab.COCKPIT)
            }

            override fun notifyUser(title: String, message: String, idPrefix: String) {
                if (ChromeBridge.shouldShowMobileNotification(idPrefix, store.getPrefs())) {
                    KyaraNotificationHelper.notifyGeneric(appContext, title, message)
                }
            }

            override fun onSessionReconnectRequired(accountId: String) {
                KyaraNotificationHelper.notifySessionReconnect(appContext, accountId)
            }

            override fun onSessionReconnectResolved(accountId: String) {
                KyaraNotificationHelper.cancelSessionReconnect(appContext, accountId)
            }

            override fun onStateDirty() {
                refreshState()
            }
        })

        // Never block Application.onCreate or hold AccountStore locks while initializing Chromium WebView statics.
        scope.launch {
            runCatching { discordNotifier.seedFromStore() }
            val multiProfile = runCatching { webViewPool.isMultiProfileSupported }.getOrDefault(false)
            cachedMultiProfileSupported = multiProfile
            runCatching { store.updatePrefs { it.copy(multiProfileSupported = multiProfile) } }
            refreshStateImmediate()
            if (store.getPrefs().autoCheckUpdates) {
                checkForUpdates(silent = true)
            }
        }
    }

    fun hasAnyActiveAuthenticatedPilot(): Boolean = store.getAccounts().any { acc ->
        if (acc.mode == AccountMode.MANUAL) return@any false
        val stats = store.readSummaryStats(acc.id)
        stats.authenticated && stats.masterEnabled
    }

    fun shouldRunBackgroundService(): Boolean =
        store.getPrefs().backgroundServiceEnabled && hasAnyActiveAuthenticatedPilot()

    private fun requestBackgroundServiceSync() {
        if (!serviceSyncQueued.compareAndSet(false, true)) return
        pilotExecutor.execute {
            serviceSyncQueued.set(false)
            syncBackgroundServiceState()
        }
    }

    // Called on the pilot executor so that account changes and service requests stay ordered.
    private fun syncBackgroundServiceState() {
        runCatching {
            val shouldRun = shouldRunBackgroundService()
            if (shouldRun == (requestedServiceState ?: _uiState.value.serviceRunning)) return
            if (shouldRun) {
                requestedServiceState = true.takeIf { KyaraForegroundService.start(appContext) }
            } else {
                KyaraKeepAliveScheduler.cancelAll(appContext)
                requestedServiceState = false.takeIf { KyaraForegroundService.stop(appContext) }
            }
        }
    }

    fun onAppForegroundChanged(inForeground: Boolean) {
        if (inForeground) foregroundServiceAdmission.onUserForeground()
        webViewPool.setAppForeground(inForeground)
        requestBackgroundServiceSync()
        scope.launch {
            if (inForeground && store.getPrefs().autoCheckUpdates) maybeAutoCheckUpdates()
        }
    }

    fun setActiveTab(tab: MobileTab, activitySection: Int? = null) {
        val currentAcc = store.getPrefs().selectedAccountId
        webViewPool.setVisibleAccount(currentAcc, liveInteractive = tab == MobileTab.KYARA_LIVE)
        _uiState.update { it.copy(activeTab = tab, activitySection = activitySection ?: it.activitySection) }
    }

    fun setActivitySection(section: Int) {
        _uiState.value = _uiState.value.copy(activitySection = section.coerceIn(0, 2))
    }

    fun selectAccount(accountId: String) {
        if (store.getAccount(accountId) == null) return
        store.updatePrefs { it.copy(selectedAccountId = accountId) }
        val isLive = _uiState.value.activeTab == MobileTab.KYARA_LIVE
        webViewPool.setVisibleAccount(accountId, liveInteractive = isLive)
        refreshState()
    }

    fun addAccount(name: String, mode: AccountMode = AccountMode.SILENT) {
        val created = store.createAccount(name, mode)
        webViewPool.setVisibleAccount(created.id, liveInteractive = false)
        refreshState()
    }

    fun renameAccount(accountId: String, newName: String) {
        store.updateAccount(accountId, name = newName)
        refreshState()
    }

    fun updateAccountMode(accountId: String, mode: AccountMode) {
        store.updateAccount(accountId, mode = mode)
        if (mode == AccountMode.MANUAL) {
            setPilotsEnabled(listOf(accountId), false)
        } else {
            refreshState()
        }
    }

    fun deleteAccount(accountId: String) {
        if (store.deleteAccount(accountId)) {
            webViewPool.destroyAccount(accountId)
            refreshState()
        }
    }

    fun resetAccountSession(accountId: String) {
        mainHandler.post {
            CookieManager.getInstance().flush()
            webViewPool.loadUrl(accountId, AccountWebViewPool.KYARA_HOME_URL)
        }
        setActiveTab(MobileTab.KYARA_LIVE)
    }

    fun setPilotsEnabled(accountIds: List<String>, enabled: Boolean) {
        pilotExecutor.execute { applyPilotSettings(accountIds, enabled) }
    }

    fun stopAllPilotsFromNotification() {
        pilotExecutor.execute {
            store.updatePrefs { it.copy(backgroundServiceEnabled = false) }
            applyPilotSettings(store.getAccounts().map { it.id }, false)
        }
    }

    fun togglePilotsFromNotification() {
        pilotExecutor.execute {
            val accounts = store.getAccounts()
            val anyActive = accounts.any { readAccountSettings(it.id).optBoolean("masterEnabled", false) }
            applyPilotSettings(if (anyActive) accounts.map { it.id } else accounts.take(1).map { it.id }, !anyActive)
        }
    }

    private fun applyPilotSettings(accountIds: List<String>, enabled: Boolean) {
        val patch = JSONObject().put("masterEnabled", enabled)
        accountIds.forEach { store.patchLocalSettings(it, patch) }
        enableBackgroundForActivePilot(enabled)
        syncBackgroundServiceState()
        refreshState()
    }

    private fun enableBackgroundForActivePilot(enabled: Boolean) {
        if (enabled && !store.getPrefs().backgroundServiceEnabled && hasAnyActiveAuthenticatedPilot()) {
            store.updatePrefs { it.copy(backgroundServiceEnabled = true) }
        }
    }

    fun syncAccount(accountId: String) {
        bridge.sendToAccountRole(accountId, "kyara", JSONObject().put("type", "km:cmd:refresh"), 60_000L)
            .exceptionally { null }
    }

    fun readAccountSettings(accountId: String): JSONObject =
        store.storageGet(accountId, "local", "settings").optJSONObject("settings") ?: JSONObject()

    fun patchAccountSettings(accountId: String, patch: JSONObject) {
        pilotExecutor.execute {
            store.patchLocalSettings(accountId, patch)
            enableBackgroundForActivePilot(patch.optBoolean("masterEnabled", false))
            if (patch.has("masterEnabled")) syncBackgroundServiceState()
            refreshState()
        }
    }

    fun runCockpitAction(
        accountId: String, commandType: String, label: String, onDone: (Boolean, String) -> Unit,
        selection: BoosterSelection? = null
    ) {
        val message = JSONObject().put("type", commandType)
        if (selection != null) {
            message.put("expectedPlayerId", selection.playerId)
            message.put("expectedPackId", if (selection.custom) selection.packId.orEmpty() else JSONObject.NULL)
        }
        bridge.sendToAccountRole(accountId, "kyara", message, 90_000L)
            .whenComplete { resStr, err ->
                mainHandler.post {
                    if (err != null) {
                        onDone(false, "$label : ${err.message ?: "échec"}")
                    } else {
                        val obj = runCatching { if (!resStr.isNullOrBlank()) JSONObject(resStr) else null }.getOrNull()
                        val ok = obj?.optBoolean("ok", true) ?: true
                        val errMsg = obj?.optString("error")?.takeIf { it.isNotBlank() }
                        val msg = errMsg ?: if (ok) "$label terminé." else "$label : aucune action disponible."
                        onDone(ok, msg)
                    }
                }
            }
    }

    fun syncAllAccounts() {
        store.getAccounts().forEachIndexed { idx, acc ->
            val delayMs = idx * 6_000L
            if (delayMs == 0L) {
                syncAccount(acc.id)
            } else {
                mainHandler.postDelayed({ syncAccount(acc.id) }, delayMs)
            }
        }
    }

    fun updatePrefs(transform: (MobilePrefs) -> MobilePrefs) {
        store.updatePrefs(transform)
        requestBackgroundServiceSync()
        refreshState()
    }

    fun toggleKyaraAudio() {
        val prefs = store.updatePrefs { it.copy(kyaraAudioMuted = !it.kyaraAudioMuted) }
        webViewPool.refreshAudio()
        _uiState.update { it.copy(prefs = prefs) }
    }

    fun downloadAndInstallUpdate() = updater.downloadAndInstall()
    fun cancelUpdateDownload() = updater.cancelDownload()

    fun saveDiscordConfig(cfg: DiscordConfig) {
        store.updateDiscordConfig(cfg)
        refreshState()
    }

    fun sendDiscordTest(cfg: DiscordConfig, onResult: (Boolean, String) -> Unit) {
        scope.launch {
            val (ok, msg) = discordNotifier.sendTestDrop(cfg)
            mainHandler.post { onResult(ok, msg) }
        }
    }

    fun importExtensionJson(accountId: String, rawJson: String): ExtensionMigrationResult {
        val res = store.importExtensionMigration(accountId, rawJson)
        requestBackgroundServiceSync()
        refreshState()
        return res
    }

    fun exportExtensionJson(accountId: String): String = store.exportAccountMigrationJson(accountId)

    fun importTransferCode(rawCode: String): MobileTransferImportResult {
        return when (val step = transferAssembler.accept(rawCode)) {
            is MobileTransferCodec.ChunkAssembler.Result.Incomplete -> {
                val msg = AppLanguage.localizedContext(appContext)
                    .getString(R.string.shell_transfer_qr_chunk, step.collected, step.total)
                _uiState.value = _uiState.value.copy(statusBanner = msg)
                MobileTransferImportResult(
                    ok = true,
                    needsMoreChunks = true,
                    chunkIndex = step.collected,
                    chunkTotal = step.total
                )
            }
            is MobileTransferCodec.ChunkAssembler.Result.Invalid -> {
                _uiState.value = _uiState.value.copy(statusBanner = step.reason)
                MobileTransferImportResult(ok = false, error = step.reason)
            }
            is MobileTransferCodec.ChunkAssembler.Result.Complete -> {
                val res = store.importMobileTransferBundle(step.bundle)
                val strings = AppLanguage.localizedContext(appContext)
                val multiHint = if (res.accountsImported >= 2) {
                    strings.getString(R.string.shell_transfer_multi_battery)
                } else ""
                val banner = strings.getString(
                    R.string.shell_transfer_success_multi,
                    res.accountsImported,
                    res.pinnedCount,
                    res.wishlistCount,
                    multiHint
                )
                _uiState.value = _uiState.value.copy(statusBanner = banner)
                autoTrader.invalidateCache()
                requestBackgroundServiceSync()
                refreshState()
                res
            }
        }
    }

    fun updateAutoTradeConfig(transform: (MobileAutoTradeConfig) -> MobileAutoTradeConfig) {
        autoTradeStore.updateConfig(transform)
        autoTrader.invalidateCache()
        refreshState()
    }

    fun runAutoTradesNow() {
        scope.launch {
            autoTrader.runCycle(manual = true)
            refreshStateImmediate()
        }
    }

    fun maybeRunBackgroundMaintenance() {
        val now = System.currentTimeMillis()
        if (store.getPrefs().autoCheckUpdates) maybeAutoCheckUpdates()
        if (autoTradeStore.getConfig().enabled && now - lastAutoTradeTickAtMs >= 5 * 60_000L) {
            lastAutoTradeTickAtMs = now
            scope.launch {
                autoTrader.runCycle(manual = false)
                refreshStateImmediate()
            }
        }
    }

    fun maybeAutoCheckUpdates() = updater.maybeCheckPeriodic()
    fun dismissUpdatePopup() = updater.dismissPopup()
    fun reopenUpdatePopup() = updater.reopenPopup()
    fun checkForUpdates(silent: Boolean = false) = updater.checkForUpdates(silent)

    fun showStatusBanner(message: String) {
        _uiState.value = _uiState.value.copy(statusBanner = message)
    }

    fun clearStatusBanner() {
        _uiState.value = _uiState.value.copy(statusBanner = null)
    }

    fun onServiceRunningChanged(running: Boolean) {
        _uiState.update { it.copy(serviceRunning = running) }
        pilotExecutor.execute {
            // A rejected promotion can destroy a service before it ever reports true.
            if (!running || requestedServiceState == running) requestedServiceState = null
        }
    }

    fun scheduleBackgroundServiceRecovery() {
        pilotExecutor.execute {
            if (shouldRunBackgroundService()) KyaraKeepAliveScheduler.scheduleServiceRestart(appContext, 3_000L)
        }
    }

    fun refreshState() {
        if (!refreshQueued.compareAndSet(false, true)) return
        scope.launch {
            delay(140L)
            refreshQueued.set(false)
            refreshStateImmediate()
        }
    }

    private fun refreshStateImmediate() {
        val prefs = store.getPrefs()
        val accounts = store.getAccounts()
        val snapshots = accounts.map { acc ->
            val stats = store.readSummaryStats(acc.id)
            val meta = webViewPool.getMeta(acc.id)
            val needsLogin = !stats.authenticated || stats.isGuest || Regex("/(login|connexion|auth)\\b", RegexOption.IGNORE_CASE).containsMatchIn(meta.url)
            AccountSnapshot(
                account = acc,
                stats = stats,
                url = meta.url,
                loading = meta.loading,
                lastError = meta.lastError,
                needsLogin = needsLogin,
                activeLoops = if (bridge.isGamesRunActive(acc.id)) 1 else 0
            )
        }
        val pulls = accounts.flatMap { acc -> store.readPulls(acc.id, acc.name) }
            .sortedByDescending { it.pulledAt }
        val journal = accounts.flatMap { acc -> store.readJournal(acc.id, acc.name) }
            .sortedByDescending { it.at }
            .take(150)

        val multiProf = cachedMultiProfileSupported ?: runCatching { webViewPool.isMultiProfileSupported }.getOrDefault(false).also {
            cachedMultiProfileSupported = it
        }
        val revisionIncrement = if (pendingSettingsBump.getAndSet(false)) 1 else 0
        val discordConfig = store.getDiscordConfig()
        val autoTradeConfig = autoTradeStore.getConfig()
        val autoTradeStatus = autoTrader.getStatus()
        val ignoringBatteryOptimizations = KyaraNotificationHelper.isIgnoringBatteryOptimizations(appContext)
        val hasNotificationPermission = KyaraNotificationHelper.hasNotificationPermission(appContext)
        _uiState.update { current ->
            current.copy(
                selectedAccountId = prefs.selectedAccountId,
                snapshots = snapshots,
                pulls = pulls,
                journal = journal,
                discordConfig = discordConfig,
                prefs = prefs,
                autoTradeConfig = autoTradeConfig,
                autoTradeStatus = autoTradeStatus,
                ignoringBatteryOptimizations = ignoringBatteryOptimizations,
                hasNotificationPermission = hasNotificationPermission,
                multiProfileSupported = multiProf,
                settingsRevision = current.settingsRevision + revisionIncrement,
                isHydrated = true
            )
        }
    }
}
