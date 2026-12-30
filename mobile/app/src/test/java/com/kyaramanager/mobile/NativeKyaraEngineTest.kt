package com.kyaramanager.mobile

import com.kyaramanager.mobile.core.AccountStore
import com.kyaramanager.mobile.service.NativeKyaraEngine
import com.kyaramanager.mobile.service.NativeKyaraPlanner
import com.kyaramanager.mobile.webview.BridgeWebViewHooks
import com.kyaramanager.mobile.webview.ChromeBridge
import com.kyaramanager.mobile.webview.MobileSharedHub
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Protocol
import okhttp3.Response
import okhttp3.ResponseBody.Companion.toResponseBody
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.util.concurrent.CompletableFuture

class NativeKyaraEngineTest {
    @get:Rule
    val tempFolder = TemporaryFolder()

    @Test
    fun selectsDailyAndRecommendedOrSniperBoosterPlanRespectingReserveAndMinBatch() {
        val bootstrap = JSONObject()
            .put(
                "packs",
                JSONObject().put(
                    "limits",
                    JSONObject().put("daily", JSONObject().put("used", 0).put("perDay", 1).put("left", 1))
                )
            )
            .put(
                "me",
                JSONObject()
                    .put("freePacks", 4)
                    .put("freePacksMax", 10)
                    .put("pity", 249)
                    .put("goldenIn", 1)
                    .put("grants", JSONObject().put("bonus-pack", 2))
            )
        val cachedDash = JSONObject().put(
            "boosters",
            JSONObject()
                .put(
                    "all",
                    JSONArray()
                        .put(JSONObject().put("packId", "daily").put("name", "Pack du jour").put("canOpenNow", true))
                        .put(JSONObject().put("packId", "standard").put("name", "Standard").put("usesFreePacks", true))
                        .put(JSONObject().put("packId", "prestige").put("name", "Prestige").put("usesFreePacks", true))
                )
                .put("recommendedGolden", JSONObject().put("packId", "prestige").put("name", "Prestige").put("usesFreePacks", true))
                .put("recommendedPity", JSONObject().put("packId", "prestige").put("name", "Prestige").put("usesFreePacks", true))
        )
        val settings = JSONObject()
            .put("autoOpenUseBonusPacks", true)
            .put("autoBoosterReserveFree", 1)
            .put("autoOpenMinBatch", 5)

        // Daily must not spend a guaranteed draw reserved for a different pack.
        assertNull(NativeKyaraEngine.selectNativeBoosterPlan(bootstrap, cachedDash, settings, dailyOnly = true))
        bootstrap.getJSONObject("me").put("pity", 239)
        val daily = NativeKyaraEngine.selectNativeBoosterPlan(bootstrap, cachedDash, settings, dailyOnly = true)
        assertNotNull(daily)
        assertEquals("daily", daily?.packId)
        assertEquals(1, daily?.count)

        // When daily limit left == 0, daily pack must return null even if stale cache says canOpenNow
        bootstrap.getJSONObject("packs").getJSONObject("limits").getJSONObject("daily").put("left", 0)
        assertNull(NativeKyaraEngine.selectNativeBoosterPlan(bootstrap, cachedDash, settings, dailyOnly = true))

        bootstrap.getJSONObject("me").put("pity", 249)
        // Pity 249 forces exact 1 sniper pull on recommendedPity even though freePacks (4) < minBatch (5)
        val sniper = NativeKyaraEngine.selectNativeBoosterPlan(bootstrap, cachedDash, settings, dailyOnly = false)
        assertNotNull(sniper)
        assertEquals("prestige", sniper?.packId)
        assertEquals(1, sniper?.count)

        // With reserve exceeding freePacks and no sniper/full gauge, returns null
        val highReserveSettings = JSONObject().put("autoBoosterReserveFree", 5).put("autoOpenMinBatch", 1)
        bootstrap.getJSONObject("me").put("pity", 10).put("goldenIn", 5)
        assertNull(NativeKyaraEngine.selectNativeBoosterPlan(bootstrap, cachedDash, highReserveSettings, dailyOnly = false))
    }

    @Test
    fun reservesGuaranteedMythicAndNotifiesOncePerAccountUntilFreshCounterResets() {
        val dir = tempFolder.newFolder("mythic-reserve")
        var store = AccountStore(dir)
        val accounts = mapOf("a" to "acc-1", "b" to store.createAccount("B").id, "preview" to store.createAccount("Sim").id)
        fun seed(account: String, dryRun: Boolean = false) {
            val daily = JSONObject().put("packId", "daily").put("canOpenNow", true)
            val standard = JSONObject().put("packId", "standard").put("usesFreePacks", true)
            store.storageSet(accounts.getValue(account), "local", JSONObject()
                .put("kmNativeAuth", JSONObject().put("token", "synthetic-only"))
                .put("settings", JSONObject()
                    .put("masterEnabled", true)
                    .put("autoOpenUseBonusPacks", false)
                    .put("autoClaimMissionsEnabled", false)
                    .put("autoClaimAdventEnabled", false)
                    .put("autoRecycleEnabled", false)
                    .put("dryRun", dryRun))
                .put("kmDashboard", JSONObject().put("boosters", JSONObject()
                    .put("all", JSONArray().put(daily).put(standard))
                    .put("recommendedPity", daily)
                    .put("isPityNear", true))))
        }
        seed("a")
        seed("b")
        seed("preview", dryRun = true)

        var pity: Int? = 249
        var simulateOpenFailure = false
        val paths = mutableListOf<String>()
        val offered = mutableListOf<String>()
        var canNotify = false
        val client = OkHttpClient.Builder().addInterceptor { chain ->
            val request = chain.request()
            val path = request.url.encodedPath
            paths.add(path)
            var statusCode = 200
            val json = when (path) {
                "/api/me/bootstrap" -> JSONObject().put("me", JSONObject()
                    .put("id", "synthetic-mythic-profile").put("freePacks", 3).put("freePacksMax", 10).apply { pity?.let { put("pity", it) } })
                "/api/packs/standard/open" -> {
                    assertEquals(248, pity)
                    if (simulateOpenFailure) {
                        statusCode = 500
                        JSONObject()
                    } else {
                        pity = 249
                        JSONObject().put("cards", JSONArray())
                    }
                }
                else -> error("Unexpected request: $path")
            }
            Response.Builder().request(request).protocol(Protocol.HTTP_1_1).code(statusCode).message("Test response")
                .body(json.toString().toResponseBody("application/json".toMediaType())).build()
        }.build()
        fun cycle(account: String, expectSuccess: Boolean = true) {
            // Recreate the engine each time to ensure deduplication survives engine restarts.
            val result = NativeKyaraEngine(store, MobileSharedHub(), httpClient = client, onMythicWaiting = {
                offered.add(accounts.entries.single { entry -> entry.value == it }.key)
                canNotify
            }).runCycle(accounts.getValue(account))
            assertEquals(result.toString(), expectSuccess, result.optBoolean("ok"))
        }

        cycle("a") // Permission disabled: don't consume the notification.
        canNotify = true
        cycle("a")
        store = AccountStore(dir)
        cycle("a")
        cycle("b")
        cycle("preview")
        assertEquals(listOf("a", "a", "b"), offered)
        assertTrue(paths.all { it == "/api/me/bootstrap" })

        pity = null // A missing counter cannot send an alert or clear the dedupe marker.
        cycle("a")
        pity = 249
        cycle("a")
        assertEquals(listOf("a", "a", "b"), offered)

        pity = 248 // One safe approach draw; never the three-pack fallback.
        simulateOpenFailure = true
        cycle("a", expectSuccess = false)
        assertEquals(listOf("a", "a", "b"), offered)
        simulateOpenFailure = false
        cycle("a")
        assertEquals(2, paths.count { it == "/api/packs/standard/open" })
        assertEquals(listOf("a", "a", "b", "a"), offered)
        cycle("a")
        assertEquals(listOf("a", "a", "b", "a"), offered)
    }

    @Test
    fun nativePackBatchLogsRecordsSeparatelyFromCharacterPulls() {
        val store = AccountStore(tempFolder.newFolder("native-records"))
        val account = "acc-1"
        store.storageSet(account, "local", JSONObject("""{
            "kmNativeAuth":{"token":"synthetic-only"},
            "settings":{"masterEnabled":true,"autoClaimMissionsEnabled":false,"autoClaimAdventEnabled":false,"autoRecycleEnabled":false},
            "kmDashboard":{"boosters":{"all":[{"packId":"all","usesFreePacks":true}]}}
        }"""))
        val client = OkHttpClient.Builder().addInterceptor { chain ->
            val request = chain.request()
            val payload = when (request.url.encodedPath) {
                "/api/me/bootstrap" -> """{"me":{"id":"primary","freePacks":3,"pity":2}}"""
                "/api/packs/all/open-many" -> """{"results":[
                    {"cards":[{"id":42,"name":"Card","rarity":"R","isNew":true}],
                     "sound":{"sound":{"id":42,"title":"Track A","artist":"Artist","rarity":"L"},"isNew":true,"notes":0}},
                    {"sound":{"sound":{"id":43,"title":"Track B","artist":"","rarity":"L"},"isNew":false,"notes":3}},
                    {"sound":{"sound":{"id":44,"title":"Malformed","artist":"X","rarity":"R"},"isNew":false,"notes":1.5}}
                ]}"""
                else -> error("Unexpected request")
            }
            Response.Builder().request(request).protocol(Protocol.HTTP_1_1).code(200).message("OK")
                .body(payload.toResponseBody("application/json".toMediaType())).build()
        }.build()
        val result = NativeKyaraEngine(store, MobileSharedHub(), httpClient = client).runCycle(account)
        assertTrue(result.toString(), result.optBoolean("ok"))
        assertEquals(3, result.getJSONObject("summary").getInt("opened"))
        assertEquals("Card", store.readPulls(account, "Primary").single().name)
        val stats = store.storageGet(account, "local", "kmCumulativeStats").getJSONObject("kmCumulativeStats")
        assertEquals(1, stats.getInt("newCardsPulledCount"))
        assertEquals(0, stats.getInt("legendariesPulledCount"))
        val text = store.readJournal(account, "Primary").single().text
        assertTrue(text.contains("♪ Track A — Artist ★"))
        assertTrue(text.contains("♪ Track B (+3 notes)"))
        assertFalse(text.contains("Malformed"))
    }

    @Test
    fun formatsAdventRewardsAccurately() {
        assertEquals(
            "Boosters bonus x5, 1x Booster doré, 30 tickets arcade",
            NativeKyaraPlanner.formatAdventGift(
                JSONObject()
                    .put("tickets", 30)
                    .put("bonusPacks", 5)
                    .put("grant", JSONObject().put("pack", "golden").put("count", 1))
            )
        )
    }

    @Test
    fun selectsSafeRecycleCandidatesExcludingPinnedAndActiveListings() {
        val collection = JSONArray()
            .put(JSONObject().put("characterId", 101).put("qty", 4))
            .put(JSONObject().put("characterId", 102).put("qty", 3))
            .put(JSONObject().put("characterId", 103).put("qty", 2))
        val activeListings = JSONArray()
            .put(JSONObject().put("characterId", 101).put("status", "active").put("qty", 1))
        val cachedDash = JSONObject().put(
            "duplicates",
            JSONArray()
                .put(JSONObject().put("characterId", 101).put("name", "Alpha").put("rarity", "C").put("canAutoRecycle", true))
                .put(JSONObject().put("characterId", 102).put("name", "Beta").put("rarity", "U").put("canAutoRecycle", true))
                .put(JSONObject().put("characterId", 103).put("name", "Gamma").put("rarity", "M").put("verdict", "VENDRE"))
        )
        val settings = JSONObject()
            .put("autoRecycleKeepCopies", 1)
            .put("autoRecycleRarities", JSONArray().put("C").put("U"))

        val candidates = NativeKyaraEngine.selectSafeRecycleCandidates(
            collection = collection,
            activeListings = activeListings,
            cachedDashboard = cachedDash,
            pinnedIds = setOf(102),
            settings = settings
        )
        assertEquals(1, candidates.size)
        assertEquals(101, candidates[0].characterId)
        assertEquals(2, candidates[0].qty) // 4 owned - 1 kept - 1 active listing = 2
    }

    @Test
    fun routesToNativeHeadlessCycleWhenWebViewHostIsDetached() {
        val store = AccountStore(tempFolder.newFolder("bridge-native"))
        store.storageSet(
            "acc-1",
            "local",
            JSONObject()
                .put("settings", JSONObject().put("masterEnabled", true))
                .put("kmDashboard", JSONObject().put("authenticated", true).put("isGuest", false))
        )
        var nativeCalls = 0
        var webViewCalls = 0
        val bridge = ChromeBridge(store, nowProvider = { 1_000_000L })
        bridge.attachHooks(object : BridgeWebViewHooks {
            override fun deliverMessageToAccount(accountId: String, role: String, reqId: String, messageJson: String): Boolean {
                webViewCalls++
                return true
            }
            override fun hasAttachedWebViewHost(): Boolean = false
            override fun runNativeHeadlessCycle(accountId: String): CompletableFuture<String?> {
                nativeCalls++
                return CompletableFuture.completedFuture("""{"ok":true,"native":true,"summary":{"opened":1}}""")
            }
            override fun ensureGamesView(accountId: String, onReady: (Boolean) -> Unit) = onReady(false)
            override fun closeGamesView(accountId: String) {}
            override fun broadcastStorageChanged(accountId: String, area: String, changesJson: String) {}
            override fun openKyaraUrl(accountId: String, url: String?) {}
            override fun openExternalUrl(url: String) {}
            override fun openCockpitTab(accountId: String) {}
            override fun notifyUser(title: String, message: String, idPrefix: String) {}
            override fun onStateDirty() {}
        })

        assertTrue(bridge.tickScheduler())
        assertEquals(1, nativeCalls)
        assertEquals(0, webViewCalls)
        assertTrue(bridge.lastCycleWasNative)

        // Verify handleSyncSiteAuth persists token & cookie
        bridge.handleSyncSiteAuth("acc-1", """{"token":"tok123","deviceId":"dev1"}""")
        val auth = store.storageGet("acc-1", "local", "kmNativeAuth").optJSONObject("kmNativeAuth")
        assertNotNull(auth)
        assertEquals("tok123", auth?.optString("token"))
        assertFalse(bridge.tickScheduler()) // Already ticked cleanly within interval
        bridge.dispose()
    }
}
