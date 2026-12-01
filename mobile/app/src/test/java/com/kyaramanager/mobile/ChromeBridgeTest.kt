package com.kyaramanager.mobile

import com.kyaramanager.mobile.core.AccountMode
import com.kyaramanager.mobile.core.AccountStore
import com.kyaramanager.mobile.webview.BridgeWebViewHooks
import com.kyaramanager.mobile.webview.ChromeBridge
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

class ChromeBridgeTest {
    @get:Rule
    val tempFolder = TemporaryFolder()

    @Test
    fun computesStaggerAndArcadeBlockingRulesAccurately() {
        assertEquals(0L, ChromeBridge.computeStaggerOffsetMs(0, 1, 15_000L))
        assertEquals(0L, ChromeBridge.computeStaggerOffsetMs(0, 3, 15_000L))
        assertEquals(5_000L, ChromeBridge.computeStaggerOffsetMs(1, 3, 15_000L))
        assertEquals(10_000L, ChromeBridge.computeStaggerOffsetMs(2, 3, 15_000L))

        assertFalse(ChromeBridge.isArcadeDoneOrBlocked(null))
        assertTrue(ChromeBridge.isArcadeDoneOrBlocked(JSONObject().put("discordBlocked", true)))
        assertTrue(ChromeBridge.isArcadeDoneOrBlocked(JSONObject().put("today", 60).put("dayCap", 60)))
        assertFalse(ChromeBridge.isArcadeDoneOrBlocked(JSONObject().put("today", 12).put("dayCap", 60).put("week", 50).put("weekCap", 300)))
    }

    @Test
    fun dispatchesSchedulerTicksOnlyToEnabledNonManualAccounts() {
        val store = AccountStore(tempFolder.newFolder("bridge"))
        val second = store.createAccount("Manual Alt", AccountMode.MANUAL)
        store.storageSet("acc-1", "local", JSONObject().put("settings", JSONObject().put("masterEnabled", true)))
        store.storageSet(second.id, "local", JSONObject().put("settings", JSONObject().put("masterEnabled", true)))

        val delivered = mutableListOf<Pair<String, String>>()
        var nowMs = 1_000_000L
        val bridge = ChromeBridge(store, nowProvider = { nowMs })
        bridge.attachHooks(object : BridgeWebViewHooks {
            override fun deliverMessageToAccount(accountId: String, role: String, reqId: String, messageJson: String): Boolean {
                delivered.add(accountId to messageJson)
                bridge.resolveReply(reqId, """{"ok":true}""", null)
                return true
            }

            override fun ensureGamesView(accountId: String, onReady: (Boolean) -> Unit) = onReady(false)
            override fun closeGamesView(accountId: String) {}
            override fun broadcastStorageChanged(accountId: String, area: String, changesJson: String) {}
            override fun openKyaraUrl(accountId: String, url: String?) {}
            override fun openExternalUrl(url: String) {}
            override fun openCockpitTab(accountId: String) {}
            override fun notifyUser(title: String, message: String) {}
            override fun onStateDirty() {}
        })

        bridge.tickScheduler()
        assertEquals(1, delivered.count { it.second.contains("km:alarm-tick") })
        assertTrue(delivered.all { it.first == "acc-1" })
        bridge.dispose()
    }
}
