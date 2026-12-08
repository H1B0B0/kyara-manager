package com.kyaramanager.mobile.service

import com.kyaramanager.mobile.core.AutoTradeStore
import com.kyaramanager.mobile.core.MobileAutoTradeConfig
import com.kyaramanager.mobile.core.MobileGiftLedgerEntry
import org.json.JSONObject
import kotlin.math.max
import kotlin.math.min

data class NativeCatalogCard(
    val id: Int,
    val name: String,
    val series: String,
    val rarity: String,
    val image: String? = null
)

data class NativeAccountTradeState(
    val accountId: String,
    val accountName: String,
    val userId: String?,
    val chakra: Int,
    val owned: MutableSet<Int>,
    val spares: MutableMap<Int, Int>,
    val seriesOwned: Map<String, Int>,
    val authObj: JSONObject? = null
)

data class NativePlannedSwap(
    val accountAId: String,
    val accountAName: String,
    val accountAUserId: String?,
    val giveCardId: Int,
    val giveCardName: String,
    val accountBId: String,
    val accountBName: String,
    val accountBUserId: String?,
    val receiveCardId: Int,
    val receiveCardName: String,
    val rarity: String,
    val estimatedValueA: Int,
    val estimatedValueB: Int,
    val image: String?
)

data class NativePlannedGift(
    val fromAccountId: String,
    val fromAccountName: String,
    val toAccountId: String,
    val toAccountName: String,
    val toUserId: String?,
    val cardId: Int,
    val cardName: String,
    val rarity: String,
    val estimatedValue: Int,
    val counterChakra: Int,
    val netGiftValue: Int,
    val image: String?,
    val priority: Double
)

data class NativeTradePlan(
    val swaps: List<NativePlannedSwap>,
    val gifts: List<NativePlannedGift>,
    val deferredByQuota: Int,
    val quotaUsed48h: Int,
    val quotaLimit48h: Int
)

object NativeAutoTradePlanner {
    private val RARITY_RANK = mapOf("M" to 6, "L" to 5, "E" to 4, "R" to 3, "U" to 2, "C" to 1)
    private val DEFAULT_PRICES = mapOf("M" to 400, "L" to 90, "E" to 25, "R" to 10, "U" to 5, "C" to 3)

    fun rollingUsage(
        ledger: List<MobileGiftLedgerEntry>,
        fromAccountId: String? = null,
        nowMs: Long = System.currentTimeMillis()
    ): Int {
        val cutoff = nowMs - AutoTradeStore.GIFT_WINDOW_MS
        return ledger
            .filter { it.ts > cutoff && it.ts <= nowMs && (fromAccountId == null || it.fromAccountId == fromAccountId) }
            .sumOf { max(0, it.netGiftValue) }
    }

    fun nextQuotaFreeAt(ledger: List<MobileGiftLedgerEntry>, nowMs: Long = System.currentTimeMillis()): Long? {
        val cutoff = nowMs - AutoTradeStore.GIFT_WINDOW_MS
        val oldest = ledger.filter { it.ts > cutoff && it.ts <= nowMs && it.netGiftValue > 0 }.minOfOrNull { it.ts } ?: return null
        return oldest + AutoTradeStore.GIFT_WINDOW_MS
    }

    fun computeSisterNeededIds(
        states: List<NativeAccountTradeState>,
        allowedRarities: List<String>,
        catalog: List<NativeCatalogCard>
    ): Map<String, List<Int>> {
        if (states.size < 2) return states.associate { it.accountId to emptyList() }
        val allowed = allowedRarities.map { it.uppercase() }.toSet()
        val rarById = catalog.associate { it.id to it.rarity.uppercase() }
        val out = linkedMapOf<String, List<Int>>()
        for (acc in states) {
            val others = states.filter { it.accountId != acc.accountId }
            val ids = acc.spares.filterValues { it > 0 }.keys.filter { cid ->
                val r = rarById[cid]
                (r == null || r in allowed) && others.any { !it.owned.contains(cid) }
            }.sorted()
            out[acc.accountId] = ids
        }
        return out
    }

    fun planTrades(
        statesInput: List<NativeAccountTradeState>,
        catalog: List<NativeCatalogCard>,
        pricesById: Map<Int, Int>,
        ledger: List<MobileGiftLedgerEntry>,
        cfg: MobileAutoTradeConfig,
        nowMs: Long = System.currentTimeMillis()
    ): NativeTradePlan {
        val states = statesInput.map { it.copy(owned = it.owned.toMutableSet(), spares = it.spares.toMutableMap()) }
        val synced = states.filter { it.owned.isNotEmpty() }
        val safeLimit = cfg.safeGiftLimit48h.coerceIn(100, 3000)
        if (synced.size < 2 || catalog.isEmpty()) {
            return NativeTradePlan(emptyList(), emptyList(), 0, rollingUsage(ledger, null, nowMs), safeLimit)
        }
        val allowed = cfg.rarities.map { it.uppercase() }.toSet().ifEmpty { RARITY_RANK.keys }
        val seriesTotals = catalog.groupingBy { it.series.ifBlank { "Autre" } }.eachCount()

        val pairs = mutableListOf<Pair<Int, Int>>()
        for (i in synced.indices) for (j in i + 1 until synced.size) pairs.add(i to j)
        val prioId = cfg.priorityAccountId?.takeIf { it.isNotBlank() }
        if (prioId != null) {
            pairs.sortByDescending { (ia, ib) -> if (synced[ia].accountId == prioId || synced[ib].accountId == prioId) 1 else 0 }
        }

        val swaps = mutableListOf<NativePlannedSwap>()
        for ((ia, ib) in pairs) {
            val a = synced[ia]
            val b = synced[ib]
            for (rar in listOf("M", "L", "E", "R", "U", "C")) {
                if (rar !in allowed) continue
                val aGives = catalog.filter { it.rarity == rar && (a.spares[it.id] ?: 0) > 0 && !b.owned.contains(it.id) }
                val bGives = catalog.filter { it.rarity == rar && (b.spares[it.id] ?: 0) > 0 && !a.owned.contains(it.id) }
                for (k in 0 until min(aGives.size, bGives.size)) {
                    val ca = aGives[k]
                    val cb = bGives[k]
                    a.spares[ca.id] = (a.spares[ca.id] ?: 1) - 1
                    b.spares[cb.id] = (b.spares[cb.id] ?: 1) - 1
                    a.owned.add(cb.id)
                    b.owned.add(ca.id)
                    swaps.add(
                        NativePlannedSwap(
                            accountAId = a.accountId, accountAName = a.accountName, accountAUserId = a.userId,
                            giveCardId = ca.id, giveCardName = ca.name,
                            accountBId = b.accountId, accountBName = b.accountName, accountBUserId = b.userId,
                            receiveCardId = cb.id, receiveCardName = cb.name,
                            rarity = rar,
                            estimatedValueA = pricesById[ca.id] ?: DEFAULT_PRICES[rar] ?: 5,
                            estimatedValueB = pricesById[cb.id] ?: DEFAULT_PRICES[rar] ?: 5,
                            image = ca.image
                        )
                    )
                }
            }
        }

        val cands = mutableListOf<NativePlannedGift>()
        if (cfg.allowGifts) {
            for (receiver in synced) {
                if (receiver.chakra < cfg.minCounterChakra) continue
                for (card in catalog) {
                    val rar = card.rarity.uppercase()
                    if (rar !in allowed || receiver.owned.contains(card.id)) continue
                    val donor = synced.firstOrNull { it.accountId != receiver.accountId && (it.spares[card.id] ?: 0) > 0 } ?: continue
                    val totalInSeries = seriesTotals[card.series.ifBlank { "Autre" }] ?: 1
                    val pctAfter = ((receiver.seriesOwned[card.series.ifBlank { "Autre" }] ?: 0) + 1) * 100.0 / totalInSeries
                    val est = pricesById[card.id] ?: DEFAULT_PRICES[rar] ?: 5
                    val net = max(0, est - cfg.minCounterChakra)
                    val prioBonus = if (prioId != null && receiver.accountId == prioId) 5000.0 else 0.0
                    val score = prioBonus + pctAfter * 10.0 + (RARITY_RANK[rar] ?: 1) * 5.0
                    cands.add(
                        NativePlannedGift(
                            fromAccountId = donor.accountId, fromAccountName = donor.accountName,
                            toAccountId = receiver.accountId, toAccountName = receiver.accountName, toUserId = receiver.userId,
                            cardId = card.id, cardName = card.name, rarity = rar,
                            estimatedValue = est, counterChakra = max(1, cfg.minCounterChakra), netGiftValue = net,
                            image = card.image, priority = score
                        )
                    )
                }
            }
        }
        cands.sortWith(compareByDescending<NativePlannedGift> { it.priority }.thenBy { it.netGiftValue })

        val gifts = mutableListOf<NativePlannedGift>()
        var deferred = 0
        val donorUsed = mutableMapOf<String, Int>()
        val byId = synced.associateBy { it.accountId }
        for (g in cands) {
            val donor = byId[g.fromAccountId] ?: continue
            val receiver = byId[g.toAccountId] ?: continue
            if ((donor.spares[g.cardId] ?: 0) <= 0 || receiver.owned.contains(g.cardId) || receiver.chakra < g.counterChakra) continue
            val used = donorUsed[donor.accountId] ?: rollingUsage(ledger, donor.accountId, nowMs)
            if (used + g.netGiftValue > safeLimit) {
                deferred++
                continue
            }
            donorUsed[donor.accountId] = used + g.netGiftValue
            donor.spares[g.cardId] = (donor.spares[g.cardId] ?: 1) - 1
            receiver.owned.add(g.cardId)
            gifts.add(g)
        }
        val totalUsed = rollingUsage(ledger, null, nowMs) + gifts.sumOf { it.netGiftValue }
        return NativeTradePlan(swaps, gifts, deferred, totalUsed, safeLimit)
    }
}
