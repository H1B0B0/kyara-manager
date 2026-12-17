package com.kyaramanager.mobile.service

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.provider.Settings
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import com.kyaramanager.mobile.R
import com.kyaramanager.mobile.core.AppLanguage
import com.kyaramanager.mobile.core.PullEntry
import com.kyaramanager.mobile.core.UpdateInfo
import com.kyaramanager.mobile.ui.MainActivity
import java.text.SimpleDateFormat
import java.util.Date

object KyaraNotificationHelper {
    const val CHANNEL_FARMING_ID = "kyara_farming_status"
    const val CHANNEL_DROPS_ID = "kyara_rare_drops"
    const val CHANNEL_UPDATES_ID = "kyara_app_updates"
    const val FG_NOTIFICATION_ID = 1001
    const val UPDATE_NOTIFICATION_ID = 1002
    const val EXTRA_OPEN_UPDATE_DIALOG = "open_update_dialog"
    const val EXTRA_RECONNECT_PROFILE = "open_reconnect_profile"

    const val ACTION_SYNC_ALL = "com.kyaramanager.mobile.action.SYNC_ALL"
    const val ACTION_TOGGLE_PAUSE = "com.kyaramanager.mobile.action.TOGGLE_PAUSE"
    const val ACTION_STOP_SERVICE = "com.kyaramanager.mobile.action.STOP_SERVICE"

    fun ensureChannels(context: Context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val nm = context.getSystemService(NotificationManager::class.java) ?: return
        val localized = AppLanguage.localizedContext(context)

        val statusChannel = NotificationChannel(
            CHANNEL_FARMING_ID,
            localized.getString(R.string.shell_notification_pilot_channel),
            NotificationManager.IMPORTANCE_LOW
        ).apply {
            description = localized.getString(R.string.shell_notification_pilot_channel_details)
            setShowBadge(false)
        }

        val dropChannel = NotificationChannel(
            CHANNEL_DROPS_ID,
            localized.getString(R.string.shell_notification_drops_channel),
            NotificationManager.IMPORTANCE_HIGH
        ).apply {
            description = localized.getString(R.string.shell_notification_drops_channel_details)
        }

        val updatesChannel = NotificationChannel(
            CHANNEL_UPDATES_ID,
            localized.getString(R.string.shell_notification_updates_channel),
            NotificationManager.IMPORTANCE_DEFAULT
        ).apply {
            description = localized.getString(R.string.shell_notification_updates_channel_details)
        }

        nm.createNotificationChannel(statusChannel)
        nm.createNotificationChannel(dropChannel)
        nm.createNotificationChannel(updatesChannel)
    }

    fun buildForegroundNotification(
        context: Context,
        activePilots: Int,
        totalAccounts: Int,
        totalChakra: Int,
        ecoMode: Boolean,
        lastCycleAtMs: Long = 0L,
        lastCycleWasNative: Boolean = false
    ): Notification {
        ensureChannels(context)
        val localized = AppLanguage.localizedContext(context)
        val openIntent = PendingIntent.getActivity(
            context,
            10,
            Intent(context, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val syncIntent = serviceActionIntent(context, ACTION_SYNC_ALL, 11)
        val pauseIntent = serviceActionIntent(context, ACTION_TOGGLE_PAUSE, 12)
        val stopIntent = serviceActionIntent(context, ACTION_STOP_SERVICE, 13)

        val title = if (activePilots > 0) {
            localized.getString(R.string.shell_notification_active_pilot, activePilots, totalAccounts)
        } else {
            localized.getString(R.string.shell_notification_idle_pilot, totalAccounts)
        }
        val ecoSuffix = if (ecoMode) localized.getString(R.string.shell_notification_eco) else ""
        val cycleSuffix = if (lastCycleAtMs > 0L) {
            val locale = localized.resources.configuration.locales[0]
            val hhmm = SimpleDateFormat("HH:mm", locale).format(Date(lastCycleAtMs))
            val modeTag = localized.getString(
                if (lastCycleWasNative) R.string.shell_notification_native else R.string.shell_notification_active
            )
            localized.getString(R.string.shell_notification_cycle, modeTag, hhmm)
        } else {
            localized.getString(R.string.shell_notification_standby)
        }
        val text = localized.getString(R.string.shell_notification_chakra, totalChakra, ecoSuffix, cycleSuffix)

        return NotificationCompat.Builder(context, CHANNEL_FARMING_ID)
            .setSmallIcon(R.drawable.ic_stat_kyara)
            .setContentTitle(title)
            .setContentText(text)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setShowWhen(false)
            .setUsesChronometer(false)
            .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
            .setContentIntent(openIntent)
            .addAction(0, localized.getString(R.string.shell_notification_sync), syncIntent)
            .addAction(
                0,
                localized.getString(if (activePilots > 0) R.string.shell_notification_pause else R.string.shell_notification_resume),
                pauseIntent
            )
            .addAction(0, localized.getString(R.string.shell_notification_stop), stopIntent)
            .build()
    }

    fun notifyRareDrop(context: Context, pull: PullEntry) {
        if (!hasNotificationPermission(context)) return
        ensureChannels(context)
        val nm = context.getSystemService(NotificationManager::class.java) ?: return
        val openIntent = PendingIntent.getActivity(
            context,
            20,
            Intent(context, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val localized = AppLanguage.localizedContext(context)
        val label = localized.getString(if (pull.rarity == "M") R.string.shell_rarity_mythic else R.string.shell_rarity_legendary)
        val newTag = if (pull.isNew) localized.getString(R.string.shell_notification_new) else ""
        val priceTag = if (pull.medianPrice > 0) localized.getString(R.string.shell_notification_price, pull.medianPrice) else ""
        val notification = NotificationCompat.Builder(context, CHANNEL_DROPS_ID)
            .setSmallIcon(R.drawable.ic_stat_kyara)
            .setContentTitle(localized.getString(R.string.shell_notification_drop_title, label, pull.name))
            .setContentText(localized.getString(R.string.shell_notification_drop_text, newTag, pull.packName, pull.accountName, priceTag))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .setContentIntent(openIntent)
            .build()
        val rawId = ((pull.characterId * 31) + (pull.pulledAt % 10_000L).toInt()).and(0x3FFFFFFF)
        val notifId = 10_000 + (rawId % 1_000_000)
        nm.notify(notifId, notification)
    }

    fun notifyMythicWaiting(context: Context, accountId: String): Boolean {
        if (!hasNotificationPermission(context)) return false
        ensureChannels(context)
        val nm = context.getSystemService(NotificationManager::class.java) ?: return false
        if (!nm.areNotificationsEnabled()) return false
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O &&
            nm.getNotificationChannel(CHANNEL_DROPS_ID)?.importance == NotificationManager.IMPORTANCE_NONE
        ) return false
        val localized = AppLanguage.localizedContext(context)
        val openIntent = PendingIntent.getActivity(
            context,
            21,
            Intent(context, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val notification = NotificationCompat.Builder(context, CHANNEL_DROPS_ID)
            .setSmallIcon(R.drawable.ic_stat_kyara)
            .setContentTitle(localized.getString(R.string.shell_notification_mythic_waiting_title))
            .setContentText(localized.getString(R.string.shell_notification_mythic_waiting_text))
            .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
            .setAutoCancel(true)
            .setContentIntent(openIntent)
            .build()
        nm.notify("mythic_waiting:$accountId", 1, notification)
        return true
    }

    fun notifySessionReconnect(context: Context, accountId: String) {
        if (!hasNotificationPermission(context)) return
        ensureChannels(context)
        val nm = context.getSystemService(NotificationManager::class.java) ?: return
        val openIntent = PendingIntent.getActivity(
            context, accountId.hashCode(),
            Intent(context, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP)
                .putExtra(EXTRA_RECONNECT_PROFILE, accountId),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val localized = AppLanguage.localizedContext(context)
        val notification = NotificationCompat.Builder(context, CHANNEL_FARMING_ID)
            .setSmallIcon(R.drawable.ic_stat_kyara)
            .setContentTitle(localized.getString(R.string.shell_notification_reconnect_title))
            .setContentText(localized.getString(R.string.shell_notification_reconnect_text))
            .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
            .setAutoCancel(true)
            .setContentIntent(openIntent)
            .build()
        nm.notify("reconnect:$accountId", 1, notification)
    }

    fun cancelSessionReconnect(context: Context, accountId: String) {
        context.getSystemService(NotificationManager::class.java)?.cancel("reconnect:$accountId", 1)
    }

    fun notifyUpdateAvailable(context: Context, info: UpdateInfo) {
        if (!hasNotificationPermission(context)) return
        ensureChannels(context)
        val nm = context.getSystemService(NotificationManager::class.java) ?: return
        val intent = Intent(context, MainActivity::class.java)
            .putExtra(EXTRA_OPEN_UPDATE_DIALOG, true)
            .addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP)
        val openIntent = PendingIntent.getActivity(
            context,
            30,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val localized = AppLanguage.localizedContext(context)
        val sizeSuffix = info.apkSizeBytes?.let { bytes ->
            localized.getString(R.string.shell_update_size, bytes / (1024f * 1024f))
        }.orEmpty()
        val notification = NotificationCompat.Builder(context, CHANNEL_UPDATES_ID)
            .setSmallIcon(R.drawable.ic_stat_kyara)
            .setContentTitle(localized.getString(R.string.shell_update_available, info.latestVersion))
            .setContentText(localized.getString(R.string.shell_notification_update_action, sizeSuffix))
            .setAutoCancel(true)
            .setContentIntent(openIntent)
            .build()
        nm.notify(UPDATE_NOTIFICATION_ID, notification)
    }

    fun notifyGeneric(context: Context, title: String, message: String) {
        if (!hasNotificationPermission(context)) return
        ensureChannels(context)
        val nm = context.getSystemService(NotificationManager::class.java) ?: return
        val notification = NotificationCompat.Builder(context, CHANNEL_DROPS_ID)
            .setSmallIcon(R.drawable.ic_stat_kyara)
            .setContentTitle(title.ifBlank { context.getString(R.string.app_name) })
            .setContentText(message)
            .setAutoCancel(true)
            .build()
        val notifId = 1_100_000 + (System.currentTimeMillis() % 100_000L).toInt()
        nm.notify(notifId, notification)
    }

    fun isIgnoringBatteryOptimizations(context: Context): Boolean {
        val pm = context.getSystemService(PowerManager::class.java) ?: return true
        return pm.isIgnoringBatteryOptimizations(context.packageName)
    }

    fun hasNotificationPermission(context: Context): Boolean {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return true
        return ContextCompat.checkSelfPermission(context, android.Manifest.permission.POST_NOTIFICATIONS) ==
            PackageManager.PERMISSION_GRANTED
    }

    fun buildIgnoreBatteryIntent(context: Context): Intent {
        if (!com.kyaramanager.mobile.BuildConfig.ALLOW_SELF_UPDATE) {
            return buildAppDetailsIntent(context)
        }
        return Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS).apply {
            data = Uri.parse("package:${context.packageName}")
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
    }

    fun buildAppDetailsIntent(context: Context): Intent =
        Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
            data = Uri.parse("package:${context.packageName}")
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }

    private fun serviceActionIntent(context: Context, action: String, reqCode: Int): PendingIntent {
        val intent = Intent(context, KyaraForegroundService::class.java).setAction(action)
        return PendingIntent.getService(
            context,
            reqCode,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
    }
}
