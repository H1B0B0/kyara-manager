package com.kyaramanager.mobile.service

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
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch

class KyaraForegroundService : Service() {
    private val serviceScope = CoroutineScope(Dispatchers.Default + SupervisorJob())
    private var schedulerJob: Job? = null
    private var wakeLock: PowerManager.WakeLock? = null
    private var lastNotifSignature: String? = null

    private val runtime: KyaraRuntime
        get() = (application as KyaraApp).runtime

    override fun onCreate() {
        super.onCreate()
        KyaraNotificationHelper.ensureChannels(this)
        startInForeground()
        runtime.webViewPool.warmupActiveAuthenticatedAccounts()
        startSchedulerLoop()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            KyaraNotificationHelper.ACTION_STOP_SERVICE -> {
                runtime.pauseAllPilots()
                runtime.updatePrefs { it.copy(backgroundServiceEnabled = false) }
                stopForeground(STOP_FOREGROUND_REMOVE)
                stopSelf()
                return START_NOT_STICKY
            }
            KyaraNotificationHelper.ACTION_SYNC_ALL -> {
                runtime.syncAllAccounts()
            }
            KyaraNotificationHelper.ACTION_TOGGLE_PAUSE -> {
                val anyActive = runtime.uiState.value.snapshots.any { it.stats.masterEnabled }
                if (anyActive) runtime.pauseAllPilots() else runtime.enablePrimaryPilot()
            }
        }
        refreshNotificationIfNeeded()
        return START_STICKY
    }

    override fun onDestroy() {
        schedulerJob?.cancel()
        releaseWakeLock()
        serviceScope.cancel()
        runtime.onServiceRunningChanged(false)
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null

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
        runtime.onServiceRunningChanged(true)
    }

    private fun startSchedulerLoop() {
        schedulerJob?.cancel()
        schedulerJob = serviceScope.launch {
            while (isActive) {
                if (!runtime.shouldRunBackgroundService()) {
                    stopForeground(STOP_FOREGROUND_REMOVE)
                    stopSelf()
                    break
                }
                val prefs = runtime.uiState.value.prefs
                val shouldBurstWake = prefs.keepWakeLock && !prefs.batteryEcoMode
                if (shouldBurstWake) acquireWakeBurst()
                try {
                    runCatching { runtime.bridge.tickScheduler() }
                    refreshNotificationIfNeeded()
                } finally {
                    releaseWakeLock()
                }
                delay(30_000L)
            }
        }
    }

    private fun refreshNotificationIfNeeded() {
        val st = runtime.uiState.value
        val activePilots = st.snapshots.count { it.stats.masterEnabled && !it.needsLogin }
        val totalChakra = st.snapshots.sumOf { it.stats.chakra }
        val signature = "$activePilots:${st.snapshots.size}:$totalChakra:${st.prefs.batteryEcoMode}"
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
            ecoMode = st.prefs.batteryEcoMode
        )
    }

    private fun acquireWakeBurst() {
        val wl = wakeLock ?: run {
            val pm = getSystemService(PowerManager::class.java) ?: return
            pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "kyara:cycleWakeBurst").apply {
                setReferenceCounted(false)
            }.also { wakeLock = it }
        }
        if (!wl.isHeld) {
            runCatching { wl.acquire(25_000L) }
        }
    }

    private fun releaseWakeLock() {
        wakeLock?.let { wl ->
            if (wl.isHeld) runCatching { wl.release() }
        }
    }

    companion object {
        fun start(context: Context) {
            val intent = Intent(context, KyaraForegroundService::class.java)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                context.startForegroundService(intent)
            } else {
                context.startService(intent)
            }
        }

        fun stop(context: Context) {
            val intent = Intent(context, KyaraForegroundService::class.java)
                .setAction(KyaraNotificationHelper.ACTION_STOP_SERVICE)
            runCatching { context.startService(intent) }
        }
    }
}
