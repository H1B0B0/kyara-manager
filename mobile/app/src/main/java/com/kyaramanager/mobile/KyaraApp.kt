package com.kyaramanager.mobile

import android.app.Application
import androidx.compose.runtime.Immutable
import com.kyaramanager.mobile.core.AccountSnapshot
import com.kyaramanager.mobile.core.AppLanguage
import com.kyaramanager.mobile.core.DiscordConfig
import com.kyaramanager.mobile.core.JournalEntry
import com.kyaramanager.mobile.core.MobileAutoTradeConfig
import com.kyaramanager.mobile.core.MobileAutoTradeStatus
import com.kyaramanager.mobile.core.MobilePrefs
import com.kyaramanager.mobile.core.PullEntry
import com.kyaramanager.mobile.core.UpdateInfo

enum class MobileTab {
    DASHBOARD,
    COCKPIT,
    ACTIVITY,
    KYARA_LIVE,
    SETTINGS
}

@Immutable
data class MobileUiState(
    val selectedAccountId: String = "acc-1",
    val activeTab: MobileTab = MobileTab.DASHBOARD,
    val activitySection: Int = 0, // 0 = Trophées, 1 = Échanges, 2 = Journal
    val snapshots: List<AccountSnapshot> = emptyList(),
    val pulls: List<PullEntry> = emptyList(),
    val journal: List<JournalEntry> = emptyList(),
    val discordConfig: DiscordConfig = DiscordConfig(),
    val prefs: MobilePrefs = MobilePrefs(),
    val autoTradeConfig: MobileAutoTradeConfig = MobileAutoTradeConfig(),
    val autoTradeStatus: MobileAutoTradeStatus = MobileAutoTradeStatus(),
    val serviceRunning: Boolean = false,
    val ignoringBatteryOptimizations: Boolean = true,
    val hasNotificationPermission: Boolean = true,
    val multiProfileSupported: Boolean = true,
    val updateInfo: UpdateInfo? = null,
    val dismissedUpdateVersion: String? = null,
    val downloadProgress: Int? = null,
    val updateError: String? = null,
    val statusBanner: String? = null,
    val settingsRevision: Int = 0,
    val isHydrated: Boolean = false
)

class KyaraApp : Application() {
    lateinit var runtime: KyaraRuntime
        private set

    override fun onCreate() {
        super.onCreate()
        AppLanguage.migrateLegacyPreference(this)
        runtime = KyaraRuntime(applicationContext)
    }
}
