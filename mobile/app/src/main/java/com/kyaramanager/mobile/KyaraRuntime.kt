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
import com.kyaramanager.mobile.core.ApkSelfUpdater
import com.kyaramanager.mobile.core.DiscordConfig
import com.kyaramanager.mobile.core.DiscordDropNotifier
import com.kyaramanager.mobile.core.ExtensionMigrationResult
import com.kyaramanager.mobile.core.JournalEntry
import com.kyaramanager.mobile.core.MobilePrefs
import com.kyaramanager.mobile.core.MobileTransferCodec
import com.kyaramanager.mobile.core.MobileTransferImportResult
import com.kyaramanager.mobile.core.PullEntry
import com.kyaramanager.mobile.core.UpdateChecker
import com.kyaramanager.mobile.core.UpdateInfo
import com.kyaramanager.mobile.service.KyaraForegroundService
import com.kyaramanager.mobile.service.KyaraKeepAliveScheduler
import com.kyaramanager.mobile.service.KyaraNotificationHelper
import com.kyaramanager.mobile.service.NativeKyaraEngine
import com.kyaramanager.mobile.webview.AccountWebViewPool
import com.kyaramanager.mobile.webview.BridgeWebViewHooks
import com.kyaramanager.mobile.webview.ChromeBridge
import com.kyaramanager.mobile.webview.CockpitWebViewHelper
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import org.json.JSONArray
import org.json.JSONObject
import java.util.concurrent.CompletableFuture

enum class MobileTab {
    DASHBOARD,
    COCKPIT,
    ACTIVITY,
    KYARA_LIVE,
    SETTINGS
}

data class MobileUiState(
    val selectedAccountId: String = "acc-1",
    val activeTab: MobileTab = MobileTab.DASHBOARD,
    val snapshots: List<AccountSnapshot> = emptyList(),
    val pulls: List<PullEntry> = emptyList(),
    val journal: List<JournalEntry> = emptyList(),
    val discordConfig: DiscordConfig = DiscordConfig(),
    val prefs: MobilePrefs = MobilePrefs(),
    val serviceRunning: Boolean = false,
    val ignoringBatteryOptimizations: Boolean = true,
    val hasNotificationPermission: Boolean = true,
    val multiProfileSupported: Boolean = true,
    val updateInfo: UpdateInfo? = null,
    val downloadProgress: Int? = null,
    val statusBanner: String? = null,
    val settingsRevision: Int = 0
)

class KyaraRuntime(private val appContext: Context) {
    private val mainHandler = Handler(Looper.getMainLooper())
    private val scope = CoroutineScope(Dispatchers.IO + SupervisorJob())

    val store = AccountStore(appContext.filesDir)
    val bridge = ChromeBridge(store)
    val nativeEngine = NativeKyaraEngine(store, bridge.sharedHub)
    val updateChecker = UpdateChecker(BuildConfig.VERSION_NAME)
    val apkSelfUpdater = ApkSelfUpdater(appContext)
    private val transferAssembler = MobileTransferCodec.ChunkAssembler()

    val discordNotifier = DiscordDropNotifier(
        store = store,
        onLocalDropAlert = { pull ->
            KyaraNotificationHelper.notifyRareDrop(appContext, pull)
        }
    )

    val webViewPool = AccountWebViewPool(
        appContext = appContext,
        store = store,
        bridge = bridge,
        appVersion = BuildConfig.VERSION_NAME,
        onMetaUpdated = { refreshState() }
    )

    private val _uiState = MutableStateFlow(MobileUiState())
    val uiState: StateFlow<MobileUiState> = _uiState.asStateFlow()

    init {
        store.updatePrefs { it.copy(multiProfileSupported = webViewPool.isMultiProfileSupported) }
        store.addStorageListener { accountId, area, changes ->
            if (area == "local" && changes.containsKey("kmBestPulls")) {
                val arr = changes["kmBestPulls"]?.second as? JSONArray
                scope.launch { discordNotifier.handleBestPullsChange(accountId, arr) }
            }
            if (area == "local" && (changes.containsKey("settings") || changes.containsKey("kmDashboard"))) {
                mainHandler.post { syncBackgroundServiceState() }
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

            override fun onStateDirty() {
                refreshState()
            }
        })

        refreshState()
        if (shouldRunBackgroundService()) {
            KyaraForegroundService.start(appContext)
        }
        if (store.getPrefs().autoCheckUpdates) {
            checkForUpdates(silent = true)
        }
    }

    fun hasAnyActiveAuthenticatedPilot(): Boolean = store.getAccounts().any { acc ->
        if (acc.mode == AccountMode.MANUAL) return@any false
        val stats = store.readSummaryStats(acc.id)
        stats.authenticated && stats.masterEnabled
    }

    fun shouldRunBackgroundService(): Boolean =
        store.getPrefs().backgroundServiceEnabled && hasAnyActiveAuthenticatedPilot()

    private fun syncBackgroundServiceState() {
        val shouldRun = shouldRunBackgroundService()
        val isRunning = _uiState.value.serviceRunning
        if (shouldRun && !isRunning) {
            runCatching { KyaraForegroundService.start(appContext) }
        } else if (!shouldRun && isRunning) {
            KyaraKeepAliveScheduler.cancelAll(appContext)
            KyaraForegroundService.stop(appContext)
        }
    }

    fun onAppForegroundChanged(inForeground: Boolean) {
        webViewPool.setAppForeground(inForeground)
        syncBackgroundServiceState()
    }

    fun setActiveTab(tab: MobileTab) {
        val currentAcc = store.getPrefs().selectedAccountId
        webViewPool.setVisibleAccount(currentAcc, liveInteractive = tab == MobileTab.KYARA_LIVE)
        _uiState.value = _uiState.value.copy(activeTab = tab)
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
            setAccountMasterEnabled(accountId, false)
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

    fun setAccountMasterEnabled(accountId: String, enabled: Boolean) {
        val existing = store.storageGet(accountId, "local", "settings").optJSONObject("settings") ?: JSONObject()
        val updated = JSONObject(existing.toString()).put("masterEnabled", enabled)
        store.storageSet(accountId, "local", JSONObject().put("settings", updated))
        if (enabled && hasAnyActiveAuthenticatedPilot()) {
            if (!store.getPrefs().backgroundServiceEnabled) {
                store.updatePrefs { it.copy(backgroundServiceEnabled = true) }
            }
            KyaraForegroundService.start(appContext)
        } else if (!shouldRunBackgroundService()) {
            KyaraKeepAliveScheduler.cancelAll(appContext)
            if (_uiState.value.serviceRunning) KyaraForegroundService.stop(appContext)
        }
        refreshState()
    }

    fun pauseAllPilots() {
        for (acc in store.getAccounts()) {
            setAccountMasterEnabled(acc.id, false)
        }
    }

    fun enablePrimaryPilot() {
        val first = store.getAccounts().firstOrNull() ?: return
        setAccountMasterEnabled(first.id, true)
    }

    fun syncAccount(accountId: String) {
        bridge.sendToAccountRole(accountId, "kyara", JSONObject().put("type", "km:cmd:refresh"), 60_000L)
            .exceptionally { null }
    }

    fun readAccountSettings(accountId: String): JSONObject =
        store.storageGet(accountId, "local", "settings").optJSONObject("settings") ?: JSONObject()

    fun patchAccountSettings(accountId: String, patch: JSONObject) {
        val current = JSONObject(readAccountSettings(accountId).toString())
        val keys = patch.keys()
        while (keys.hasNext()) {
            val k = keys.next()
            current.put(k, patch.get(k))
        }
        store.storageSet(accountId, "local", JSONObject().put("settings", current))
        if (patch.has("masterEnabled")) {
            if (current.optBoolean("masterEnabled", false) && hasAnyActiveAuthenticatedPilot() && !store.getPrefs().backgroundServiceEnabled) {
                store.updatePrefs { it.copy(backgroundServiceEnabled = true) }
            }
            syncBackgroundServiceState()
        }
        refreshState()
    }

    fun runCockpitAction(accountId: String, commandType: String, label: String, onDone: (Boolean, String) -> Unit) {
        bridge.sendToAccountRole(accountId, "kyara", JSONObject().put("type", commandType), 90_000L)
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
        val updated = store.updatePrefs(transform)
        if (updated.backgroundServiceEnabled && hasAnyActiveAuthenticatedPilot() && !_uiState.value.serviceRunning) {
            KyaraForegroundService.start(appContext)
        } else if (!shouldRunBackgroundService()) {
            KyaraKeepAliveScheduler.cancelAll(appContext)
            if (_uiState.value.serviceRunning) KyaraForegroundService.stop(appContext)
        }
        refreshState()
    }

    fun downloadAndInstallUpdate() {
        val upd = _uiState.value.updateInfo ?: return
        val dlUrl = upd.downloadUrl ?: return
        if (_uiState.value.downloadProgress != null) return

        _uiState.value = _uiState.value.copy(downloadProgress = 0)
        scope.launch {
            val res = apkSelfUpdater.downloadApk(dlUrl, upd.apkSizeBytes) { pct ->
                mainHandler.post {
                    _uiState.value = _uiState.value.copy(downloadProgress = pct)
                }
            }
            mainHandler.post {
                _uiState.value = _uiState.value.copy(downloadProgress = null)
                res.onSuccess { file ->
                    when (val outcome = apkSelfUpdater.triggerInstall(file)) {
                        ApkSelfUpdater.InstallOutcome.LaunchedInstaller -> Unit
                        ApkSelfUpdater.InstallOutcome.NeedsUnknownSourcesPermission -> {
                            _uiState.value = _uiState.value.copy(
                                statusBanner = "Autorisez « Sources inconnues » pour Kyara Manager puis réessayez."
                            )
                        }
                        is ApkSelfUpdater.InstallOutcome.Failed -> {
                            _uiState.value = _uiState.value.copy(statusBanner = outcome.reason)
                        }
                    }
                }.onFailure { err ->
                    _uiState.value = _uiState.value.copy(
                        statusBanner = err.message ?: "Téléchargement impossible."
                    )
                }
            }
        }
    }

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
        syncBackgroundServiceState()
        refreshState()
        return res
    }

    fun exportExtensionJson(accountId: String): String = store.exportAccountMigrationJson(accountId)

    fun importTransferCode(rawCode: String): MobileTransferImportResult {
        return when (val step = transferAssembler.accept(rawCode)) {
            is MobileTransferCodec.ChunkAssembler.Result.Incomplete -> {
                _uiState.value = _uiState.value.copy(
                    statusBanner = "QR ${step.collected}/${step.total} scanné — scanne le QR suivant sur ton PC."
                )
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
                val multiHint = if (res.accountsImported >= 2) " (Multi-comptes : batterie + sollicitée)" else ""
                val banner = "Transfert réussi : ${res.accountsImported} compte(s), ${res.pinnedCount} favoris, ${res.wishlistCount} envies !$multiHint"
                _uiState.value = _uiState.value.copy(statusBanner = banner)
                syncBackgroundServiceState()
                refreshState()
                res
            }
        }
    }

    fun checkForUpdates(silent: Boolean = false) {
        scope.launch {
            val info = updateChecker.checkForUpdate()
            mainHandler.post {
                val msg = when {
                    info.hasUpdate -> "Nouvelle version disponible : v${info.latestVersion}"
                    !silent -> "Kyara Manager Mobile est à jour (v${BuildConfig.VERSION_NAME})."
                    else -> _uiState.value.statusBanner
                }
                _uiState.value = _uiState.value.copy(updateInfo = info, statusBanner = msg)
            }
        }
    }

    fun clearStatusBanner() {
        _uiState.value = _uiState.value.copy(statusBanner = null)
    }

    fun onServiceRunningChanged(running: Boolean) {
        _uiState.value = _uiState.value.copy(serviceRunning = running)
    }

    fun refreshState() {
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

        _uiState.value = _uiState.value.copy(
            selectedAccountId = prefs.selectedAccountId,
            snapshots = snapshots,
            pulls = pulls,
            journal = journal,
            discordConfig = store.getDiscordConfig(),
            prefs = prefs,
            ignoringBatteryOptimizations = KyaraNotificationHelper.isIgnoringBatteryOptimizations(appContext),
            hasNotificationPermission = KyaraNotificationHelper.hasNotificationPermission(appContext),
            multiProfileSupported = webViewPool.isMultiProfileSupported,
            settingsRevision = _uiState.value.settingsRevision + 1
        )
    }
}
