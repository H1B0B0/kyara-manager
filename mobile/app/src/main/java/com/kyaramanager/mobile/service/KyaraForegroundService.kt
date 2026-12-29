package com.kyaramanager.mobile.service

import android.app.ForegroundServiceStartNotAllowedException
import android.app.NotificationManager
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import com.kyaramanager.mobile.KyaraApp
import com.kyaramanager.mobile.KyaraRuntime
import com.kyaramanager.mobile.core.AppLanguage
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean

class KyaraForegroundService : Service() {
    private val serviceScope = CoroutineScope(Dispatchers.IO + SupervisorJob())
    private var schedulerJob: Job? = null
    private var wakeLock: PowerManager.WakeLock? = null
    private var lastNotifSignature: String? = null
    private val isTicking = AtomicBoolean(false)

    @Volatile
    private var explicitStop = false

    private val runtime: KyaraRuntime
        get() = (application as KyaraApp).runtime

    private fun isBatterySaverActive(): Boolean = runCatching {
        getSystemService(PowerManager::class.java)?.isPowerSaveMode == true
    }.getOrDefault(false)

    override fun onCreate() {
        super.onCreate()
        explicitStop = false
        if (!runtime.foregroundServiceAdmission.promoteOrStop(
                promote = { startInForeground() },
                isPlatformDenial = { isStartDenied(it) },
                stopForLimit = { stopForPlatformLimit() }
            )
        ) return
        runtime.onServiceRunningChanged(true)
        startSchedulerLoop()
        serviceScope.launch(Dispatchers.IO) {
            KyaraKeepAliveScheduler.ensureWatchdog(applicationContext)
            if (isActive && !explicitStop && !isBatterySaverActive()) {
                runtime.webViewPool.warmupActiveAuthenticatedAccounts()
            }
            if (isActive && !explicitStop) {
                KyaraKeepAliveScheduler.scheduleNextTick(applicationContext, alarmCadenceMs())
            }
        }
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        // Always honor a user's explicit stop, including a notification tap
        // delivered just as the platform suspends the service.
        if (intent?.action == KyaraNotificationHelper.ACTION_STOP_SERVICE) {
            explicitStop = true
            schedulerJob?.cancel()
            runtime.stopAllPilotsFromNotification()
            KyaraKeepAliveScheduler.cancelAll(applicationContext)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                stopForeground(STOP_FOREGROUND_REMOVE)
            } else {
                @Suppress("DEPRECATION")
                stopForeground(true)
            }
            stopSelf()
            return START_NOT_STICKY
        }
        // A start request queued before the timeout must not revive this instance.
        if (!runtime.foregroundServiceAdmission.acceptCommandOrStop(explicitStop) {
                explicitStop = true
                stopSelf()
            }
        ) return START_NOT_STICKY
        when (intent?.action) {
            KyaraNotificationHelper.ACTION_SYNC_ALL -> {
                runtime.syncAllAccounts()
            }
            KyaraNotificationHelper.ACTION_TOGGLE_PAUSE -> {
                runtime.togglePilotsFromNotification()
            }
            KyaraKeepAliveScheduler.ACTION_ALARM_TICK -> {
                serviceScope.launch {
                    runTickWithShortWakeBurst()
                    if (isActive && !explicitStop && runtime.shouldRunBackgroundService()) {
                        KyaraKeepAliveScheduler.scheduleNextTick(applicationContext, alarmCadenceMs())
                    }
                }
            }
        }
        if (schedulerJob?.isActive != true) {
            startSchedulerLoop()
        }
        refreshNotificationIfNeeded()
        return START_STICKY
    }

    override fun onTaskRemoved(rootIntent: Intent?) {
        runCatching { runtime.webViewPool.detachHostContainer(destroyIdleViews = true) }
        if (!explicitStop && runtime.shouldRunBackgroundService()) {
            KyaraKeepAliveScheduler.ensureWatchdog(applicationContext)
            if (!isBatterySaverActive()) {
                KyaraKeepAliveScheduler.scheduleServiceRestart(applicationContext, 2_500L)
            }
            KyaraKeepAliveScheduler.scheduleNextTick(applicationContext, alarmCadenceMs())
        }
        super.onTaskRemoved(rootIntent)
    }

    override fun onDestroy() {
        schedulerJob?.cancel()
        releaseWakeLock()
        serviceScope.cancel()
        runtime.onServiceRunningChanged(false)
        if (!explicitStop && !isBatterySaverActive()) {
            runtime.scheduleBackgroundServiceRecovery()
        }
        super.onDestroy()
    }

    override fun onTimeout(startId: Int, fgsType: Int) {
        stopForPlatformLimit()
    }

    private fun stopForPlatformLimit() {
        explicitStop = true
        // Android 15+ requires unconditional, prompt termination. A newer
        // alarm startId must not veto stopSelf(), and onDestroy must not restart.
        runtime.foregroundServiceAdmission.blockAndStop { stopSelf() }
        schedulerJob?.cancel()
        serviceScope.cancel()
        releaseWakeLock()
        runCatching { stopForeground(STOP_FOREGROUND_REMOVE) }
        runCatching { KyaraKeepAliveScheduler.cancelForegroundAlarms(applicationContext) }
        // Keep the existing periodic fallback; settings and saved accounts stay intact.
        if (runtime.shouldRunBackgroundService()) {
            KyaraKeepAliveScheduler.ensureWatchdog(applicationContext)
        }
    }

    override fun onBind(intent: Intent?): IBinder? = null

    private fun alarmCadenceMs(): Long {
        val prefs = runtime.uiState.value.prefs
        return if (prefs.batteryEcoMode) 60_000L else 45_000L
    }

    private fun startInForeground() {
        val notif = buildCurrentNotification()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(
                KyaraNotificationHelper.FG_NOTIFICATION_ID,
                notif,
                ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC
            )
        } else {
            startForeground(KyaraNotificationHelper.FG_NOTIFICATION_ID, notif)
        }
    }

    private fun startSchedulerLoop() {
        schedulerJob?.cancel()
        schedulerJob = serviceScope.launch {
            while (isActive) {
                if (explicitStop || !runtime.shouldRunBackgroundService()) {
                    KyaraKeepAliveScheduler.cancelAll(applicationContext)
                    stopForeground(STOP_FOREGROUND_REMOVE)
                    stopSelf()
                    break
                }
                runTickWithShortWakeBurst()
                if (isActive && !explicitStop && runtime.shouldRunBackgroundService()) {
                    KyaraKeepAliveScheduler.scheduleNextTick(applicationContext, alarmCadenceMs())
                }
                delay(30_000L)
            }
        }
    }

    private fun runTickWithShortWakeBurst() {
        if (explicitStop || !serviceScope.isActive || !isTicking.compareAndSet(false, true)) return
        try {
            if (!KyaraKeepAliveScheduler.isNetworkAvailable(applicationContext)) {
                refreshNotificationIfNeeded()
                return
            }
            val prefs = runtime.uiState.value.prefs
            val ecoNow = prefs.batteryEcoMode || isBatterySaverActive()
            val keepAwakePref = prefs.keepWakeLock && !ecoNow
            val timeoutSec = if (ecoNow) 25L else 45L
            if (keepAwakePref) acquireWakeBurst((timeoutSec + 5L) * 1000L)

            val cycleFuture = runCatching { runtime.bridge.tickSchedulerWithHandle() }.getOrNull()
            if (cycleFuture != null) {
                runCatching { cycleFuture.get(timeoutSec, TimeUnit.SECONDS) }
            }
            if (!explicitStop && serviceScope.isActive) {
                runtime.maybeRunBackgroundMaintenance()
                refreshNotificationIfNeeded()
            }
        } finally {
            releaseWakeLock()
            isTicking.set(false)
        }
    }

    private fun refreshNotificationIfNeeded() {
        if (explicitStop || !serviceScope.isActive) return
        val st = runtime.uiState.value
        val activePilots = st.snapshots.count { it.stats.masterEnabled && !it.needsLogin }
        val totalChakra = st.snapshots.sumOf { it.stats.chakra }
        val lastCycleAt = runtime.bridge.lastCompletedCycleAt
        val wasNative = runtime.bridge.lastCycleWasNative
        val locale = AppLanguage.current(this).tag.ifEmpty { resources.configuration.locales.toLanguageTags() }
        val signature = "$activePilots:${st.snapshots.size}:$totalChakra:${st.prefs.batteryEcoMode}:$lastCycleAt:$wasNative:$locale"
        if (signature == lastNotifSignature) return
        lastNotifSignature = signature

        val nm = getSystemService(NotificationManager::class.java)
        nm?.notify(KyaraNotificationHelper.FG_NOTIFICATION_ID, buildCurrentNotification())
    }

    private fun buildCurrentNotification() = runtime.uiState.value.let { st ->
        KyaraNotificationHelper.buildForegroundNotification(
            context = this,
            activePilots = st.snapshots.count { it.stats.masterEnabled && !it.needsLogin },
            totalAccounts = st.snapshots.size,
            totalChakra = st.snapshots.sumOf { it.stats.chakra },
            ecoMode = st.prefs.batteryEcoMode,
            lastCycleAtMs = runtime.bridge.lastCompletedCycleAt,
            lastCycleWasNative = runtime.bridge.lastCycleWasNative
        )
    }

    private fun acquireWakeBurst(timeoutMs: Long = 25_000L) {
        val wl = wakeLock ?: run {
            val pm = getSystemService(PowerManager::class.java) ?: return
            pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "kyara:cycleWakeBurst").apply {
                setReferenceCounted(false)
            }.also { wakeLock = it }
        }
        if (!wl.isHeld) {
            runCatching { wl.acquire(timeoutMs) }
        }
    }

    private fun releaseWakeLock() {
        wakeLock?.let { wl ->
            if (wl.isHeld) runCatching { wl.release() }
        }
    }

    companion object {
        internal fun isStartDenied(failure: Throwable): Boolean =
            Build.VERSION.SDK_INT >= Build.VERSION_CODES.S &&
                failure is ForegroundServiceStartNotAllowedException

        fun start(context: Context, action: String? = null): Boolean {
            val app = context.applicationContext as? KyaraApp ?: return false
            val admission = app.runtime.foregroundServiceAdmission
            if (!admission.canStart()) return false
            val intent = Intent(context, KyaraForegroundService::class.java).setAction(action)
            return runCatching {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    context.startForegroundService(intent) != null
                } else {
                    context.startService(intent) != null
                }
            }.onFailure { failure ->
                if (isStartDenied(failure)) {
                    // Starting from background can be rejected without reaching onCreate.
                    // Retry only after Android sees the user's activity in the foreground.
                    admission.blockUntilForeground()
                    runCatching { KyaraKeepAliveScheduler.cancelForegroundAlarms(context) }
                    KyaraKeepAliveScheduler.ensureWatchdog(context)
                }
            }.getOrDefault(false)
        }

        fun stop(context: Context): Boolean {
            val intent = Intent(context, KyaraForegroundService::class.java)
            return runCatching { context.stopService(intent) }.getOrDefault(false)
        }
    }
}
