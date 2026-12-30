package com.kyaramanager.mobile.service

import android.content.Context
import com.kyaramanager.mobile.R
import com.kyaramanager.mobile.core.AccountMode
import com.kyaramanager.mobile.core.AccountRecord
import com.kyaramanager.mobile.core.AccountStore
import com.kyaramanager.mobile.core.AutoTradeStore
import com.kyaramanager.mobile.core.MobileAutoTradeConfig
import com.kyaramanager.mobile.core.MobileAutoTradeStatus
import com.kyaramanager.mobile.core.MobileGiftLedgerEntry
import com.kyaramanager.mobile.core.MobileTradeHistoryEntry
import com.kyaramanager.mobile.core.cardNumber
import com.kyaramanager.mobile.core.invalidatesNativePlan
import com.kyaramanager.mobile.core.isCurrentListing
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject
import java.util.UUID
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean
import kotlin.math.max

data class AutoTraderStrings(
    val waiting: String = "En attente d'activation",
    val needTwoAccounts: String = "Ajoute au moins 2 comptes connectés pour échanger.",
    val syncTwoAccounts: String = "Synchronise tes 2 comptes dans Kyara pour activer les échanges.",
    val executed: (Int) -> String = { n -> "$n échange(s) exécuté(s) avec succès." },
    val interrupted: (String) -> String = { err -> "Interrompu : $err" },
    val deferredQuota: (Int) -> String = { n -> "$n don(s) en attente (plafond 48h)." },
    val noDuplicates: String = "Aucun doublon échangeable pour l'instant.",
    val errRecipient: String = "Destinataire introuvable",
    val errCreateSwap: String = "Échec création échange",
    val errMissingId: String = "Identifiant échange manquant",
    val errAcceptSwap: String = "Échec acceptation échange",
    val errCreateGift: String = "Échec création don (quota 48h ?)",
    val errAcceptGift: String = "Échec acceptation don"
) {
    companion object {
        fun fromContext(context: Context): AutoTraderStrings = AutoTraderStrings(
            waiting = context.getString(R.string.screen_trade_waiting),
            needTwoAccounts = context.getString(R.string.screen_trade_need_two_accounts),
            syncTwoAccounts = context.getString(R.string.screen_trade_sync_two_accounts),
            executed = { n -> context.getString(R.string.screen_trade_executed, n) },
            interrupted = { err -> context.getString(R.string.screen_trade_interrupted, err) },
            deferredQuota = { n -> context.getString(R.string.screen_trade_deferred_quota, n) },
            noDuplicates = context.getString(R.string.screen_trade_no_duplicates),
            errRecipient = context.getString(R.string.screen_trade_err_recipient),
            errCreateSwap = context.getString(R.string.screen_trade_err_create_swap),
            errMissingId = context.getString(R.string.screen_trade_err_missing_id),
            errAcceptSwap = context.getString(R.string.screen_trade_err_accept_swap),
            errCreateGift = context.getString(R.string.screen_trade_err_create_gift),
            errAcceptGift = context.getString(R.string.screen_trade_err_accept_gift)
        )
    }
}

class NativeAutoTrader(
    private val store: AccountStore,
    private val autoTradeStore: AutoTradeStore,
    private val nowProvider: () -> Long = { System.currentTimeMillis() },
    private val httpClient: OkHttpClient = defaultClient(),
    private val stringsProvider: () -> AutoTraderStrings = { AutoTraderStrings() }
) {
    private val running = AtomicBoolean(false)
    @Volatile private var lastRunAt: Long? = null
    @Volatile private var lastMessage: String? = null
    @Volatile private var lastShieldSig: String = ""
    @Volatile private var protectedDuplicateCount: Int = 0
    @Volatile private var cachedCatalogAt: Long = -1L
    @Volatile private var cachedCatalogSize: Int = -1
    @Volatile private var cachedCatalogList: List<NativeCatalogCard> = emptyList()
    @Volatile private var cachedStatus: MobileAutoTradeStatus? = null
    @Volatile private var cachedStatusAt: Long = 0L

    fun invalidateCache() {
        cachedStatus = null
        cachedStatusAt = 0L
    }

    fun getStatus(): MobileAutoTradeStatus {
        val now = nowProvider()
        val existing = cachedStatus
        if (existing != null && existing.running == running.get() && (now - cachedStatusAt) in 0L..4_000L) {
            return existing
        }
        val strings = stringsProvider()
        val cfg = autoTradeStore.getConfig()
        val accounts = store.getAccounts()
        val catalog = loadCatalogCached()
        val states = buildStates(accounts, catalog)
        syncSisterShield(accounts, states, catalog, cfg)
        val ledger = autoTradeStore.getLedger(now)
        val history = autoTradeStore.getHistory()
        val plan = if (states.size >= 2 && catalog.isNotEmpty()) {
            NativeAutoTradePlanner.planTrades(states, catalog, collectPrices(accounts), ledger, cfg, now)
        } else {
            NativeTradePlan(emptyList(), emptyList(), 0, NativeAutoTradePlanner.rollingUsage(ledger, null, now), cfg.safeGiftLimit48h)
        }

        val rarityCounts = linkedMapOf<String, Int>()
        var cardsTotal = 0
        var cards24h = 0
        var valueTotal = 0
        val cutoff24h = now - AutoTradeStore.DAY_MS
        for (h in history) {
            val count = if (h.kind == "swap") 2 else 1
            cardsTotal += count
            if (h.ts >= cutoff24h) cards24h += count
            valueTotal += max(0, h.estimatedValue)
            rarityCounts[h.cardRarity] = (rarityCounts[h.cardRarity] ?: 0) + 1
            if (h.kind == "swap" && !h.receivedCardRarity.isNullOrBlank()) {
                rarityCounts[h.receivedCardRarity] = (rarityCounts[h.receivedCardRarity] ?: 0) + 1
            }
        }

        val status = MobileAutoTradeStatus(
            running = running.get(),
            lastRunAt = lastRunAt,
            lastMessage = lastMessage ?: strings.waiting,
            quotaUsed48h = NativeAutoTradePlanner.rollingUsage(ledger, null, now),
            quotaLimit48h = plan.quotaLimit48h,
            pendingSwaps = plan.swaps.size,
            pendingGifts = plan.gifts.size,
            deferredByQuota = plan.deferredByQuota,
            cardsTransferredTotal = cardsTotal,
            cardsTransferred24h = cards24h,
            valueExchangedTotal = valueTotal,
            rarityCounts = rarityCounts,
            nextQuotaFreeAt = NativeAutoTradePlanner.nextQuotaFreeAt(ledger, now),
            protectedDuplicateCount = protectedDuplicateCount,
            recentHistory = history.take(40)
        )
        cachedStatus = status
        cachedStatusAt = now
        return status
    }

    fun runCycle(manual: Boolean = false): MobileAutoTradeStatus {
        if (!running.compareAndSet(false, true)) return getStatus()
        invalidateCache()
        val strings = stringsProvider()
        val interrupted = AtomicBoolean(false)
        val candidates = store.getAccounts().filter { it.mode != AccountMode.MANUAL }
        val unsubscribe = store.addStorageListener { accountId, area, changes ->
            if (area == "local" && candidates.any { it.id == accountId } && changes.invalidatesNativePlan())
                interrupted.set(true)
        }
        try {
            val cfg = autoTradeStore.getConfig()
            if (!manual && !cfg.enabled) return getStatus()
            val accounts = candidates.filter { account ->
                val local = store.storageGet(account.id, "local", listOf("kmDashboard", "settings", AccountStore.ANDROID_SESSION_PAUSED_AT))
                val dash = local.optJSONObject("kmDashboard")
                local.optLong(AccountStore.ANDROID_SESSION_PAUSED_AT, 0) <= 0 &&
                    (manual || local.optJSONObject("settings")?.optBoolean("masterEnabled") == true) &&
                    dash?.optBoolean("authenticated") == true && !dash.optBoolean("isGuest") &&
                    local.optJSONObject("settings")?.optBoolean("dryRun") != true
            }
            fun authorized(): Boolean {
                // Every config update replaces the immutable instance, including an off/on sequence.
                return !interrupted.get() && autoTradeStore.getConfig() === cfg &&
                    accounts.all { store.getAccount(it.id)?.mode == it.mode }
            }
            if (accounts.size < 2) {
                if (manual) lastMessage = strings.needTwoAccounts
                return getStatus()
            }

            syncCollections(accounts, onlyMissing = true, ::authorized)
            if (!authorized()) return getStatus()
            var catalog = loadCatalogCached()
            if (catalog.isEmpty()) catalog = fetchAndCacheCatalog(accounts.first().id)

            val now = nowProvider()
            val states = buildStates(accounts, catalog).filter { it.authObj != null && !it.userId.isNullOrBlank() && it.owned.isNotEmpty() }
            if (states.size < 2 || catalog.isEmpty()) {
                if (manual) lastMessage = strings.syncTwoAccounts
                return getStatus()
            }

            lastRunAt = now
            val plan = NativeAutoTradePlanner.planTrades(states, catalog, collectPrices(accounts), autoTradeStore.getLedger(now), cfg, now)
            val byId = states.associateBy { it.accountId }
            var doneCount = 0
            var lastError: String? = null
            val batch = (plan.swaps.map { it as Any } + plan.gifts.map { it as Any }).take(cfg.maxTradesPerCycle)

            for (item in batch) {
                if (!authorized()) break
                if (item is NativePlannedSwap) {
                    val a = byId[item.accountAId] ?: continue
                    val b = byId[item.accountBId] ?: continue
                    val err = executeSwap(a, b, item, strings, ::authorized)
                    if (err == null) {
                        doneCount++
                        recordSwap(a, b, item)
                    } else {
                        lastError = err
                    }
                } else if (item is NativePlannedGift) {
                    val from = byId[item.fromAccountId] ?: continue
                    val to = byId[item.toAccountId] ?: continue
                    val err = executeGift(from, to, item, strings, ::authorized)
                    if (err == null) {
                        doneCount++
                        recordGift(from, to, item)
                    } else {
                        lastError = err
                        if (isQuotaErr(err)) break
                    }
                }
            }

            lastMessage = when {
                doneCount > 0 -> {
                    syncCollections(accounts, onlyMissing = false, ::authorized)
                    strings.executed(doneCount)
                }
                !lastError.isNullOrBlank() -> strings.interrupted(lastError)
                plan.deferredByQuota > 0 -> strings.deferredQuota(plan.deferredByQuota)
                else -> strings.noDuplicates
            }
            invalidateCache()
            return getStatus()
        } finally {
            unsubscribe()
            running.set(false)
            invalidateCache()
        }
    }

    private fun recordSwap(a: NativeAccountTradeState, b: NativeAccountTradeState, item: NativePlannedSwap) {
        val ts = nowProvider()
        autoTradeStore.prependHistory(
            MobileTradeHistoryEntry(
                id = "tr-$ts-${UUID.randomUUID().toString().take(4)}",
                ts = ts,
                kind = "swap",
                fromAccountId = a.accountId,
                fromAccountName = a.accountName,
                toAccountId = b.accountId,
                toAccountName = b.accountName,
                cardId = item.giveCardId,
                cardName = item.giveCardName,
                cardRarity = item.rarity,
                cardImage = item.image,
                receivedCardId = item.receiveCardId,
                receivedCardName = item.receiveCardName,
                receivedCardRarity = item.rarity,
                estimatedValue = item.estimatedValueA + item.estimatedValueB
            )
        )
        val msg = "Échange 1-pour-1 : ${item.giveCardName} ⇄ ${item.receiveCardName}"
        NativeKyaraPlanner.appendJournal(store, a.accountId, "info", msg, ts)
        NativeKyaraPlanner.appendJournal(store, b.accountId, "info", msg, ts)
    }

    private fun recordGift(from: NativeAccountTradeState, to: NativeAccountTradeState, item: NativePlannedGift) {
        val ts = nowProvider()
        autoTradeStore.appendGiftLedger(MobileGiftLedgerEntry(from.accountId, to.accountId, item.netGiftValue, ts))
        autoTradeStore.prependHistory(
            MobileTradeHistoryEntry(
                id = "tr-$ts-${UUID.randomUUID().toString().take(4)}",
                ts = ts,
                kind = "gift",
                fromAccountId = from.accountId,
                fromAccountName = from.accountName,
                toAccountId = to.accountId,
                toAccountName = to.accountName,
                cardId = item.cardId,
                cardName = item.cardName,
                cardRarity = item.rarity,
                cardImage = item.image,
                estimatedValue = item.estimatedValue,
                counterChakra = item.counterChakra,
                netGiftValue = item.netGiftValue
            )
        )
        val msg = "Transfert inter-comptes : ${item.cardName} (${from.accountName} → ${to.accountName})"
        NativeKyaraPlanner.appendJournal(store, from.accountId, "info", msg, ts)
        NativeKyaraPlanner.appendJournal(store, to.accountId, "info", msg, ts)
    }

    private fun executeSwap(a: NativeAccountTradeState, b: NativeAccountTradeState, s: NativePlannedSwap, strings: AutoTraderStrings, authorized: () -> Boolean): String? {
        val toId = s.accountBUserId ?: return strings.errRecipient
        val body = JSONObject()
            .put("toUserId", toId)
            .put("give", JSONObject().put("cards", JSONArray().put(JSONObject().put("characterId", s.giveCardId).put("qty", 1))).put("chakra", 0))
            .put("want", JSONObject().put("cards", JSONArray().put(JSONObject().put("characterId", s.receiveCardId).put("qty", 1))).put("chakra", 0))
        val created = postJson(a.authObj, "/trades", body) ?: return strings.errCreateSwap
        val tradeId = created.optJSONObject("trade")?.optString("id")?.ifBlank { null }
            ?: created.optString("id").ifBlank { null }
            ?: return strings.errMissingId
        if (!authorized()) return strings.waiting
        val accepted = postJson(b.authObj, "/trades/$tradeId/accept", JSONObject())
        if (accepted == null) {
            if (authorized()) postJson(a.authObj, "/trades/$tradeId/cancel", JSONObject())
            return strings.errAcceptSwap
        }
        return null
    }

    private fun executeGift(from: NativeAccountTradeState, to: NativeAccountTradeState, g: NativePlannedGift, strings: AutoTraderStrings, authorized: () -> Boolean): String? {
        val toId = g.toUserId ?: return strings.errRecipient
        val body = JSONObject()
            .put("toUserId", toId)
            .put("give", JSONObject().put("cards", JSONArray().put(JSONObject().put("characterId", g.cardId).put("qty", 1))).put("chakra", 0))
            .put("want", JSONObject().put("cards", JSONArray()).put("chakra", max(1, g.counterChakra)))
        val created = postJson(from.authObj, "/trades", body) ?: return strings.errCreateGift
        val tradeId = created.optJSONObject("trade")?.optString("id")?.ifBlank { null }
            ?: created.optString("id").ifBlank { null }
            ?: return strings.errMissingId
        if (!authorized()) return strings.waiting
        val accepted = postJson(to.authObj, "/trades/$tradeId/accept", JSONObject())
        if (accepted == null) {
            if (authorized()) postJson(from.authObj, "/trades/$tradeId/cancel", JSONObject())
            return strings.errAcceptGift
        }
        return null
    }

    private fun syncSisterShield(
        accounts: List<AccountRecord>,
        states: List<NativeAccountTradeState>,
        catalog: List<NativeCatalogCard>,
        cfg: MobileAutoTradeConfig
    ) {
        val shield = if (cfg.protectSisterDuplicates && states.size >= 2) {
            NativeAutoTradePlanner.computeSisterNeededIds(states, cfg.rarities, catalog)
        } else {
            accounts.associate { it.id to emptyList() }
        }
        protectedDuplicateCount = shield.values.sumOf { it.size }
        val sig = shield.entries.sortedBy { it.key }.joinToString("|") { "${it.key}:${it.value.joinToString(",")}" }
        if (sig == lastShieldSig) return
        lastShieldSig = sig
        for ((accId, ids) in shield) {
            store.storageSet(accId, "local", JSONObject().put("kmSisterNeededIds", JSONArray(ids)))
        }
    }

    private fun syncCollections(accounts: List<AccountRecord>, onlyMissing: Boolean, authorized: () -> Boolean) {
        for (acc in accounts) {
            if (!authorized()) return
            val raw = store.storageGet(acc.id, "local", listOf("kmNativeAuth", "kmOwnedIds"))
            val auth = raw.optJSONObject("kmNativeAuth") ?: continue
            val owned = raw.optJSONArray("kmOwnedIds")
            if (onlyMissing && owned != null && owned.length() > 0) continue
            val collection = getArray(auth, "/me/collection?lean=1") ?: continue
            if (!authorized()) return
            NativeKyaraEngine.syncOwnedFromCollection(store, acc.id, collection)
        }
    }

    private fun loadCatalogCached(): List<NativeCatalogCard> {
        var bestArr: JSONArray? = null
        var bestAt = -1L
        for (acc in store.getAccounts()) {
            val c = store.storageGet(acc.id, "local", "kmCatalogCache").optJSONObject("kmCatalogCache") ?: continue
            val at = c.optLong("at", 0L)
            val arr = c.optJSONArray("list")
            if (arr != null && arr.length() > 0 && at > bestAt) {
                bestAt = at
                bestArr = arr
            }
        }
        if (bestArr == null) return emptyList()
        if (bestAt == cachedCatalogAt && bestArr.length() == cachedCatalogSize && cachedCatalogList.isNotEmpty()) {
            return cachedCatalogList
        }
        val list = mutableListOf<NativeCatalogCard>()
        for (i in 0 until bestArr.length()) {
            val o = bestArr.optJSONObject(i) ?: continue
            val id = o.optInt("id", 0)
            if (id <= 0) continue
            list.add(
                NativeCatalogCard(
                    id = id,
                    name = o.optString("name").ifBlank { "Card #$id" },
                    series = o.optString("series", "Kyara"),
                    rarity = o.optString("rarity").uppercase(),
                    image = o.optString("image").ifBlank { null }
                )
            )
        }
        cachedCatalogAt = bestAt
        cachedCatalogSize = bestArr.length()
        cachedCatalogList = list
        return list
    }

    private fun fetchAndCacheCatalog(accountId: String): List<NativeCatalogCard> {
        val arr = getArray(null, "/characters") ?: return emptyList()
        val slim = JSONArray()
        val out = mutableListOf<NativeCatalogCard>()
        for (i in 0 until arr.length()) {
            val c = arr.optJSONObject(i) ?: continue
            val id = c.optInt("id", 0)
            if (id <= 0) continue
            val img = c.optString("image").ifBlank { c.optString("imageUrl") }.takeIf { it.startsWith("https://") }
            val name = c.optString("name").ifBlank { "Carte #$id" }
            val series = c.optString("series", "")
            val rar = c.optString("rarity").uppercase()
            slim.put(JSONObject().put("id", id).put("name", name).put("series", series).put("rarity", rar).apply {
                if (img != null) put("image", img)
            })
            out.add(NativeCatalogCard(id, name, series.ifBlank { "Autre" }, rar, img))
        }
        if (slim.length() > 0) {
            store.storageSet(accountId, "local", JSONObject().put("kmCatalogCache", JSONObject().put("at", nowProvider()).put("list", slim)))
        }
        return out
    }

    private fun collectPrices(accounts: List<AccountRecord>): Map<Int, Int> {
        val out = mutableMapOf<Int, Int>()
        for (acc in accounts) {
            val dups = store.storageGet(acc.id, "local", "kmDashboard").optJSONObject("kmDashboard")?.optJSONArray("duplicates") ?: continue
            for (i in 0 until dups.length()) {
                val d = dups.optJSONObject(i) ?: continue
                val cid = d.optInt("characterId", 0)
                val p = d.optDouble("median7d", d.optDouble("fairPrice", 0.0)).toInt()
                if (cid > 0 && p > 0 && !out.containsKey(cid)) out[cid] = p
            }
        }
        return out
    }

    private fun buildStates(accounts: List<AccountRecord>, catalog: List<NativeCatalogCard>): List<NativeAccountTradeState> {
        val catalogSeries = catalog.associate { it.id to it.series.ifBlank { "Autre" } }
        return accounts.filter { it.mode != AccountMode.MANUAL }.mapNotNull { acc ->
            val raw = store.storageGet(acc.id, "local", listOf("settings", "kmDashboard", "kmOwnedIds", "kmOwnedCounts", "kmPinnedCards", "kmNativeAuth", AccountStore.ANDROID_SESSION_PAUSED_AT))
            if (raw.optJSONObject("settings")?.optBoolean("dryRun", false) == true) return@mapNotNull null
            if (raw.optLong(AccountStore.ANDROID_SESSION_PAUSED_AT, 0L) > 0) return@mapNotNull null
            val dash = raw.optJSONObject("kmDashboard")
            if (dash?.optBoolean("authenticated") != true || dash.optBoolean("isGuest")) return@mapNotNull null
            val me = dash.optJSONObject("me") ?: return@mapNotNull null
            val userId = me.optString("id").takeIf { !me.isNull("id") && it.isNotBlank() } ?: return@mapNotNull null
            val owned = mutableSetOf<Int>()
            raw.optJSONArray("kmOwnedIds")?.let { arr ->
                for (i in 0 until arr.length()) arr.optInt(i, 0).takeIf { it > 0 }?.let { owned.add(it) }
            }
            val spares = mutableMapOf<Int, Int>()
            val ownedCounts = raw.optJSONObject("kmOwnedCounts")
            ownedCounts?.let { counts ->
                val it = counts.keys()
                while (it.hasNext()) {
                    val k = it.next()
                    val cid = k.toIntOrNull() ?: continue
                    val q = counts.cardNumber(k) ?: continue
                    if (cid in owned && q > 1) spares[cid] = q - 1
                }
            }
            // A stale dashboard can reduce an allowance, never restore a duplicate lost at Renaissance.
            dash.optJSONArray("duplicates")?.let { dups ->
                for (i in 0 until dups.length()) {
                    val d = dups.optJSONObject(i) ?: continue
                    val cid = d.cardNumber("characterId") ?: continue
                    if (cid !in owned) continue
                    val spare = d.cardNumber("spare")
                    if (d.optBoolean("pinned") || spare == 0) spares.remove(cid)
                    else if (spare != null && ownedCounts == null) spares[cid] = spare
                    else if (spare != null && cid in spares) spares[cid] = minOf(spares.getValue(cid), spare)
                }
            }
            raw.optJSONArray("kmPinnedCards")?.let { pins ->
                for (i in 0 until pins.length()) spares.remove(pins.optInt(i))
            }
            dash.optJSONArray("activeListings")?.let { listings ->
                for (i in 0 until listings.length()) {
                    val row = listings.optJSONObject(i) ?: continue
                    if (row.isCurrentListing(nowProvider(), alreadyFiltered = true)) spares.remove(row.optInt("characterId"))
                }
            }
            val seriesOwned = mutableMapOf<String, Int>()
            for (cid in owned) {
                val s = catalogSeries[cid] ?: "Autre"
                seriesOwned[s] = (seriesOwned[s] ?: 0) + 1
            }
            NativeAccountTradeState(acc.id, acc.name, userId, me.optInt("chakra", 0), owned, spares, seriesOwned, raw.optJSONObject("kmNativeAuth"))
        }.distinctBy { it.userId }
    }

    private fun postJson(auth: JSONObject?, path: String, body: JSONObject): JSONObject? = runCatching {
        val builder = Request.Builder()
            .url("https://kyara.games/api$path")
            .header("Accept", "application/json")
            .post(body.toString().toRequestBody("application/json; charset=utf-8".toMediaType()))
        applyAuth(builder, auth)
        httpClient.newCall(builder.build()).execute().use { resp ->
            if (!resp.isSuccessful) return null
            JSONObject(resp.body?.string().orEmpty())
        }
    }.getOrNull()

    private fun getArray(auth: JSONObject?, path: String): JSONArray? = runCatching {
        val builder = Request.Builder().url("https://kyara.games/api$path").header("Accept", "application/json").get()
        if (auth != null) applyAuth(builder, auth)
        httpClient.newCall(builder.build()).execute().use { resp ->
            if (!resp.isSuccessful) return null
            JSONArray(resp.body?.string().orEmpty())
        }
    }.getOrNull()

    private fun applyAuth(builder: Request.Builder, auth: JSONObject?) {
        if (auth == null) return
        auth.optString("token").trim().takeIf { it.isNotEmpty() }?.let { builder.header("Authorization", "Bearer $it") }
        auth.optString("deviceId").trim().takeIf { it.isNotEmpty() }?.let { builder.header("x-device-id", it) }
        auth.optString("cookie").trim().takeIf { it.isNotEmpty() }?.let { builder.header("Cookie", it) }
    }

    companion object {
        fun defaultClient(): OkHttpClient = OkHttpClient.Builder()
            .connectTimeout(15, TimeUnit.SECONDS)
            .readTimeout(25, TimeUnit.SECONDS)
            .build()

        private fun isQuotaErr(msg: String): Boolean {
            val l = msg.lowercase()
            return l.contains("quota") || l.contains("3000") || l.contains("48") || l.contains("limit")
        }
    }
}
