package com.kyaramanager.mobile

import com.kyaramanager.mobile.service.NativeKyaraPlanner
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Test

class NativeKyaraPlannerTest {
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
