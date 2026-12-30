package com.kyaramanager.mobile

import com.kyaramanager.mobile.core.AccountMode
import com.kyaramanager.mobile.core.AccountStore
import com.kyaramanager.mobile.core.BoosterWait
import com.kyaramanager.mobile.service.NativeBoosterPolicy
import com.kyaramanager.mobile.service.NativeKyaraEngine
import com.kyaramanager.mobile.service.NativeKyaraPlanner
import com.kyaramanager.mobile.webview.MobileSharedHub
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Protocol
import okhttp3.Response
import okhttp3.ResponseBody.Companion.toResponseBody
import okio.Buffer
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

class NativeBoosterSelectionTest {
    @get:Rule val temp = TemporaryFolder()
    private val now = 1_800_000_000_000L
    private val account = "acc-1"
    private val store by lazy { AccountStore(temp.newFolder("profiles")) }
    private val settings = JSONObject("""{
        "masterEnabled":true, "autoBoosterEnabled":true, "autoOpenMode":"custom",
        "autoOpenCustomPackId":"shonen", "autoOpenDailyPack":true, "autoOpenUseBonusPacks":true,
        "autoOpenPitySniper":true, "autoOpenGoldenSniper":false,
        "autoClaimMissionsEnabled":false, "autoClaimAdventEnabled":false, "autoRecycleEnabled":false
    }""")
    private val me = JSONObject("""{"id":"profile-A","freePacks":10,"freePacksMax":10,"pity":239,"goldenIn":4}""")
    private val limits = JSONObject("""{"daily":{"left":1,"perDay":1}}""")
    private val bootstrap = JSONObject().put("me", me).put("packs", JSONObject().put("limits", limits))
    private fun pack(id: String, name: String) = JSONObject("""{
        "packId":"$id","name":"$name","usesFreePacks":true,"chakraPrice":150,"grantOnly":false,
        "costKnown":true,"quotaKnown":true,"limited":false,"canOpenNow":true,"openableFreeCount":10
    }""")
    private val selected = pack("shonen", "Shōnen Mix")
    private val alternative = pack("cyber", "Cyberpunk")
    private val daily = pack("daily", "Daily").put("usesFreePacks", false).put("chakraPrice", 0)
        .put("limited", true).put("dailyLeft", 1).put("goldenEligible", false).put("openableFreeCount", 1)
    private val boosters = JSONObject().put("observedAt", now).put("accountId", "profile-A")
        .put("pityKnown", true).put("goldenKnown", true)
        .put("all", JSONArray().put(selected).put(daily).put(alternative))
        .put("recommendedEv", alternative).put("recommendedNew", selected)
        .put("recommendedPity", daily).put("recommendedGolden", alternative)
    private val dashboard = JSONObject().put("authenticated", true).put("me", me).put("boosters", boosters)
    private fun plan(dailyOnly: Boolean = false) =
        NativeKyaraPlanner.selectNativeBoosterPlan(bootstrap, dashboard, settings, dailyOnly, now)
    private fun waiting() = NativeBoosterPolicy.strict(bootstrap, dashboard, settings, now).wait
    private fun seed() {
        store.storageSet(account, "local", JSONObject().put("settings", settings).put("kmDashboard", dashboard)
            .put("kmNativeAuth", JSONObject().put("token", "synthetic-only")))
    }

    @Test
    fun exactTargetNeverSpendsProtectedMythicOnAnotherPackOrInsideBatch() {
        assertNull(plan(true))
        assertEquals(10, plan()?.count)
        me.put("pity", 248)
        assertEquals(1, plan()?.count)
        me.put("pity", 249)
        assertNull(plan())
        assertNull(plan(true))
        assertEquals(BoosterWait.MYTHIC, waiting())
        boosters.remove("recommendedPity")
        assertEquals(BoosterWait.MYTHIC, waiting())
        boosters.put("recommendedPity", alternative)
        assertEquals(BoosterWait.MYTHIC, waiting())
        settings.put("autoOpenCustomPackId", "cyber")
        assertEquals("cyber", plan()?.packId)
        assertEquals(1, plan()?.count)
        settings.put("autoOpenCustomPackId", "daily")
        assertNull(plan(true))
        boosters.put("recommendedPity", daily)
        assertEquals("daily", plan(true)?.packId)
        assertNull(plan())
        settings.put("autoOpenUseBonusPacks", false)
        assertEquals(BoosterWait.DAILY, waiting())
        assertNull(plan(true))
    }

    @Test
    fun exactGoldenAndManualChangesToProtectionNeverSubstitute() {
        settings.put("autoOpenGoldenSniper", true)
        assertEquals(3, plan()?.count)
        me.put("goldenIn", 1)
        assertNull(plan())
        assertEquals(BoosterWait.GOLDEN, waiting())
        settings.put("autoOpenCustomPackId", "cyber")
        assertEquals(1, plan()?.count)
        me.put("pity", 249)
        assertEquals(BoosterWait.MYTHIC, waiting())
        settings.put("autoOpenPitySniper", false)
        assertEquals("cyber", plan()?.packId)
        boosters.put("goldenKnown", false)
        assertEquals(BoosterWait.UNKNOWN, waiting())
    }

    @Test
    fun strictAvailabilityRequiresKnownCostsFreshIdentityAndActualRemainingQuota() {
        for (field in listOf("costKnown", "quotaKnown", "usesFreePacks", "grantOnly", "limited", "chakraPrice")) {
            val value = selected.remove(field)
            assertEquals(field, BoosterWait.UNKNOWN, waiting())
            selected.put(field, value)
        }
        selected.put("limited", true).put("dailyLeft", 3)
        assertEquals(BoosterWait.UNKNOWN, waiting())
        limits.put("shonen", JSONObject().put("perDay", 5))
        assertEquals(BoosterWait.UNKNOWN, waiting())
        val limit = limits.getJSONObject("shonen")
        limit.put("left", 0)
        assertEquals(BoosterWait.EXHAUSTED, waiting())
        limit.put("left", 1.5)
        assertEquals(BoosterWait.UNKNOWN, waiting())
        limit.put("left", 2)
        assertEquals(2, plan()?.count)
        selected.put("canOpenNow", false)
        assertEquals(BoosterWait.UNAVAILABLE, waiting())
        selected.put("canOpenNow", true)
        boosters.put("accountId", "wrong")
        assertEquals(BoosterWait.STALE, waiting())
        boosters.put("accountId", "profile-A").put("observedAt", now - 120_001L)
        assertEquals(BoosterWait.STALE, waiting())
        boosters.put("observedAt", now + 1)
        assertEquals(BoosterWait.STALE, waiting())
        boosters.put("observedAt", now)
        selected.put("schedule", JSONObject("""{"start":"2020-01-01T00:00:00Z","end":"2020-01-02T00:00:00Z"}"""))
        assertEquals(BoosterWait.UNAVAILABLE, waiting())
        selected.remove("schedule")
        boosters.getJSONArray("all").put(selected)
        assertEquals(BoosterWait.MISSING, waiting())
    }

    @Test
    fun stockReserveBatchAndBonusAreIndependentOfTheRecommendation() {
        me.put("freePacks", 3)
        settings.put("autoBoosterReserveFree", 3)
        assertEquals(BoosterWait.RESERVE, waiting())
        settings.put("autoBoosterReserveFree", 1).put("autoOpenMinBatch", 3)
        assertEquals(BoosterWait.BATCH, waiting())
        settings.put("autoOpenMinBatch", 1)
        assertEquals(2, plan()?.count)
        selected.put("grantOnly", true).put("usesFreePacks", false)
        assertEquals(BoosterWait.EXHAUSTED, waiting())
        me.put("grants", JSONObject().put("shonen", 2))
        assertEquals(2, plan()?.count)
        settings.put("autoOpenUseBonusPacks", false)
        assertEquals(BoosterWait.BONUS, waiting())
    }

    @Test
    fun selectorKeepsProfileAndEvStrategyAcrossRestartsWithoutRefreshingStaleCatalog() {
        settings.put("autoOpenDailyPack", false)
        seed()
        val second = store.createAccount("Other").id
        store.setBoosterSelection(second, "cyber")
        store.updatePrefs { it.copy(selectedAccountId = account) }
        fun read() = store.readBoosterSelection(account, now)
        assertEquals(listOf("shonen", "daily", "cyber"), read().packs.map { it.id })
        store.patchLocalSettings(account, JSONObject().put("autoBoosterStrategy", "ev"))
        assertEquals("shonen", read().packId)
        store.setBoosterSelection(account, null)
        assertFalse(read().custom)
        assertEquals("Cyberpunk", read().automatic?.name)
        store.patchLocalSettings(account, JSONObject().put("autoBoosterStrategy", "new"))
        assertEquals("Shōnen Mix", read().automatic?.name)
        store.setBoosterSelection(account, "")
        assertEquals(BoosterWait.EMPTY, read().waiting)
        store.setBoosterSelection(account, "gone")
        assertEquals(BoosterWait.MISSING, read().waiting)
        store.setBoosterSelection(account, "shonen")
        val reopened = AccountStore(store.rootDir)
        assertEquals("shonen", reopened.readBoosterSelection(account, now).packId)
        assertEquals("cyber", reopened.readBoosterSelection(second, now).packId)
        NativeKyaraPlanner.syncBootstrapSnapshot(reopened, account, bootstrap, now + 150_000L)
        assertEquals(BoosterWait.STALE, reopened.readBoosterSelection(account, now + 150_000L).waiting)
        reopened.patchLocalSettings(account, JSONObject().put("masterEnabled", false))
        assertEquals(BoosterWait.PAUSED, reopened.readBoosterSelection(account, now).waiting)
    }

    @Test
    fun migrationKeepsExplicitTargetsAndBlocksAmbiguousModesAndIds() {
        for (raw in listOf(
            """{"autoOpenMode":"custom"}""", """{"autoOpenCustomPackId":"shonen"}""",
            """{"autoOpenMode":"unknown","autoOpenCustomPackId":"shonen"}""",
            """{"autoOpenMode":"strict","autoOpenCustomPackId":" shonen "}""",
            """{"autoOpenMode":"custom","autoOpenCustomPackId":5}"""
        )) {
            val imported = store.importExtensionMigration(account, """{"settings":$raw}""")
            assertTrue(imported.ok)
            val read = AccountStore(store.rootDir).readBoosterSelection(account, now)
            assertTrue(read.custom)
            assertNull(read.packId)
        }
        store.importExtensionMigration(account, """{"settings":{"autoOpenMode":"strict","autoOpenCustomPackId":"shonen"}}""")
        assertEquals("shonen", AccountStore(store.rootDir).readBoosterSelection(account, now).packId)
        store.importExtensionMigration(account, """{"settings":{"autoBoosterStrategy":"ev"}}""")
        assertFalse(AccountStore(store.rootDir).readBoosterSelection(account, now).custom)
    }

    @Test
    fun queuedRecommendationGuardSurvivesOnlyUnrelatedProfileChanges() {
        seed()
        val second = store.createAccount("Other").id
        val stillCurrent = store.pilotGuard(account)
        store.setBoosterSelection(second, "cyber")
        assertTrue(stillCurrent())
        store.setBoosterSelection(account, null)
        store.setBoosterSelection(account, "shonen")
        assertFalse(stillCurrent())
        val afterResume = store.pilotGuard(account)
        store.updatePrefs { it.copy(selectedAccountId = account) }
        store.updatePrefs { it.copy(selectedAccountId = second) }
        assertFalse(afterResume())
    }

    private val requests = mutableListOf<String>()
    private fun cycle(onRequest: (String) -> Unit = {}): JSONObject {
        seed()
        requests.clear()
        val fake = OkHttpClient.Builder().addInterceptor { chain ->
            val request = chain.request()
            val path = request.url.encodedPath
            requests += path
            onRequest(path)
            val payload = if (path == "/api/me/bootstrap") bootstrap.toString() else {
                val body = Buffer()
                request.body!!.writeTo(body)
                val data = JSONObject(body.readUtf8())
                assertEquals(0, data.getInt("maxChakra"))
                if (path.endsWith("open-many")) {
                    val results = JSONArray()
                    repeat(data.getInt("count")) { results.put(JSONObject()) }
                    JSONObject().put("results", results).toString()
                } else """{"cards":[]}"""
            }
            Response.Builder().request(request).protocol(Protocol.HTTP_1_1).code(200).message("OK")
                .body(payload.toResponseBody("application/json".toMediaType())).build()
        }.build()
        return NativeKyaraEngine(store, MobileSharedHub(), nowProvider = { now }, httpClient = fake).runCycle(account)
    }

    @Test
    fun nativeCycleUsesExactlyOneAuthorizedPathAndNeverFallsThroughDaily() {
        for ((target, endpoint) in listOf(
            "daily" to "/api/packs/daily/open", "shonen" to "/api/packs/shonen/open-many", "" to null, "gone" to null
        )) {
            settings.put("autoOpenCustomPackId", target)
            val result = cycle()
            assertTrue(result.toString(), result.getBoolean("ok"))
            assertEquals(listOfNotNull(endpoint), requests.filter { it.startsWith("/api/packs/") })
        }
        settings.put("autoOpenCustomPackId", "shonen")
        me.put("pity", 248)
        cycle()
        assertEquals(listOf("/api/packs/shonen/open"), requests.filter { it.startsWith("/api/packs/") })
        me.put("pity", 249)
        cycle()
        assertEquals(listOf("/api/me/bootstrap"), requests)
        assertEquals(BoosterWait.MYTHIC, store.readBoosterSelection(account, now).waiting)
    }

    @Test
    fun changingAccountModeOrTargetInFlightStopsOldWorkEvenAfterRoundTrip() {
        val secondary = store.createAccount("Other").id
        store.updatePrefs { it.copy(selectedAccountId = account) }
        val interruptions: List<() -> Unit> = listOf(
            {
                store.updatePrefs { it.copy(selectedAccountId = secondary) }
                store.updatePrefs { it.copy(selectedAccountId = account) }
            },
            {
                store.updateAccount(account, mode = AccountMode.MANUAL)
                store.updateAccount(account, mode = AccountMode.SILENT)
            },
            {
                store.setBoosterSelection(account, null)
                store.setBoosterSelection(account, "shonen")
            },
            {
                store.patchLocalSettings(account, JSONObject().put("masterEnabled", false))
                store.patchLocalSettings(account, JSONObject().put("masterEnabled", true))
            }
        )
        for (change in interruptions) {
            assertEquals("interrupted", cycle { change() }.optString("reason"))
            assertEquals(listOf("/api/me/bootstrap"), requests)
        }
        settings.put("autoOpenCustomPackId", "daily")
        val result = cycle { path -> if (path.contains("/packs/")) store.setBoosterSelection(account, "shonen") }
        assertEquals("interrupted", result.getString("reason"))
        assertEquals(listOf("/api/me/bootstrap", "/api/packs/daily/open"), requests)
    }
}
