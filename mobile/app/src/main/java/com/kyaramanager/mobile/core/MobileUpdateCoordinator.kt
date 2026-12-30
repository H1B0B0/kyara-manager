package com.kyaramanager.mobile.core

import android.content.Context
import android.os.Build
import android.os.Handler
import com.kyaramanager.mobile.BuildConfig
import com.kyaramanager.mobile.MobileUiState
import com.kyaramanager.mobile.R
import com.kyaramanager.mobile.service.KyaraNotificationHelper
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlin.coroutines.cancellation.CancellationException

class MobileUpdateCoordinator(
    private val appContext: Context,
    private val store: AccountStore,
    private val scope: CoroutineScope,
    private val mainHandler: Handler,
    private val uiState: MutableStateFlow<MobileUiState>
) {
    val updateChecker = UpdateChecker(BuildConfig.VERSION_NAME)
    val apkSelfUpdater = ApkSelfUpdater(appContext)
    @Volatile private var lastCheckAtMs = 0L
    @Volatile private var downloadJob: Job? = null

    private fun localized(): Context = AppLanguage.localizedContext(appContext)

    fun maybeCheckPeriodic() {
        if (!isSelfUpdateAllowed(appContext)) return
        val now = System.currentTimeMillis()
        if (now - lastCheckAtMs < 4 * 3600_000L) return
        checkForUpdates(silent = true)
    }

    fun checkForUpdates(silent: Boolean = false) {
        if (!isSelfUpdateAllowed(appContext)) return
        lastCheckAtMs = System.currentTimeMillis()
        scope.launch {
            val info = updateChecker.checkForUpdate()
            if (info.hasUpdate && info.latestVersion != store.getPrefs().lastNotifiedUpdateVersion) {
                store.updatePrefs { it.copy(lastNotifiedUpdateVersion = info.latestVersion) }
                KyaraNotificationHelper.notifyUpdateAvailable(appContext, info)
            }
            mainHandler.post {
                val strings = localized()
                if (info.checkFailed) {
                    if (!silent) uiState.value = uiState.value.copy(
                        statusBanner = strings.getString(R.string.shell_update_check_failed, BuildConfig.VERSION_NAME)
                    )
                    return@post
                }
                val msg = if (!info.hasUpdate && !silent) {
                    strings.getString(R.string.shell_update_up_to_date, BuildConfig.VERSION_NAME)
                } else {
                    uiState.value.statusBanner
                }
                val persistedDismissed = store.getPrefs().dismissedUpdateVersion.ifBlank { null }
                val effectiveDismissed = if (!silent && info.hasUpdate) {
                    store.updatePrefs { it.copy(dismissedUpdateVersion = "") }
                    null
                } else {
                    persistedDismissed
                }
                uiState.value = uiState.value.copy(
                    updateInfo = info,
                    dismissedUpdateVersion = effectiveDismissed,
                    updateError = null,
                    statusBanner = msg
                )
            }
        }
    }

    fun downloadAndInstall() {
        if (!isSelfUpdateAllowed(appContext)) return
        val upd = uiState.value.updateInfo ?: return
        if (!upd.hasUpdate || UpdateChecker.compareSemver(upd.latestVersion, BuildConfig.VERSION_NAME) <= 0) return
        val dlUrl = upd.downloadUrl ?: return
        if (downloadJob?.isActive == true || uiState.value.downloadProgress != null) return

        uiState.value = uiState.value.copy(downloadProgress = 0, updateError = null)
        downloadJob = scope.launch {
            // PackageManager reads the APK manifest even for a cached download.
            // Keep it off the main thread and ignore stale callbacks after cancellation.
            val job = coroutineContext[Job]
            val cached = runCatching { apkSelfUpdater.findCachedApk(upd.latestVersion, upd.apkSizeBytes) }.getOrNull()
            if (!isActive) return@launch
            val res = if (cached != null) Result.success(cached) else apkSelfUpdater.downloadApk(
                url = dlUrl,
                expectedVersion = upd.latestVersion,
                expectedBytes = upd.apkSizeBytes,
                isCancelled = { !isActive }
            ) { pct ->
                mainHandler.post {
                    if (downloadJob === job) uiState.value = uiState.value.copy(downloadProgress = pct)
                }
            }
            mainHandler.post {
                if (downloadJob !== job) return@post
                downloadJob = null
                uiState.value = uiState.value.copy(downloadProgress = null)
                if (uiState.value.updateInfo?.latestVersion != upd.latestVersion) return@post
                res.onSuccess { file ->
                    handleInstallOutcome(apkSelfUpdater.triggerInstall(file), updateModalError = true)
                }.onFailure { err ->
                    if (err is CancellationException) return@onFailure
                    val message = err.message ?: localized().getString(R.string.shell_update_download_failed)
                    uiState.value = uiState.value.copy(updateError = message, statusBanner = message)
                }
            }
        }
    }

    fun cancelDownload() {
        downloadJob?.cancel()
        downloadJob = null
        uiState.value = uiState.value.copy(downloadProgress = null, updateError = null)
    }

    private fun handleInstallOutcome(
        outcome: ApkSelfUpdater.InstallOutcome,
        updateModalError: Boolean
    ): Boolean {
        val strings = localized()
        return when (outcome) {
            ApkSelfUpdater.InstallOutcome.LaunchedInstaller -> {
                uiState.value = uiState.value.copy(updateError = null)
                true
            }
            ApkSelfUpdater.InstallOutcome.NeedsUnknownSourcesPermission -> {
                val msg = strings.getString(R.string.shell_update_unknown_sources)
                uiState.value = uiState.value.copy(
                    updateError = if (updateModalError) msg else null,
                    statusBanner = msg
                )
                true
            }
            is ApkSelfUpdater.InstallOutcome.Failed -> {
                uiState.value = uiState.value.copy(
                    updateError = if (updateModalError) outcome.reason else null,
                    statusBanner = outcome.reason
                )
                false
            }
        }
    }

    fun dismissPopup() {
        val ver = uiState.value.updateInfo?.latestVersion
        if (!ver.isNullOrBlank()) {
            store.updatePrefs { it.copy(dismissedUpdateVersion = ver) }
        }
        uiState.value = uiState.value.copy(dismissedUpdateVersion = ver, updateError = null)
    }

    fun reopenPopup() {
        store.updatePrefs { it.copy(dismissedUpdateVersion = "") }
        uiState.value = uiState.value.copy(dismissedUpdateVersion = null, updateError = null)
    }

    companion object {
        @Suppress("DEPRECATION")
        fun isInstalledFromPlayStore(context: Context): Boolean = runCatching {
            val pm = context.packageManager
            val installer = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                pm.getInstallSourceInfo(context.packageName).installingPackageName
            } else {
                pm.getInstallerPackageName(context.packageName)
            }
            installer == "com.android.vending"
        }.getOrDefault(false)

        fun isSelfUpdateAllowed(context: Context): Boolean =
            BuildConfig.ALLOW_SELF_UPDATE && !isInstalledFromPlayStore(context)
    }
}
