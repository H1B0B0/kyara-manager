package com.kyaramanager.mobile

import com.kyaramanager.mobile.core.AccountSnapshotReader
import com.kyaramanager.mobile.core.AccountStore
import com.kyaramanager.mobile.core.AutoTradeStore
import com.kyaramanager.mobile.service.NativeAutoTrader
import com.kyaramanager.mobile.service.NativeKyaraEngine
import com.kyaramanager.mobile.service.NativeKyaraPlanner
import com.kyaramanager.mobile.webview.ChromeBridge
import com.kyaramanager.mobile.webview.CockpitWebViewHelper
import com.kyaramanager.mobile.webview.MobileSharedHub
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Protocol
import okhttp3.Response
import okhttp3.ResponseBody.Companion.toResponseBody
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

class NativeV3SafetyTest {
    @get:Rule val temp = TemporaryFolder()
    private val account = "acc-1"
    private val store by lazy { AccountStore(temp.newFolder("profiles")) }
    private val settings = JSONObject("""{
        "masterEnabled":true, "autoBoosterEnabled":false, "autoClaimMissionsEnabled":false,
        "autoClaimAdventEnabled":false, "autoRecycleEnabled":true, "autoRecycleRarities":["C"]
    }""")
    private val dashboard = JSONObject("""{
        "authenticated":true, "me":{"id":"primary"},
        "duplicates":[{"characterId":42,"rarity":"C","canAutoRecycle":true,"verdict":"RECYCLER"}]
    }""")
    private val paths = mutableListOf<String>()
    private val bootstrap = """{"me":{"id":"primary"},"progress":{"claimable":1}}"""

    private fun cycle(respond: (String) -> String): JSONObject {
        store.storageSet(account, "local", JSONObject()
            .put("settings", settings)
            .put("kmDashboard", dashboard)
            .put("kmNativeAuth", JSONObject().put("token", "synthetic-only")))
        val client = OkHttpClient.Builder().addInterceptor { chain ->
            val request = chain.request()
            val path = request.url.encodedPath
            paths += path
            val payload = respond(path)
            Response.Builder().request(request).protocol(Protocol.HTTP_1_1).code(200).message("OK")
                .body(payload.toResponseBody("application/json".toMediaType())).build()
        }.build()
        return NativeKyaraEngine(store, MobileSharedHub(), httpClient = client).runCycle(account)
    }

    @Test
    fun pauseEvenIfImmediatelyResumedInvalidatesEarlierResponse() {
        settings.put("autoClaimMissionsEnabled", true)
        val result = cycle {
            for (enabled in listOf(false, true)) {
                store.storageSet(account, "local", JSONObject().put("settings", settings.put("masterEnabled", enabled)))
            }
            bootstrap
        }
        assertEquals("interrupted", result.optString("reason"))
        assertEquals(listOf("/api/me/bootstrap"), paths)
    }

    @Test
    fun pauseAfterMissionStopsFurtherOperations() {
        settings.put("autoClaimMissionsEnabled", true)
        val result = cycle { path ->
            when (path) {
                "/api/me/bootstrap" -> bootstrap
                "/api/me/progress/claim" -> {
                    store.storageSet(account, "local", JSONObject().put(AccountStore.ANDROID_SESSION_PAUSED_AT, 123))
                    """{"gained":{"chakra":2}}"""
                }
                else -> error("Unexpected request $path")
            }
        }
        assertEquals("interrupted", result.optString("reason"))
        assertEquals(2, paths.size)
    }

    @Test
    fun newPinArrivingWithListingResponseBlocksRecycle() {
        val result = cycle { path ->
            when (path) {
                "/api/me/bootstrap" -> bootstrap
                "/api/me/collection" -> """[{"id":42,"quantity":3}]"""
                "/api/me/market" -> {
                    store.storageSet(account, "local", JSONObject().put("kmPinnedCards", JSONArray("[42]")))
                    """{"listings":[]}"""
                }
                else -> error("Unexpected request $path")
            }
        }
        assertEquals("interrupted", result.optString("reason"))
        assertEquals(3, paths.size)
    }

    @Test
    fun incompleteMarketResponseCannotMeanZeroListings() {
        val result = cycle { path ->
            when (path) {
                "/api/me/bootstrap" -> bootstrap
                "/api/me/collection" -> """[{"id":42,"quantity":3}]"""
                "/api/me/market" -> "{}"
                else -> error("Unexpected request $path")
            }
        }
        assertEquals(0, result.getJSONObject("summary").getInt("recycledCopies"))
        assertEquals(3, paths.size)
    }

    @Test
    fun profileMismatchDiscardsResponseBeforeReusingPreviousVerdicts() {
        val result = cycle { """{"me":{"id":"another-profile"}}""" }
        assertEquals("session_sign_in_required", result.optString("error"))
        assertEquals(listOf("/api/me/bootstrap"), paths)
        assertEquals("primary", store.storageGet(account, "local", "kmDashboard")
            .getJSONObject("kmDashboard").getJSONObject("me").getString("id"))
    }

    @Test
    fun wishlistAndRenaissanceNeverStartPurchasesInNativeBackgroundMode() {
        settings.put("autoRecycleEnabled", false).put("renaissanceFocusEnabled", true)
            .put("wishlistAutoBuyEnabled", true).put("autoBuyMissingEnabled", false).put("autoMarketEnabled", true)
        val result = cycle { bootstrap }
        assertTrue(result.getBoolean("ok"))
        assertEquals(listOf("/api/me/bootstrap"), paths)
    }

    @Test
    fun emptyCollectionClearsStaleDuplicatesButMalformedDataDoesNotReplaceGoodSnapshot() {
        fun sync(data: String) = NativeKyaraEngine.syncOwnedFromCollection(store, account, JSONArray(data))
        fun read() = store.storageGet(account, "local", listOf("kmOwnedIds", "kmOwnedCounts"))
        assertTrue(sync("""[{"id":42,"quantity":"3"},{"characterId":7},{"id":1,"count":0}]"""))
        assertEquals("[42,7]", read().getJSONArray("kmOwnedIds").toString())
        assertEquals(3, read().getJSONObject("kmOwnedCounts").getInt("42"))
        assertFalse(sync("""[{"id":42,"count":1.5}]"""))
        assertFalse(sync("""[{"id":42,"quantity":null}]"""))
        assertFalse(sync("""[{"id":42,"qty":2,"count":"1"}]"""))
        assertFalse(sync("""[{"id":42},{"characterId":42}]"""))
        assertFalse(sync("""[{"id":4294967338,"quantity":5}]"""))
        assertEquals("[42,7]", read().getJSONArray("kmOwnedIds").toString())
        assertTrue(sync("[]"))
        assertEquals(0, read().getJSONArray("kmOwnedIds").length())
        assertEquals(0, read().getJSONObject("kmOwnedCounts").length())
    }

    @Test
    fun recycleHonorsLivePermissionsLocksQuantityAndExpiration() {
        val rows = JSONArray("""[{"id":42,"quantity":8,"lockedQty":2,"recyclable":5}]""")
        val listings = JSONArray("""[
            {"characterId":42,"status":"active","qty":4,"endsAt":"1970-01-01T00:00:01Z"},
            {"character":{"id":42},"status":"pending","qty":2,"endsAt":"1970-01-01T00:00:02Z"}
        ]""")
        fun plan() = NativeKyaraPlanner.selectSafeRecycleCandidates(rows, listings, dashboard, emptySet(), settings, 1000)
        assertEquals(3, plan().single().qty)
        rows.getJSONObject(0).put("recyclable", 1)
        assertEquals(1, plan().single().qty)
        settings.put("autoRecycleRarities", JSONArray("[\"U\"]"))
        assertTrue(plan().isEmpty())
        settings.put("autoRecycleRarities", JSONArray("[\"C\"]"))
        val advice = dashboard.getJSONArray("duplicates").getJSONObject(0)
        advice.put("canAutoRecycle", false)
        assertTrue(plan().isEmpty())
        advice.put("canAutoRecycle", true).put("verdict", "VENDRE")
        assertTrue(plan().isEmpty())
        advice.put("verdict", "RECYCLER")
        advice.remove("rarity")
        assertTrue(plan().isEmpty())
    }

    @Test
    fun dailyAndGrantOnlyPacksRespectFreshLimitsAndAuthorization() {
        settings.put("autoBoosterEnabled", true)
        val state = JSONObject("""{"me":{"freePacks":10,"grants":{"daily":2,"event":2}},
            "packs":{"limits":{"daily":{"left":0},"event":{"left":1}}}}""")
        dashboard.put("boosters", JSONObject("""{"all":[{"packId":"daily","canOpenNow":true},
            {"packId":"event","grantOnly":true,"usesFreePacks":false}]}"""))
        fun plan(daily: Boolean) = NativeKyaraPlanner.selectNativeBoosterPlan(state, dashboard, settings, daily)
        assertNull(plan(false))
        settings.put("autoOpenUseBonusPacks", true)
        assertNull(plan(true))
        assertEquals(1, plan(false)?.count)
        state.getJSONObject("me").getJSONObject("grants").put("event", 0)
        assertNull(plan(false))
    }

    @Test
    fun secondaryProfileNeverInheritsDefaultCookiesOrWritesPausedOwnership() {
        val other = store.createAccount("Secondary").id
        assertTrue(store.usesDefaultWebViewProfile(account))
        assertFalse(store.usesDefaultWebViewProfile(other))
        assertTrue(store.deleteAccount(account))
        assertFalse(store.usesDefaultWebViewProfile(other))
        assertFalse(store.usesDefaultWebViewProfile(account))
        assertEquals("", CockpitWebViewHelper.readKyaraCookie(other, false, false))
        val bridge = ChromeBridge(store)
        try {
            bridge.handleSyncSiteAuth(other, """{"cookie":"untrusted","token":"synthetic"}""")
            assertFalse(store.storageGet(other, "local", "kmNativeAuth").getJSONObject("kmNativeAuth").has("cookie"))
            store.storageSet(other, "local", JSONObject().put(AccountStore.ANDROID_SESSION_PAUSED_AT, 1))
            bridge.handleStorageSet(other, "local", JSONObject("""{"kmOwnedIds":[7],"kmOwnedCounts":{"7":5}}"""))
            assertFalse(store.storageGet(other, "local", "kmOwnedIds").has("kmOwnedIds"))
        } finally {
            bridge.dispose()
        }
    }

    @Test
    fun dashboardRejectsMalformedRecordsAndCountsOnlyCurrentListings() {
        dashboard.put("sounds", JSONObject("""{"owned":1.5,"total":3,"notes":5}"""))
        dashboard.put("activeListings", JSONArray("""[{"endsAt":"2000-01-01T00:00:01Z"},{"status":"pending"},{"status":"sold"}]"""))
        dashboard.getJSONObject("me").put("marketLimits", JSONObject().put("listings", 0))
        val summary = AccountSnapshotReader.readSummaryStats(JSONObject().put("kmDashboard", dashboard))
        assertNull(summary.sounds)
        assertEquals(1, summary.marketActive)
        assertEquals(0, summary.marketMax)
    }

    @Test
    fun tradePlannerRejectsStaleSparesAndStopsWhenDisabledOnCreateResponse() {
        val secondary = store.createAccount("Secondary").id
        val trading = AutoTradeStore(temp.newFolder("trades"))
        trading.updateConfig { it.copy(enabled = true, allowGifts = false) }
        fun seed(profile: String, user: String, card: Int) {
            store.storageSet(profile, "local", JSONObject("""{
                "kmNativeAuth":{"token":"synthetic-$user"},
                "settings":{"masterEnabled":true},
                "kmDashboard":{"authenticated":true,"me":{"id":"$user","chakra":200},
                  "duplicates":[{"characterId":$card,"spare":4}]},
                "kmOwnedIds":[$card],"kmOwnedCounts":{"$card":2},
                "kmCatalogCache":{"at":10,"list":[{"id":1,"rarity":"M"},{"id":2,"rarity":"M"}]}
            }"""))
        }
        seed(account, "primary", 1)
        seed(secondary, "secondary", 2)
        val client = OkHttpClient.Builder().addInterceptor { chain ->
            val request = chain.request()
            paths += request.url.encodedPath
            trading.updateConfig { it.copy(enabled = false) }
            Response.Builder().request(request).protocol(Protocol.HTTP_1_1).code(200).message("OK")
                .body("""{"trade":{"id":"fake"}}""".toResponseBody("application/json".toMediaType())).build()
        }.build()
        val trader = NativeAutoTrader(store, trading, httpClient = client)
        store.storageSet(account, "local", JSONObject().put("kmOwnedCounts", JSONObject()))
        assertEquals(0, trader.runCycle().pendingSwaps)
        seed(account, "primary", 1)
        store.storageSet(account, "local", JSONObject().put("kmPinnedCards", JSONArray("[1]")))
        assertEquals(0, trader.runCycle().pendingSwaps)
        store.storageSet(account, "local", JSONObject().put("kmPinnedCards", JSONArray()))
        seed(secondary, "primary", 2)
        assertEquals(0, trader.runCycle().pendingSwaps)
        assertTrue(paths.isEmpty())
        seed(secondary, "secondary", 2)
        store.storageSet(secondary, "local", JSONObject().put("settings", JSONObject().put("masterEnabled", false)))
        trader.runCycle()
        assertTrue(paths.isEmpty())
        seed(secondary, "secondary", 2)
        trader.runCycle()
        assertEquals(listOf("/api/trades"), paths)
        assertTrue(trading.getHistory().isEmpty())
    }
}
