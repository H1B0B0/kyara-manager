package com.kyaramanager.mobile.service

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.os.Build
import android.os.SystemClock
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.Worker
import androidx.work.WorkerParameters
import com.kyaramanager.mobile.KyaraApp
import java.util.concurrent.TimeUnit

object KyaraKeepAliveScheduler {
    const val ACTION_ALARM_TICK = "com.kyaramanager.mobile.action.ALARM_TICK"
    const val ACTION_RESTART_SERVICE = "com.kyaramanager.mobile.action.RESTART_SERVICE"
    private const val WATCHDOG_WORK_NAME = "kyara_pilot_watchdog"
    private const val REQ_ALARM_TICK = 4101
    private const val REQ_RESTART = 4102

    private fun canScheduleForegroundAlarm(context: Context): Boolean =
        (context.applicationContext as? KyaraApp)?.runtime?.foregroundServiceAdmission?.canStart() == true

    fun scheduleNextTick(context: Context, delayMs: Long) {
        if (!canScheduleForegroundAlarm(context)) return
        val am = context.getSystemService(AlarmManager::class.java) ?: return
        val pi = alarmPendingIntent(context, ACTION_ALARM_TICK, REQ_ALARM_TICK)
        val triggerAt = SystemClock.elapsedRealtime() + delayMs.coerceAtLeast(15_000L)
        scheduleWhileIdle(am, triggerAt, pi)
    }

    fun scheduleServiceRestart(context: Context, delayMs: Long = 2_500L) {
        if (!canScheduleForegroundAlarm(context)) return
        val am = context.getSystemService(AlarmManager::class.java) ?: return
        val pi = alarmPendingIntent(context, ACTION_RESTART_SERVICE, REQ_RESTART)
        val triggerAt = SystemClock.elapsedRealtime() + delayMs.coerceAtLeast(500L)
        scheduleWhileIdle(am, triggerAt, pi)
    }

    fun ensureWatchdog(context: Context) {
        runCatching {
            val req = PeriodicWorkRequestBuilder<KyaraWatchdogWorker>(15, TimeUnit.MINUTES)
                .build()
            WorkManager.getInstance(context.applicationContext).enqueueUniquePeriodicWork(
                WATCHDOG_WORK_NAME,
                ExistingPeriodicWorkPolicy.KEEP,
                req
            )
        }
    }

    fun cancelForegroundAlarms(context: Context) {
        val am = context.getSystemService(AlarmManager::class.java)
        am?.cancel(alarmPendingIntent(context, ACTION_ALARM_TICK, REQ_ALARM_TICK))
        am?.cancel(alarmPendingIntent(context, ACTION_RESTART_SERVICE, REQ_RESTART))
    }

    fun cancelAll(context: Context) {
        cancelForegroundAlarms(context)
        runCatching {
            WorkManager.getInstance(context.applicationContext).cancelUniqueWork(WATCHDOG_WORK_NAME)
        }
    }

    fun isNetworkAvailable(context: Context): Boolean {
        val cm = context.getSystemService(ConnectivityManager::class.java) ?: return true
        val net = cm.activeNetwork ?: return false
        val caps = cm.getNetworkCapabilities(net) ?: return false
        return caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) &&
            caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)
    }

    private fun scheduleWhileIdle(am: AlarmManager, triggerAtElapsed: Long, pi: PendingIntent) {
        runCatching {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                am.setAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP, triggerAtElapsed, pi)
            } else {
                am.set(AlarmManager.ELAPSED_REALTIME_WAKEUP, triggerAtElapsed, pi)
            }
        }
    }

    private fun alarmPendingIntent(context: Context, action: String, reqCode: Int): PendingIntent {
        val intent = Intent(context.applicationContext, KyaraWakeReceiver::class.java).setAction(action)
        return PendingIntent.getBroadcast(
            context.applicationContext,
            reqCode,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
    }
}

class KyaraWakeReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent?) {
        val app = context.applicationContext as? KyaraApp ?: return
        val runtime = app.runtime
        if (!runtime.shouldRunBackgroundService()) {
            KyaraKeepAliveScheduler.cancelAll(context)
            return
        }
        val forwardAction = intent?.action ?: KyaraKeepAliveScheduler.ACTION_ALARM_TICK
        val started = runCatching {
            KyaraForegroundService.start(context.applicationContext, forwardAction)
        }.getOrDefault(false)
        if (!started) {
            KyaraKeepAliveScheduler.ensureWatchdog(context.applicationContext)
        }
    }
}

class KyaraBootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent?) {
        val action = intent?.action ?: return
        if (action != Intent.ACTION_BOOT_COMPLETED && action != Intent.ACTION_MY_PACKAGE_REPLACED) return
        val app = context.applicationContext as? KyaraApp ?: return
        if (!app.runtime.shouldRunBackgroundService()) return
        KyaraKeepAliveScheduler.ensureWatchdog(context)
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.VANILLA_ICE_CREAM) {
            runCatching { KyaraForegroundService.start(context.applicationContext) }
        }
    }
}

class KyaraWatchdogWorker(
    appContext: Context,
    params: WorkerParameters
) : Worker(appContext, params) {
    override fun doWork(): Result {
        val app = applicationContext as? KyaraApp ?: return Result.success()
        val runtime = app.runtime
        if (!runtime.shouldRunBackgroundService()) {
            KyaraKeepAliveScheduler.cancelAll(applicationContext)
            return Result.success()
        }
        val startedOrRunning = if (!runtime.foregroundServiceAdmission.canStart()) {
            // If termination is still in flight, leave the current cycle alone.
            if (runtime.uiState.value.serviceRunning) return Result.success()
            // The six-hour FGS quota cannot be reset by a periodic worker.
            false
        } else if (!runtime.uiState.value.serviceRunning) {
            runCatching { KyaraForegroundService.start(applicationContext) }.getOrDefault(false)
        } else {
            true
        }
        if (startedOrRunning) {
            runCatching {
                val intent = Intent(applicationContext, KyaraForegroundService::class.java)
                    .setAction(KyaraKeepAliveScheduler.ACTION_ALARM_TICK)
                applicationContext.startService(intent)
            }
        } else {
            runCatching {
                runtime.bridge.tickSchedulerWithHandle()?.get(30L, TimeUnit.SECONDS)
            }
            runCatching {
                runtime.maybeRunBackgroundMaintenance()
            }
        }
        return Result.success()
    }
}
