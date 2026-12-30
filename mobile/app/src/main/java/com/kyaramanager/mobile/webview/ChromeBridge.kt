package com.kyaramanager.mobile.webview

import com.kyaramanager.mobile.core.AccountMode
import com.kyaramanager.mobile.core.AccountStore
import com.kyaramanager.mobile.core.StorageChangesMap
import org.json.JSONObject
import java.util.UUID
import java.util.concurrent.CompletableFuture
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors
import java.util.concurrent.ScheduledExecutorService
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicReference
import kotlin.math.max
import kotlin.math.roundToInt

interface BridgeWebViewHooks {
    fun deliverMessageToAccount(accountId: String, role: String, reqId: String, messageJson: String): Boolean
    fun setCycleWake(accountId: String, active: Boolean) {}
    fun hasAttachedWebViewHost(): Boolean = true
    fun runNativeHeadlessCycle(accountId: String): CompletableFuture<String?>? = null
    fun readAccountCookie(accountId: String): String? = null
    fun ensureGamesView(accountId: String, onReady: (Boolean) -> Unit)
    fun closeGamesView(accountId: String)
    fun broadcastStorageChanged(accountId: String, area: String, changesJson: String)
    fun openKyaraUrl(accountId: String, url: String?)
    fun openExternalUrl(url: String)
    fun openCockpitTab(accountId: String)
    fun notifyUser(title: String, message: String, idPrefix: String = "km")
    fun onSessionReconnectRequired(accountId: String) {}
    fun onSessionReconnectResolved(accountId: String) {}
    fun onStateDirty()
}

class ChromeBridge(
    private val store: AccountStore,
    private val nowProvider: () -> Long = { System.currentTimeMillis() },
    private val interAccountGapMs: Long = INTER_ACCOUNT_GAP_MS
) {
    val sharedHub = MobileSharedHub(nowProvider)
    private val pendingRpcs = ConcurrentHashMap<String, CompletableFuture<String?>>()
    private val lastCycleSentAt = ConcurrentHashMap<String, Long>()
    private val lastGamesSentAt = ConcurrentHashMap<String, Long>()
    private val gamesActiveCounts = ConcurrentHashMap<String, Int>()
    private val activeCycleAccount = AtomicReference<String?>(null)
    private val sessionTransitionLock = Any()
    @Volatile
    private var lastAnyCycleEndedAt = 0L

    @Volatile
    var lastCompletedCycleAt: Long = 0L
        private set

    @Volatile
    var completedBackgroundCycles: Int = 0
        private set

    @Volatile
    var lastCycleWasNative: Boolean = false
        private set
    private val timeoutExecutor: ScheduledExecutorService = Executors.newSingleThreadScheduledExecutor { r ->
        Thread(r, "km-rpc-timeout").apply { isDaemon = true }
    }

    @Volatile
    private var hooks: BridgeWebViewHooks? = null
    private var unsubscribeStorage: (() -> Unit)? = null

    fun attachHooks(bridgeHooks: BridgeWebViewHooks) {
        hooks = bridgeHooks
        unsubscribeStorage?.invoke()
        unsubscribeStorage = store.addStorageListener { accountId, area, changes ->
            val changesJson = changesToJsonString(changes)
            bridgeHooks.broadcastStorageChanged(accountId, area, changesJson)
            if (changes.containsKey("settings")) {
                val settingsObj = changes["settings"]?.second as? JSONObject
                if (settingsObj != null) {
                    val master = settingsObj.optBoolean("masterEnabled", false)
                    val gamesEnabled = settingsObj.optBoolean("autoGamesEnabled", true)
                    val dedicated = settingsObj.optBoolean("autoGamesDedicatedTab", true)
                    if ((!master || !gamesEnabled || !dedicated) && !isGamesRunActive(accountId)) {
                        bridgeHooks.closeGamesView(accountId)
                    }
                }
            }
            bridgeHooks.onStateDirty()
        }
    }

    fun isGamesRunActive(accountId: String): Boolean = (gamesActiveCounts[accountId] ?: 0) > 0

    fun activeGamesAccountCount(): Int = gamesActiveCounts.values.count { it > 0 }

    fun handleStorageGet(accountId: String, area: String, keysSpec: Any?): JSONObject =
        store.storageGet(accountId, area, keysSpec)

    fun handleStorageSet(accountId: String, area: String, items: JSONObject) {
        if (store.getAccount(accountId) == null) return
        if (area != "local") {
            store.storageSet(accountId, area, items)
            return
        }
        // Ephemeral signal from the WebView's already existing bootstrap/snapshot check.
        val checkedSession = items.remove("kmAndroidSessionCheck") as? JSONObject
        items.remove(AccountStore.ANDROID_SESSION_PAUSED_AT)
        val (newlyPaused, recovered) = synchronized(sessionTransitionLock) {
            val dashboard = items.optJSONObject("kmDashboard")
            val previous = store.storageGet(accountId, "local", listOf("kmDashboard", AccountStore.ANDROID_SESSION_PAUSED_AT))
            val pausedAt = previous.optLong(AccountStore.ANDROID_SESSION_PAUSED_AT, 0)
            val requiresSignIn = checkedSession?.optString("result") == "sign_in_required" &&
                dashboard?.optBoolean("authenticated", true) == false
            val newlyPaused = requiresSignIn && pauseAccountForReconnectLocked(accountId, previous)
            var recovered = false
            if (pausedAt > 0 || requiresSignIn) {
                val expectedId = previous.optJSONObject("kmDashboard")?.optJSONObject("me")?.optString("id").orEmpty()
                val checkedId = dashboard?.optJSONObject("me")?.optString("id").orEmpty()
                val verified = dashboard != null && !requiresSignIn && checkedSession?.optString("result") == "verified" &&
                    checkedSession.optLong("startedAt", 0) >= pausedAt &&
                    dashboard.optBoolean("authenticated", false) && !dashboard.optBoolean("isGuest", false) &&
                    checkedId.isNotBlank() && (expectedId.isBlank() || checkedId == expectedId)
                if (verified) {
                    items.put(AccountStore.ANDROID_SESSION_PAUSED_AT, 0)
                    recovered = true
                } else {
                    // Keep the existing account identity, not a new identity or a stale success.
                    items.remove("kmDashboard")
                    items.remove("kmOwnedIds")
                    items.remove("kmOwnedCounts")
                }
            }
            store.storageSet(accountId, area, items)
            newlyPaused to recovered
        }
        if (newlyPaused) notifyReconnectIfStillPaused(accountId)
        if (recovered) hooks?.onSessionReconnectResolved(accountId)
    }

    private fun pauseAccountForReconnect(accountId: String) {
        val newlyPaused = synchronized(sessionTransitionLock) {
            val previous = store.storageGet(accountId, "local", listOf("kmDashboard", AccountStore.ANDROID_SESSION_PAUSED_AT))
            pauseAccountForReconnectLocked(accountId, previous)
        }
        if (newlyPaused) notifyReconnectIfStillPaused(accountId)
    }

    private fun notifyReconnectIfStillPaused(accountId: String) = synchronized(sessionTransitionLock) {
        if (store.storageGet(accountId, "local", AccountStore.ANDROID_SESSION_PAUSED_AT)
                .optLong(AccountStore.ANDROID_SESSION_PAUSED_AT, 0) > 0) {
            hooks?.onSessionReconnectRequired(accountId)
        }
    }

    private fun pauseAccountForReconnectLocked(accountId: String, previous: JSONObject): Boolean {
        if (store.getAccount(accountId) == null || previous.optLong(AccountStore.ANDROID_SESSION_PAUSED_AT, 0) > 0) return false
        val dashboard = previous.optJSONObject("kmDashboard") ?: JSONObject()
        dashboard.put("authenticated", false)
        store.storageSet(accountId, "local", JSONObject().put("kmDashboard", dashboard)
            .put(AccountStore.ANDROID_SESSION_PAUSED_AT, nowProvider().coerceAtLeast(1L)))
        return true
    }

    fun handleStorageRemove(accountId: String, area: String, keysSpec: Any?) {
        store.storageRemove(accountId, area, keysSpec)
    }

    fun handleSyncSiteAuth(accountId: String, authJson: String) {
        if (store.getAccount(accountId) == null) return
        val parsed = runCatching { JSONObject(authJson) }.getOrNull() ?: return
        val cookie = hooks?.readAccountCookie(accountId).orEmpty()
        if (cookie.isNotBlank()) parsed.put("cookie", cookie) else parsed.remove("cookie")
        val existing = store.storageGet(accountId, "local", "kmNativeAuth").optJSONObject("kmNativeAuth")
        val same = existing != null &&
            existing.optString("token") == parsed.optString("token") &&
            existing.optString("deviceId") == parsed.optString("deviceId") &&
            existing.optString("pass") == parsed.optString("pass") &&
            existing.optLong("passExpiresAt", 0L) == parsed.optLong("passExpiresAt", 0L) &&
            existing.optString("cookie") == parsed.optString("cookie")
        if (!same) {
            store.storageSet(accountId, "local", JSONObject().put("kmNativeAuth", parsed))
        }
    }

    fun resolveReply(reqId: String, responseJson: String?, error: String?) {
        val future = pendingRpcs.remove(reqId) ?: return
        if (!error.isNullOrBlank()) {
            future.completeExceptionally(IllegalStateException(error))
        } else {
            future.complete(responseJson)
        }
    }

    // CompletableFuture.failedFuture is unavailable on Android 8–11.
    private fun detachedBridgeFailure() = CompletableFuture<String?>().apply {
        completeExceptionally(IllegalStateException("Pont WebView non attaché."))
    }

    fun sendToAccountRole(
        accountId: String,
        role: String,
        message: JSONObject,
        timeoutMs: Long = 120_000L
    ): CompletableFuture<String?> {
        val h = hooks ?: return detachedBridgeFailure()
        val reqId = UUID.randomUUID().toString()
        val future = CompletableFuture<String?>()
        pendingRpcs[reqId] = future

        val timeoutTask = timeoutExecutor.schedule({
            if (pendingRpcs.remove(reqId, future)) {
                future.completeExceptionally(IllegalStateException("Délai dépassé sur la commande Kyara."))
            }
        }, timeoutMs, TimeUnit.MILLISECONDS)

        if (role == "kyara") h.setCycleWake(accountId, true)
        future.whenComplete { _, _ ->
            timeoutTask.cancel(false)
            if (role == "kyara") h.setCycleWake(accountId, false)
        }

        val delivered = h.deliverMessageToAccount(accountId, role, reqId, message.toString())
        if (!delivered) {
            pendingRpcs.remove(reqId)
            future.completeExceptionally(IllegalStateException("Vue $role indisponible pour ce compte."))
        }
        return future
    }

    fun runDedicatedGamesFarm(accountId: String, message: JSONObject): CompletableFuture<String?> {
        val h = hooks ?: return detachedBridgeFailure()
        val result = CompletableFuture<String?>()
        gamesActiveCounts.merge(accountId, 1, Int::plus)
        h.onStateDirty()

        h.ensureGamesView(accountId) { ready ->
            if (!ready) {
                finishGamesRun(accountId)
                result.completeExceptionally(IllegalStateException("Impossible d'ouvrir la vue Mini-Jeux."))
                return@ensureGamesView
            }
            // The page can finish loading several seconds after the pilot was paused.
            if (message.opt("manual") == false && !canRunScheduledGames(accountId)) {
                finishGamesRun(accountId)
                if (!isGamesRunActive(accountId)) h.closeGamesView(accountId)
                result.complete("""{"ok":true,"skipped":true,"reason":"interrupted"}""")
                return@ensureGamesView
            }
            sendToAccountRole(accountId, "games", message, 240_000L).whenComplete { resStr, err ->
                lastGamesSentAt[accountId] = nowProvider()
                val resJson = try {
                    if (!resStr.isNullOrBlank()) JSONObject(resStr) else null
                } catch (_: Exception) {
                    null
                }
                val arcade = resJson?.optJSONObject("arcade")
                val blocked = resJson?.optBoolean("blocked", false) ?: false
                if ((isArcadeDoneOrBlocked(arcade) || blocked) && (gamesActiveCounts[accountId] ?: 0) <= 1) {
                    h.closeGamesView(accountId)
                }
                finishGamesRun(accountId)
                if (err != null) result.completeExceptionally(err) else result.complete(resStr)
            }
        }
        return result
    }

    private fun canRunScheduledGames(accountId: String): Boolean {
        val account = store.getAccount(accountId) ?: return false
        if (account.mode == AccountMode.MANUAL || store.getPrefs().batteryEcoMode) return false
        val local = store.storageGet(accountId, "local", listOf("settings", "kmDashboard", AccountStore.ANDROID_SESSION_PAUSED_AT))
        val settings = local.optJSONObject("settings") ?: return false
        val dashboard = local.optJSONObject("kmDashboard") ?: return false
        return local.optLong(AccountStore.ANDROID_SESSION_PAUSED_AT, 0) <= 0 &&
            settings.optBoolean("masterEnabled") && settings.optBoolean("autoGamesEnabled", true) &&
            settings.optBoolean("autoGamesDedicatedTab", true) && dashboard.optBoolean("authenticated") &&
            !dashboard.optBoolean("isGuest") && !isArcadeDoneOrBlocked(dashboard.optJSONObject("arcade"))
    }

    private fun finishGamesRun(accountId: String) {
        gamesActiveCounts.compute(accountId) { _, cur ->
            val next = (cur ?: 1) - 1
            if (next <= 0) null else next
        }
        hooks?.onStateDirty()
    }

    fun handleRuntimeMessage(accountId: String, message: JSONObject): CompletableFuture<String?> {
        val h = hooks ?: return CompletableFuture.completedFuture("""{"ok":false}""")
        val type = message.optString("type")
        return when (type) {
            "km:notify" -> {
                h.notifyUser(
                    message.optString("title", "Kyara Manager"),
                    message.optString("message", ""),
                    message.optString("idPrefix", "km")
                )
                CompletableFuture.completedFuture("""{"ok":true}""")
            }
            "km:open-kyara-tab" -> {
                h.openKyaraUrl(accountId, message.optString("url").takeIf { it.isNotBlank() })
                CompletableFuture.completedFuture("""{"ok":true}""")
            }
            "km:open-cockpit" -> {
                h.openCockpitTab(accountId)
                CompletableFuture.completedFuture("""{"ok":true}""")
            }
            "km:cmd:run-games-farm" -> {
                val settings = store.storageGet(accountId, "local", "settings").optJSONObject("settings")
                val useDedicated = settings?.optBoolean("autoGamesDedicatedTab", true) ?: true
                if (!useDedicated) {
                    sendToAccountRole(accountId, "kyara", message, 240_000L)
                } else {
                    runDedicatedGamesFarm(accountId, message)
                }
            }
            "km:cmd:close-games-tab" -> {
                h.closeGamesView(accountId)
                CompletableFuture.completedFuture("""{"ok":true}""")
            }
            "km:update-check", "km:update-dismiss", "km:update-open-store" -> {
                CompletableFuture.completedFuture("""{"ok":true}""")
            }
            else -> sendToAccountRole(accountId, "kyara", message, 120_000L)
        }
    }

    fun handleTabsCreate(accountId: String, url: String?): JSONObject {
        val h = hooks
        if (url.isNullOrBlank() || h == null) return JSONObject().put("ok", false)
        if (url.startsWith("https://kyara.games/")) {
            h.openKyaraUrl(accountId, url)
        } else {
            h.openExternalUrl(url)
        }
        return JSONObject().put("ok", true)
    }

    fun tickScheduler(): Boolean =
        tickSchedulerWithHandle() != null || activeGamesAccountCount() > 0

    fun tickSchedulerWithHandle(): CompletableFuture<String?>? {
        val now = nowProvider()
        if (sharedHub.getCooldownRemainingMs(now) > 0L) return null

        val prefs = store.getPrefs()
        val accounts = store.getAccounts()
        val active = accounts.filter { acc ->
            if (acc.mode == AccountMode.MANUAL) return@filter false
            val stored = store.storageGet(acc.id, "local", listOf("settings", "kmDashboard"))
            val settings = stored.optJSONObject("settings")
            val dash = stored.optJSONObject("kmDashboard")
            val masterOn = settings?.optBoolean("masterEnabled", false) == true
            val isAuth = dash?.optBoolean("authenticated", false) == true && dash.optBoolean("isGuest", false) == false
            masterOn && isAuth
        }
        val minIntervalSec = if (prefs.batteryEcoMode) 120L else 60L
        var cycleFuture: CompletableFuture<String?>? = null

        val gapReady = active.size < 2 || lastAnyCycleEndedAt <= 0L || (now - lastAnyCycleEndedAt >= interAccountGapMs)
        if (activeCycleAccount.get() == null && gapReady) {
            val dueCandidate = active.mapNotNull { acc ->
                val settings = store.storageGet(acc.id, "local", "settings").optJSONObject("settings")
                val loopSec = settings?.optLong("loopIntervalSec", 60L) ?: 60L
                val cycleIntervalMs = max(minIntervalSec, loopSec) * 1000L
                val lastCycle = lastCycleSentAt[acc.id] ?: 0L
                val isDue = lastCycle == 0L || (now - lastCycle >= cycleIntervalMs)
                if (isDue) Triple(acc, lastCycle, cycleIntervalMs) else null
            }.minByOrNull { it.second }

            if (dueCandidate != null && activeCycleAccount.compareAndSet(null, dueCandidate.first.id)) {
                val candidateAcc = dueCandidate.first
                val candidateIntervalMs = dueCandidate.third
                lastCycleSentAt[candidateAcc.id] = now
                val h = hooks
                val nativeFuture = if (h != null && !h.hasAttachedWebViewHost()) h.runNativeHeadlessCycle(candidateAcc.id) else null
                cycleFuture = nativeFuture ?: sendToAccountRole(candidateAcc.id, "kyara", JSONObject().put("type", "km:alarm-tick"), 90_000L)
                cycleFuture.whenComplete { resStr, err ->
                    activeCycleAccount.compareAndSet(candidateAcc.id, null)
                    val completedNow = nowProvider()
                    lastAnyCycleEndedAt = completedNow
                    if (err != null) {
                        lastCycleSentAt[candidateAcc.id] = (completedNow - candidateIntervalMs + 15_000L).coerceAtLeast(1L)
                    } else {
                        val parsed = runCatching {
                            if (!resStr.isNullOrBlank()) JSONObject(resStr) else null
                        }.getOrNull()
                        if (parsed?.optBoolean("native", false) == true && parsed.optString("error") == "session_sign_in_required") {
                            pauseAccountForReconnect(candidateAcc.id)
                        } else if (parsed?.optBoolean("ok", false) == true && !parsed.optBoolean("skipped", false)) {
                            lastCompletedCycleAt = completedNow
                            lastCycleWasNative = parsed.optBoolean("native", false)
                            completedBackgroundCycles += 1
                            hooks?.onStateDirty()
                        }
                    }
                }
            }
        }

        val canRunGamesWebView = hooks?.hasAttachedWebViewHost() ?: true
        for (i in active.indices) {
            val acc = active[i]
            if (!canRunGamesWebView || !canRunScheduledGames(acc.id)) {
                if (!isGamesRunActive(acc.id)) hooks?.closeGamesView(acc.id)
                continue
            }
            val gamesCooldown = GAMES_COOLDOWN_MS
            val lastGames = lastGamesSentAt[acc.id] ?: 0L
            val gamesStagger = computeStaggerOffsetMs(i, active.size, 30_000L)
            if (!isGamesRunActive(acc.id) && now - lastGames >= gamesCooldown + gamesStagger) {
                lastGamesSentAt[acc.id] = now
                runDedicatedGamesFarm(
                    acc.id,
                    JSONObject().put("type", "km:cmd:run-games-farm").put("manual", false)
                ).exceptionally { null }
            }
        }
        return cycleFuture
    }

    fun dispose() {
        unsubscribeStorage?.invoke()
        unsubscribeStorage = null
        for ((_, future) in pendingRpcs) {
            future.completeExceptionally(IllegalStateException("Application fermée."))
        }
        pendingRpcs.clear()
        timeoutExecutor.shutdownNow()
    }

    companion object {
        const val GAMES_COOLDOWN_MS = 3 * 60 * 1000L
        const val INTER_ACCOUNT_GAP_MS = 18_000L

        fun isArcadeDoneOrBlocked(arcade: JSONObject?): Boolean {
            if (arcade == null) return false
            if (arcade.optBoolean("discordBlocked", false) ||
                arcade.optBoolean("limitReached", false) ||
                arcade.optBoolean("dailyLimitReached", false)
            ) return true
            val dayCap = arcade.optInt("dayCap", 60)
            val weekCap = arcade.optInt("weekCap", 300)
            val today = arcade.optInt("today", 0)
            val week = arcade.optInt("week", 0)
            return (dayCap > 0 && today >= dayCap) || (weekCap > 0 && week >= weekCap)
        }

        fun computeStaggerOffsetMs(accountIndex: Int, totalActive: Int, intervalMs: Long): Long {
            if (totalActive <= 1 || accountIndex <= 0) return 0L
            val ratio = (accountIndex % totalActive).toDouble() / totalActive.toDouble()
            return (ratio * intervalMs).roundToInt().toLong()
        }

        fun changesToJsonString(changes: StorageChangesMap): String {
            val root = JSONObject()
            for ((k, pair) in changes) {
                val entry = JSONObject()
                if (pair.first != null) entry.put("oldValue", pair.first)
                if (pair.second != null) entry.put("newValue", pair.second)
                root.put(k, entry)
            }
            return root.toString()
        }

        /** Filters content-script km:notify events: suppress sale/buy spam unless opted in, and avoid duplicate km-pull alerts. */
        fun shouldShowMobileNotification(idPrefix: String, prefs: com.kyaramanager.mobile.core.MobilePrefs): Boolean {
            return when (idPrefix.trim().lowercase()) {
                "km-guard" -> true
                "km-pull" -> false // Handled via DiscordDropNotifier + notifyRareDrop with full deduplication
                else -> prefs.localMarketAlerts
            }
        }
    }
}
