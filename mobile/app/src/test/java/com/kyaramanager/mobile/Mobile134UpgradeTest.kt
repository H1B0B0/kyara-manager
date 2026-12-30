package com.kyaramanager.mobile

import com.kyaramanager.mobile.core.AccountMode
import com.kyaramanager.mobile.core.AccountRecord
import com.kyaramanager.mobile.core.AccountStore
import com.kyaramanager.mobile.core.MobilePrefs
import com.kyaramanager.mobile.core.SoundCollection
import com.kyaramanager.mobile.service.NativeKyaraPlanner
import com.kyaramanager.mobile.webview.ChromeBridge
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.File

class Mobile134UpgradeTest {
    @get:Rule val temp = TemporaryFolder()
    private val a = "acc-1"
    private val b = "acc-bbbbbbbb"
    private val pausedAt = 1_700_000_000_000L

    // Frozen mobile-v1.3.4 on-disk contract (AccountStore.persistAccountsLocked,
    // persistPrefsLocked and persistLocalLocked). Do not seed via the current writer.
    private fun legacyFolder(lateBootstrap: Boolean = false): File {
        val root = temp.newFolder("mobile-1.3.4")
        root.resolve("accounts.json").writeText("""[
            {"id":"$a","name":"Équipe A","mode":"hybrid","createdAt":111},
            {"id":"$b","name":"Équipe B","mode":"silent","createdAt":222}
        ]""")
        root.resolve("mobile-prefs.json").writeText("""{
            "selectedAccountId":"$a","backgroundServiceEnabled":true,"batteryEcoMode":false,
            "keepWakeLock":true,"localDropAlerts":false,"localMarketAlerts":true,
            "autoCheckUpdates":false,"multiProfileSupported":true,"dynamicColor":true,
            "dynamicBackground":false,"lightTheme":true,"themeOnboardingShown":true,
            "lastNotifiedUpdateVersion":"1.3.4","dismissedUpdateVersion":"1.3.3"
        }""")
        root.resolve("accounts/$a").mkdirs()
        root.resolve("accounts/$a/local.json").writeText("""{
            "settings":{"masterEnabled":true,"loopIntervalSec":90,"autoSellMaxListings":8,
              "wishlistAutoBuyEnabled":false,"autoBuyMissingEnabled":false,
              "renaissanceFocusEnabled":true,"renaissanceTargets":{"R":9},"autoOpenUseBonusPacks":false},
            "kmDashboard":{"authenticated":true,"me":{"id":"user-A","pseudo":"Alpha","chakra":111},
              "collectionStats":{"uniqueOwned":2,"catalogSize":700}},
            "kmNativeAuth":{"deviceId":"synthetic-A"},"kmOwnedIds":[11,12],"kmOwnedCounts":{"11":3},
            "kmPinnedCards":[12],"kmWishlist":[{"characterId":13,"maxPrice":105}],
            "kmJournal":[{"at":101,"kind":"info","text":"Journal A"}]
        }""")
        root.resolve("accounts/$b").mkdirs()
        root.resolve("accounts/$b/local.json").writeText("""{
            "settings":{"masterEnabled":true,"loopIntervalSec":180,"autoSellMaxListings":4,
              "wishlistAutoBuyEnabled":true,"autoBuyMissingEnabled":false,
              "renaissanceFocusEnabled":false,"autoRecycleRarities":["C","U"]},
            "kmDashboard":{"authenticated":$lateBootstrap,"me":{"id":"user-B","pseudo":"Beta","chakra":222}},
            "kmNativeAuth":{"deviceId":"synthetic-B"},"kmAndroidSessionPausedAt":$pausedAt,
            "kmOwnedIds":[21],"kmOwnedCounts":{"21":2},
            "kmPinnedCards":[21],"kmWishlist":[{"characterId":22,"maxPrice":70}],
            "kmJournal":[{"at":202,"kind":"info","text":"Journal B"}]
        }""")
        return root
    }

    @Test
    fun coldUpgradeAndABARoundTripKeepLocalDataPreferencesAndManualPause() {
        val root = legacyFolder()
        val store = AccountStore(root)
        val prefs = MobilePrefs(
            selectedAccountId = a, backgroundServiceEnabled = true, batteryEcoMode = false, keepWakeLock = true,
            localDropAlerts = false, localMarketAlerts = true, autoCheckUpdates = false, multiProfileSupported = true,
            dynamicColor = true, dynamicBackground = false, lightTheme = true, themeOnboardingShown = true,
            lastNotifiedUpdateVersion = "1.3.4", dismissedUpdateVersion = "1.3.3", kyaraAudioMuted = false
        )
        assertEquals(prefs, store.getPrefs())
        assertEquals(listOf(AccountRecord(a, "Équipe A", AccountMode.HYBRID, 111),
            AccountRecord(b, "Équipe B", AccountMode.SILENT, 222)), store.getAccounts())
        assertTrue(store.usesDefaultWebViewProfile(a))
        assertFalse(store.usesDefaultWebViewProfile(b))
        assertNull(store.readSummaryStats(a).sounds)
        assertEquals(10, store.readSummaryStats(a).marketListingLimit)
        assertEquals(2, store.readSummaryStats(a).ownedCount)

        fun selected() = store.getPrefs().selectedAccountId
        fun session() = store.storageGet(selected(), "session", "probe").optString("probe")
        store.storageSet(selected(), "session", JSONObject().put("probe", "only A"))
        store.patchLocalSettings(selected(), JSONObject().put("masterEnabled", false))
        store.updatePrefs { it.copy(selectedAccountId = b, kyaraAudioMuted = true) }
        assertEquals(b, AccountStore(root).getPrefs().selectedAccountId)
        assertEquals("", session())
        store.storageSet(selected(), "session", JSONObject().put("probe", "only B"))
        assertTrue(store.readSummaryStats(selected()).masterEnabled)
        store.patchLocalSettings(selected(), JSONObject().put("autoSellMaxListings", 6))
        store.updatePrefs { it.copy(selectedAccountId = a) }
        assertEquals("only A", session())
        assertFalse(store.readSummaryStats(selected()).masterEnabled)

        val reopened = AccountStore(root)
        assertEquals(prefs.copy(kyaraAudioMuted = true), reopened.getPrefs())
        assertEquals(store.getAccounts(), reopened.getAccounts())
        for (id in listOf(a, b)) {
            assertEquals(0, reopened.storageGet(id, "session", null).length())
            val local = reopened.storageGet(id, "local", null)
            val settings = local.getJSONObject("settings")
            val label = if (id == a) "A" else "B"
            assertEquals("synthetic-$label", local.getJSONObject("kmNativeAuth").getString("deviceId"))
            assertEquals("Journal $label", reopened.readJournal(id, label).single().text)
            assertEquals(if (id == a) 12 else 21, local.getJSONArray("kmPinnedCards").getInt(0))
            assertEquals(if (id == a) 105 else 70, local.getJSONArray("kmWishlist").getJSONObject(0).getInt("maxPrice"))
            assertEquals(if (id == a) 90 else 180, settings.getInt("loopIntervalSec"))
            assertEquals(if (id == a) 8 else 6, settings.getInt("autoSellMaxListings"))
            assertEquals(id == b, settings.getBoolean("masterEnabled"))
            assertEquals(id == b, settings.getBoolean("wishlistAutoBuyEnabled"))
            assertFalse(settings.getBoolean("autoBuyMissingEnabled"))
            assertEquals(id == a, settings.getBoolean("renaissanceFocusEnabled"))
            if (id == a) assertEquals(9, settings.getJSONObject("renaissanceTargets").getInt("R"))
            else assertEquals("[\"C\",\"U\"]", settings.getJSONArray("autoRecycleRarities").toString())
        }
    }

    @Test
    fun pausedLegacyProfileRequiresFreshMatchingSessionBeforeAcceptingV3Data() {
        val root = legacyFolder()
        val store = AccountStore(root)
        val bridge = ChromeBridge(store, nowProvider = { pausedAt + 500 })
        fun snapshot(user: String, startedAt: Long) = JSONObject("""{
            "kmAndroidSessionCheck":{"result":"verified","startedAt":$startedAt},
            "kmDashboard":{"authenticated":true,"me":{"id":"$user","marketLimits":{"listings":2}},
              "sounds":{"owned":0,"total":10,"notes":3}},
            "kmOwnedIds":[23],"kmOwnedCounts":{"23":4}
        }""")
        try {
            store.updatePrefs { it.copy(selectedAccountId = b) }
            store.patchLocalSettings(b, JSONObject().put("masterEnabled", false))
            bridge.handleStorageSet(b, "local", snapshot("user-B", pausedAt - 1))
            bridge.handleStorageSet(b, "local", snapshot("user-A", pausedAt + 1))
            val paused = AccountStore(root).storageGet(b, "local", null)
            assertEquals(pausedAt, paused.getLong("kmAndroidSessionPausedAt"))
            assertEquals("user-B", paused.getJSONObject("kmDashboard").getJSONObject("me").getString("id"))
            assertEquals("[21]", paused.getJSONArray("kmOwnedIds").toString())
            assertEquals(2, paused.getJSONObject("kmOwnedCounts").getInt("21"))
            assertFalse(store.readSummaryStats(b).authenticated)
            assertNull(store.readSummaryStats(b).sounds)

            store.updatePrefs { it.copy(selectedAccountId = a) }
            bridge.handleStorageSet(b, "local", snapshot("user-B", pausedAt + 2))
            val reopened = AccountStore(root)
            val recovered = reopened.storageGet(b, "local", null)
            assertEquals(0L, recovered.getLong("kmAndroidSessionPausedAt"))
            assertFalse(recovered.has("kmAndroidSessionCheck"))
            assertEquals("[23]", recovered.getJSONArray("kmOwnedIds").toString())
            assertTrue(reopened.readSummaryStats(b).authenticated)
            assertFalse(reopened.readSummaryStats(b).masterEnabled)
            assertEquals(SoundCollection(0, 10, 3), reopened.readSummaryStats(b).sounds)
            assertEquals(2, reopened.readSummaryStats(b).marketMax)
            assertEquals(a, reopened.getPrefs().selectedAccountId)
            assertEquals("Alpha", reopened.readSummaryStats(a).pseudo)
            assertNull(reopened.readSummaryStats(a).sounds)
            assertTrue(reopened.readSummaryStats(a).masterEnabled)
        } finally {
            bridge.dispose()
        }
    }

    @Test
    fun lateLegacyBootstrapCannotOverridePersistedReconnectPause() {
        // 1.3.4 checked the pause only before /me/bootstrap. A response arriving after
        // a WebView sign-out could write authenticated=true while keeping the pause.
        val store = AccountStore(legacyFolder(lateBootstrap = true))
        store.patchLocalSettings(a, JSONObject().put("masterEnabled", false))
        val bridge = ChromeBridge(store, nowProvider = { pausedAt + 500 })
        try {
            assertNull(bridge.tickSchedulerWithHandle())
            assertFalse(store.readSummaryStats(b).authenticated)
            assertFalse(bridge.handleStorageGet(b, "local", "kmDashboard").getJSONObject("kmDashboard").getBoolean("authenticated"))
            assertTrue(store.readSummaryStats(b).masterEnabled)
            NativeKyaraPlanner.syncBootstrapSnapshot(store, b, JSONObject("""{"me":{"id":"user-B","chakra":999}}"""), pausedAt + 501)
            assertNull(bridge.tickSchedulerWithHandle())
            assertEquals(222, store.readSummaryStats(b).chakra)
        } finally {
            bridge.dispose()
        }
    }
}
