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
    fun dispatchesSchedulerTicksOnlyToAuthenticatedEnabledNonManualAccountsWithCycleWake() {
        val store = AccountStore(tempFolder.newFolder("bridge"))
        val second = store.createAccount("Manual Alt", AccountMode.MANUAL)
        val unauth = store.createAccount("LoggedOut Alt", AccountMode.SILENT)

        // Authenticated + enabled primary account
        store.storageSet(
            "acc-1",
            "local",
            JSONObject()
                .put("settings", JSONObject().put("masterEnabled", true))
                .put("kmDashboard", JSONObject().put("authenticated", true).put("isGuest", false))
        )
        // Authenticated but MANUAL account
        store.storageSet(
            second.id,
            "local",
            JSONObject()
                .put("settings", JSONObject().put("masterEnabled", true))
                .put("kmDashboard", JSONObject().put("authenticated", true).put("isGuest", false))
        )
        // Logged-out / unauthenticated account with masterEnabled=true
        store.storageSet(unauth.id, "local", JSONObject().put("settings", JSONObject().put("masterEnabled", true)))

        val delivered = mutableListOf<Pair<String, String>>()
        val wakeTransitions = mutableListOf<Pair<String, Boolean>>()
        val nowMs = 1_000_000L
        val bridge = ChromeBridge(store, nowProvider = { nowMs })
        bridge.attachHooks(object : BridgeWebViewHooks {
            override fun deliverMessageToAccount(accountId: String, role: String, reqId: String, messageJson: String): Boolean {
                delivered.add(accountId to messageJson)
                bridge.resolveReply(reqId, """{"ok":true}""", null)
                return true
            }

            override fun setCycleWake(accountId: String, active: Boolean) {
                wakeTransitions.add(accountId to active)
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
        assertEquals(1, delivered.count { it.second.contains("km:alarm-tick") })
        assertTrue(delivered.all { it.first == "acc-1" })
        assertEquals(listOf("acc-1" to true, "acc-1" to false), wakeTransitions)

        // When no authenticated pilot is active, tickScheduler skips everything and returns false
        store.storageSet("acc-1", "local", JSONObject().put("settings", JSONObject().put("masterEnabled", false)))
        assertFalse(bridge.tickScheduler())
        bridge.dispose()
    }

    @Test
    fun suppressesSaleAndDuplicatePullNotificationsByDefault() {
        val defaultPrefs = com.kyaramanager.mobile.core.MobilePrefs()
        assertFalse(ChromeBridge.shouldShowMobileNotification("km-sold", defaultPrefs))
        assertFalse(ChromeBridge.shouldShowMobileNotification("km-buy", defaultPrefs))
        assertFalse(ChromeBridge.shouldShowMobileNotification("km-trade", defaultPrefs))
        assertFalse(ChromeBridge.shouldShowMobileNotification("km-pull", defaultPrefs))
        assertTrue(ChromeBridge.shouldShowMobileNotification("km-guard", defaultPrefs))

        val optedInMarket = defaultPrefs.copy(localMarketAlerts = true)
        assertTrue(ChromeBridge.shouldShowMobileNotification("km-sold", optedInMarket))
        assertTrue(ChromeBridge.shouldShowMobileNotification("km-buy", optedInMarket))
        assertFalse(ChromeBridge.shouldShowMobileNotification("km-pull", optedInMarket))
    }

    @Test
    fun wakesKyaraWebViewOnManualCockpitCommandsAndBalancesOverlappingWakeCounts() {
        val store = AccountStore(tempFolder.newFolder("bridge-manual"))
        val pendingReqIds = mutableListOf<String>()
        var wakeDepth = 0
        val wakeHistory = mutableListOf<Int>()
        val bridge = ChromeBridge(store)

        bridge.attachHooks(object : BridgeWebViewHooks {
            override fun deliverMessageToAccount(accountId: String, role: String, reqId: String, messageJson: String): Boolean {
                pendingReqIds.add(reqId)
                return true
            }

            override fun setCycleWake(accountId: String, active: Boolean) {
                wakeDepth += if (active) 1 else -1
                wakeHistory.add(wakeDepth)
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

        val f1 = bridge.handleRuntimeMessage("acc-1", JSONObject().put("type", "km:cmd:open-recommended"))
        val f2 = bridge.handleRuntimeMessage("acc-1", JSONObject().put("type", "km:cmd:refresh"))
        assertEquals(listOf(1, 2), wakeHistory)
        assertEquals(2, pendingReqIds.size)

        bridge.resolveReply(pendingReqIds[0], """{"ok":true}""", null)
        assertTrue(f1.isDone)
        assertEquals(1, wakeDepth)

        bridge.resolveReply(pendingReqIds[1], """{"ok":true}""", null)
        assertTrue(f2.isDone)
        assertEquals(0, wakeDepth)
        assertEquals(listOf(1, 2, 1, 0), wakeHistory)
        bridge.dispose()
    }
}
