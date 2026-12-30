package com.kyaramanager.mobile.ui

import com.kyaramanager.mobile.core.AccountMode
import com.kyaramanager.mobile.core.AccountStore
import com.kyaramanager.mobile.core.BoosterWait
import com.kyaramanager.mobile.ui.components.BoosterControls
import com.kyaramanager.mobile.ui.components.strictWait
import com.kyaramanager.mobile.ui.components.targetName
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

/** Exercises the native picker's read/write path and the shared dashboard/cockpit tap guard. */
class BoosterControlsTest {
    @get:Rule val folder = TemporaryFolder()
    private lateinit var store: AccountStore
    private lateinit var controls: BoosterControls
    private val first = "acc-1"

    @Before
    fun setup() {
        store = AccountStore(folder.root)
        controls = BoosterControls(store)
        store.updateAccount(first, mode = AccountMode.SILENT)
        store.patchLocalSettings(first, JSONObject()
            .put("masterEnabled", true).put("autoBoosterEnabled", true)
            .put("autoOpenMode", "recommended_ev")
            .put("autoOpenUseBonusPacks", true).put("autoOpenDailyPack", false)
            .put("autoOpenPitySniper", true).put("autoOpenGoldenSniper", true)
            .put("autoBoosterReserveFree", 1).put("autoOpenMinBatch", 2))
        sync()
    }

    private fun pack(id: String, name: String) = JSONObject()
        .put("packId", id).put("name", name).put("costKnown", true).put("quotaKnown", true)
        .put("usesFreePacks", true).put("grantOnly", false).put("limited", false)
        .put("chakraPrice", 0).put("canOpenNow", true).put("openableFreeCount", 5)

    private fun sync(
        id: String = first,
        chosen: JSONObject? = pack("a", "Pack A"),
        pity: Int = 10,
        goldenIn: Int = 8,
        ageMs: Long = 0
    ) {
        val recommended = pack("b", "Pack B")
        val packs = JSONArray().put(recommended)
        if (chosen != null) packs.put(chosen)
        val snapshot = JSONObject().put("authenticated", true)
            .put("me", JSONObject().put("id", id).put("freePacks", 5).put("freePacksMax", 10)
                .put("pity", pity).put("goldenIn", goldenIn))
            .put("boosters", JSONObject().put("all", packs).put("accountId", id)
                .put("pityKnown", true).put("goldenKnown", true)
                .put("observedAt", System.currentTimeMillis() - ageMs)
                .put("recommendedEv", recommended).put("recommendedPity", recommended)
                .put("recommendedGolden", recommended))
        store.storageSet(id, "local", JSONObject().put("kmDashboard", snapshot))
    }

    private fun assertTap(expected: BoosterWait?, id: String = first) {
        val calls = mutableListOf<BoosterWait?>()
        controls.openRecommended(id, onWait = { calls.add(it) }, onOpen = { calls.add(null) })
        assertEquals(listOf(expected), calls)
    }

    @Test
    fun recommendedTapKeepsTheOriginalKyaraPlayerAndPackUntilDelivery() {
        controls.select(first, "a")
        val taps = mutableListOf<Pair<String?, String?>>()
        controls.openRecommended(first, onWait = { error(it) }, onOpen = { taps.add(it.playerId to it.packId) })
        controls.select(first, "b")
        controls.select(first, null)
        assertEquals(listOf(first to "a"), taps)
    }

    @Test
    fun choosingSpecificRequiresAnExplicitPackAndRestoringAutoKeepsOtherOptions() {
        assertEquals("Pack B", controls.read(first).targetName)
        val blank = controls.select(first, "")
        assertTrue(blank.custom)
        assertNull(blank.targetName)
        assertTap(BoosterWait.EMPTY)
        val selected = controls.select(first, "a")
        assertEquals("Pack A", selected.targetName)
        assertNull(selected.strictWait)
        assertTap(null)
        val auto = controls.select(first, null)
        assertFalse(auto.custom)
        assertEquals("Pack B", auto.targetName)
        val settings = store.storageGet(first, "local", "settings").getJSONObject("settings")
        assertEquals("recommended_ev", settings.getString("autoOpenMode"))
        assertTrue(settings.getBoolean("autoOpenUseBonusPacks"))
        assertFalse(settings.getBoolean("autoOpenDailyPack"))
        assertTrue(settings.getBoolean("autoOpenPitySniper"))
        assertTrue(settings.getBoolean("autoOpenGoldenSniper"))
        assertEquals(1, settings.getInt("autoBoosterReserveFree"))
        assertEquals(2, settings.getInt("autoOpenMinBatch"))
    }

    @Test
    fun switchingProfilesDoesNotReuseOptionsOrTargetsEvenWithIdenticalDisplayNames() {
        controls.select(first, "a")
        val second = store.createAccount("Second").id
        store.patchLocalSettings(second, JSONObject().put("masterEnabled", true).put("autoBoosterEnabled", true))
        sync(second, pack("other", "Pack B"))
        assertFalse(controls.read(second).custom)
        assertEquals(listOf("b", "other"), controls.read(second).packs.map { it.id })
        assertEquals("Pack B (other)", controls.select(second, "other").targetName)
        assertEquals("Pack A", controls.read(first).targetName)
        controls.select(first, null)
        assertEquals("other", controls.read(second).packId)
        assertTrue(store.deleteAccount(second))
        assertTap(BoosterWait.PAUSED, second)
    }

    @Test
    fun tapRechecksTargetAvailabilityInsteadOfTrustingLastRenderOrFallingBack() {
        controls.select(first, "a")
        assertTap(null)
        sync(chosen = null)
        assertEquals("a", controls.read(first).targetName)
        assertTap(BoosterWait.MISSING)
        sync(ageMs = 121_000L)
        assertTap(BoosterWait.STALE)
        sync(chosen = pack("a", "Pack A").put("costKnown", false))
        assertTap(BoosterWait.UNKNOWN)
        sync(chosen = pack("a", "Pack A").put("openableFreeCount", 0))
        assertTap(BoosterWait.EXHAUSTED)
        sync(chosen = pack("a", "Pack A").put("canOpenNow", false))
        assertTap(BoosterWait.UNAVAILABLE)
        sync(chosen = pack("daily", "Daily"))
        controls.select(first, "daily")
        assertTap(BoosterWait.DAILY)
    }

    @Test
    fun protectedDrawsWaitForExplicitCompatibleChoiceAndPauseAffectsOnlySpecificMode() {
        controls.select(first, "a")
        sync(pity = 249)
        assertTap(BoosterWait.MYTHIC)
        assertEquals("Pack A", controls.read(first).targetName)
        sync(goldenIn = 1)
        assertTap(BoosterWait.GOLDEN)
        controls.select(first, "b")
        assertTap(null)
        store.updateAccount(first, mode = AccountMode.MANUAL)
        assertTap(BoosterWait.PAUSED)
        store.updateAccount(first, mode = AccountMode.SILENT)
        store.patchLocalSettings(first, JSONObject().put("masterEnabled", false))
        assertTap(BoosterWait.PAUSED)
        controls.select(first, null)
        assertTap(null)
    }
}
