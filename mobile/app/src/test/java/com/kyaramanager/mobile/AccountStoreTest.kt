package com.kyaramanager.mobile

import com.kyaramanager.mobile.core.AccountMode
import com.kyaramanager.mobile.core.AccountStore
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

class AccountStoreTest {
    @get:Rule
    val tempFolder = TemporaryFolder()

    @Test
    fun createsDefaultPrimaryAccountWithBatterySafeDefaultsAndPersistsStorageChanges() {
        val store = AccountStore(tempFolder.newFolder("store1"))
        val accounts = store.getAccounts()
        assertEquals(1, accounts.size)
        assertEquals("acc-1", accounts.first().id)

        val prefs = store.getPrefs()
        assertFalse(prefs.backgroundServiceEnabled)
        assertTrue(prefs.batteryEcoMode)
        assertFalse(prefs.keepWakeLock)
        assertTrue(prefs.localDropAlerts)
        assertFalse(prefs.localMarketAlerts)
        assertFalse(prefs.dynamicColor)
        assertTrue(prefs.dynamicBackground)

        store.updatePrefs { it.copy(localMarketAlerts = true, dynamicColor = true, dynamicBackground = false) }
        val reloadedPrefs = AccountStore(tempFolder.root.resolve("store1")).getPrefs()
        assertTrue(reloadedPrefs.localMarketAlerts)
        assertTrue(reloadedPrefs.dynamicColor)
        assertFalse(reloadedPrefs.dynamicBackground)

        var emittedKey: String? = null
        store.addStorageListener { accountId, area, changes ->
            if (accountId == "acc-1" && area == "local" && changes.containsKey("settings")) {
                emittedKey = "settings"
            }
        }

        val payload = JSONObject().put("settings", JSONObject().put("masterEnabled", true).put("loopIntervalSec", 45))
        store.storageSet("acc-1", "local", payload)
        assertEquals("settings", emittedKey)

        // Reload fresh AccountStore instance from disk
        val reloaded = AccountStore(store.let { tempFolder.root.resolve("store1") })
        val got = reloaded.storageGet("acc-1", "local", "settings")
        assertTrue(got.getJSONObject("settings").getBoolean("masterEnabled"))
    }

    @Test
    fun supportsMultiAccountCreationIsolationAndDeletion() {
        val store = AccountStore(tempFolder.newFolder("store2"))
        assertFalse(store.deleteAccount("acc-1")) // Cannot delete sole account

        val second = store.createAccount("Alt Farm", AccountMode.HYBRID)
        assertEquals(2, store.getAccounts().size)
        assertEquals(second.id, store.getPrefs().selectedAccountId)

        store.storageSet("acc-1", "local", JSONObject().put("tag", "one"))
        store.storageSet(second.id, "local", JSONObject().put("tag", "two"))

        assertEquals("one", store.storageGet("acc-1", "local", "tag").getString("tag"))
        assertEquals("two", store.storageGet(second.id, "local", "tag").getString("tag"))

        assertTrue(store.deleteAccount(second.id))
        assertEquals(1, store.getAccounts().size)
        assertEquals("acc-1", store.getPrefs().selectedAccountId)
    }

    @Test
    fun pausingTwoPilotsKeepsTheirSettingsAndDoesNotRebroadcastRepeatedStops() {
        val store = AccountStore(tempFolder.newFolder("pilot-pause"))
        val first = store.getAccounts().single()
        val second = store.createAccount("Secondaire")
        val accounts = listOf(first, second)
        accounts.forEachIndexed { index, account ->
            store.patchLocalSettings(account.id, JSONObject().put("masterEnabled", true).put("loopIntervalSec", 45 + index * 15))
        }
        val changedAccounts = mutableListOf<String>()
        store.addStorageListener { accountId, _, changes ->
            if (changes.containsKey("settings")) changedAccounts += accountId
        }

        val pause = JSONObject().put("masterEnabled", false)
        repeat(2) { accounts.forEach { store.patchLocalSettings(it.id, pause) } }

        assertEquals(accounts.map { it.id }, changedAccounts)
        accounts.forEachIndexed { index, account ->
            val settings = store.storageGet(account.id, "local", "settings").getJSONObject("settings")
            assertFalse(settings.getBoolean("masterEnabled"))
            assertEquals(45 + index * 15, settings.getInt("loopIntervalSec"))
        }
    }

    @Test
    fun importsAndExportsExtensionMigrationJsonSafely() {
        val store = AccountStore(tempFolder.newFolder("store3"))
        val bad = store.importExtensionMigration("acc-1", "{bad")
        assertFalse(bad.ok)

        val validJson = """
            {
              "format": "km-extension-migration-v1",
              "settings": { "masterEnabled": true, "autoSellEnabled": true, "autoMarketEnabled": false },
              "pinnedCards": [101, 202, 101],
              "wishlist": [{"characterId": 303, "maxPrice": 500}]
            }
        """.trimIndent()
        val okRes = store.importExtensionMigration("acc-1", validJson)
        assertTrue(okRes.ok)
        assertEquals(2, okRes.pinnedCount)
        assertEquals(1, okRes.wishlistCount)

        // Ensure masterEnabled was stripped during import for safety
        val settings = store.storageGet("acc-1", "local", "settings").getJSONObject("settings")
        assertFalse(settings.optBoolean("masterEnabled", false))
        assertTrue(settings.getBoolean("autoSellEnabled"))

        val exported = JSONObject(store.exportAccountMigrationJson("acc-1"))
        assertEquals("km-extension-migration-v1", exported.getString("format"))
        assertNotNull(exported.getJSONArray("pinnedCards"))
    }

    @Test
    fun readsExactExtensionDashboardMetrics() {
        val store = AccountStore(tempFolder.newFolder("store4"))
        val dash = JSONObject("""
            {
              "authenticated": true,
              "isGuest": false,
              "me": { "pseudo": "Hibo", "chakra": 1420, "freePacks": 3, "freePacksMax": 10, "bonusPacks": 1, "pity": 212 },
              "activeListings": [{"id": 1}, {"id": 2}],
              "collectionStats": { "uniqueOwned": 480, "catalogSize": 6736 }
            }
        """.trimIndent())
        store.storageSet("acc-1", "local", JSONObject().put("kmDashboard", dash))

        val stats = store.readSummaryStats("acc-1")
        assertTrue(stats.authenticated)
        assertEquals("Hibo", stats.pseudo)
        assertEquals(1420, stats.chakra)
        assertEquals(3, stats.boostersCount)
        assertEquals(1, stats.bonusPacks)
        assertEquals(2, stats.marketActive)
        assertEquals(212, stats.pity)
        assertEquals(480, stats.ownedCount)
    }
}
