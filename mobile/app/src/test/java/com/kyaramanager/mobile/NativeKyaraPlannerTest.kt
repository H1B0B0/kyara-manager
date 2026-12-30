package com.kyaramanager.mobile

import com.kyaramanager.mobile.service.NativeKyaraPlanner
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class NativeKyaraPlannerTest {
    @Test
    fun preservesDailyPackUnlessReserveUseAndDailyOpeningAreAllowed() {
        val bootstrap = JSONObject()
            .put("me", JSONObject().put("freePacks", 0).put("grants", JSONObject().put("daily", 1)))
            .put("packs", JSONObject().put("limits", JSONObject().put("daily", JSONObject().put("left", 1))))
        val cachedDashboard = JSONObject().put("boosters", JSONObject()
            .put("all", JSONArray().put(JSONObject()
                .put("packId", "daily").put("canOpenNow", true).put("autoOpenableFreeCount", 1))))

        for (settings in listOf(
            JSONObject(),
            JSONObject().put("autoOpenUseBonusPacks", false).put("autoOpenDailyPack", true),
            JSONObject().put("autoOpenUseBonusPacks", true).put("autoOpenDailyPack", false)
        )) {
            assertNull(NativeKyaraPlanner.selectNativeBoosterPlan(bootstrap, cachedDashboard, settings, dailyOnly = true))
        }

        val allowed = JSONObject().put("autoOpenUseBonusPacks", true).put("autoOpenDailyPack", true)
        val plan = NativeKyaraPlanner.selectNativeBoosterPlan(bootstrap, cachedDashboard, allowed, dailyOnly = true)
        assertEquals("daily", plan?.packId)
        assertEquals(1, plan?.count)
    }

    @Test
    fun staleCustomDailyTargetCannotBypassReserveProtection() {
        val bootstrap = JSONObject().put("me", JSONObject().put("freePacks", 10))
        val daily = JSONObject().put("packId", "daily").put("canOpenNow", true).put("openableFreeCount", 1)
        val cachedDashboard = JSONObject().put("boosters", JSONObject().put("all", JSONArray().put(daily)))
        val settings = JSONObject().put("autoOpenUseBonusPacks", false)
            .put("autoOpenMode", "custom").put("autoOpenCustomPackId", "daily")

        assertNull(NativeKyaraPlanner.selectNativeBoosterPlan(bootstrap, cachedDashboard, settings, dailyOnly = false))
    }

    @Test
    fun keepsOpeningRegularFreePacksWhenAnOlderCacheRanksDailyFirst() {
        val bootstrap = JSONObject().put("me", JSONObject()
            .put("freePacks", 5).put("bonusPacks", 7).put("grants", JSONObject().put("daily", 1)))
        val daily = JSONObject().put("packId", "daily").put("canOpenNow", true)
        val standard = JSONObject().put("packId", "standard").put("usesFreePacks", true)
        val cachedDashboard = JSONObject().put("boosters", JSONObject()
            .put("all", JSONArray().put(daily).put(standard))
            .put("recommendedNew", daily).put("recommendedEv", daily).put("recommendedRenaissance", daily))
        val settings = JSONObject().put("autoOpenUseBonusPacks", false).put("autoBoosterReserveFree", 2)

        for (mode in listOf("recommended_new", "recommended_ev", "renaissance")) {
            settings.put("autoOpenMode", mode).put("renaissanceFocusEnabled", mode == "renaissance")
            val plan = NativeKyaraPlanner.selectNativeBoosterPlan(bootstrap, cachedDashboard, settings, dailyOnly = false)
            assertEquals("standard", plan?.packId)
            assertEquals(3, plan?.count)
        }
    }

    @Test
    fun neverLetsFallbackOrLegacyCustomTargetSpendProtectedMythic() {
        fun pack(id: String) = JSONObject().put("packId", id).put("usesFreePacks", id != "daily")
        val daily = pack("daily")
        val standard = pack("standard")
        val alt = pack("alt")
        val boosters = JSONObject().put("all", JSONArray().put(daily).put(standard).put(alt))
            .put("recommendedPity", daily).put("isPityNear", true)
        val dash = JSONObject().put("boosters", boosters)
        val me = JSONObject().put("freePacks", 3)
        val bootstrap = JSONObject().put("me", me)
        val settings = JSONObject().put("autoOpenUseBonusPacks", false)
        fun select() = NativeKyaraPlanner.selectNativeBoosterPlan(bootstrap, dash, settings, dailyOnly = false)

        for ((pity, count) in listOf(239 to 3, 247 to 2, 248 to 1, 249 to null, 250 to null)) {
            me.put("pity", pity)
            assertEquals("pity $pity", count, select()?.count)
            if (count != null) assertEquals("standard", select()?.packId)
        }
        me.remove("pity")
        assertNull(select())
        me.put("pity", 249)
        settings.put("autoOpenMode", "custom").put("autoOpenCustomPackId", "alt")
        assertNull(select()) // A custom target cannot override the protected Daily mythic.
        settings.put("autoOpenCustomPackId", "daily")
        assertNull(select())

        settings.remove("autoOpenMode")
        settings.remove("autoOpenCustomPackId")
        boosters.remove("recommendedPity")
        assertNull(select())
        me.put("pity", 248)
        assertEquals(1, select()?.count)
        boosters.put("recommendedPity", JSONObject().put("packId", "  "))
        me.put("pity", 249)
        assertNull(select())
        assertEquals(false, NativeKyaraPlanner.shouldReserveMythic(dash, settings))

        boosters.put("recommendedPity", alt)
        assertEquals("alt", select()?.packId)
        assertEquals(1, select()?.count)
    }

    @Test
    fun rejectsOldRecycleVerdictsAboveCurrentNetProceedsCap() {
        val collection = JSONArray()
        for (id in 1..4) {
            collection.put(JSONObject().put("characterId", id).put("qty", 2))
        }
        val cachedDashboard = JSONObject().put(
            "duplicates",
            JSONArray()
                .put(cachedUncommon(1, JSONObject().put("netProceeds", 3).put("netGainOverRecycle", 2)))
                .put(cachedUncommon(2, JSONObject().put("netProceeds", 2)))
                .put(cachedUncommon(3, JSONObject().put("netGainOverRecycle", 2)))
                .put(cachedUncommon(4, JSONObject().put("netProceeds", 3).put("recycleSaleNet", 2)))
        )
        val settings = JSONObject()
            .put("autoRecycleMaxNetByRarity", JSONObject().put("U", 2))
            .put("autoSellTurboLiquidity", true)
            .put("autoSellTurboMaxNetProfit", 4)

        val candidates = NativeKyaraPlanner.selectSafeRecycleCandidates(
            collection, JSONArray(), cachedDashboard, emptySet(), settings
        )

        assertEquals(listOf(2, 4), candidates.map { it.characterId })
    }

    private fun cachedUncommon(id: Int, fees: JSONObject): JSONObject = JSONObject()
        .put("characterId", id)
        .put("rarity", "U")
        .put("verdict", "RECYCLER")
        .put("fees", fees)
}
