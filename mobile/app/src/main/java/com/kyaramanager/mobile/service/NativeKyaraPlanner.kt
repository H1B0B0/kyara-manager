package com.kyaramanager.mobile.service

import com.kyaramanager.mobile.core.AccountStore
import com.kyaramanager.mobile.core.BoosterSettings
import com.kyaramanager.mobile.core.cardNumber
import com.kyaramanager.mobile.core.collectionId
import com.kyaramanager.mobile.core.collectionQuantity
import com.kyaramanager.mobile.core.countField
import com.kyaramanager.mobile.core.isCurrentListing
import org.json.JSONArray
import org.json.JSONObject
import java.util.UUID
import kotlin.math.max
import kotlin.math.min

data class NativeBoosterPlan(
    val packId: String,
    val packName: String,
    val count: Int
)

data class NativeRecycleCandidate(
    val characterId: Int,
    val name: String,
    val rarity: String,
    val qty: Int,
    val verdictReason: String
)

/**
 * Pure planning helpers & AccountStore snapshot persistence shared by NativeKyaraEngine.
 */
object NativeKyaraPlanner {
    const val GUARANTEED_MYTHIC_PITY = 249

    // Only the fresh bootstrap counter can establish that a guaranteed draw is ready.
    fun currentPity(bootstrap: JSONObject): Int? =
        (bootstrap.optJSONObject("me") ?: bootstrap).countField("pity")

    private fun usesProtectedDailySettings(settings: JSONObject): Boolean =
        !BoosterSettings.isCustom(settings) &&
            settings.optBoolean("autoOpenPitySniper", true) &&
            (!settings.optBoolean("autoOpenUseBonusPacks", false) || !settings.optBoolean("autoOpenDailyPack", true))

    private fun recommendedMythicPackId(cachedDashboard: JSONObject?): String? =
        cachedDashboard?.optJSONObject("boosters")?.optJSONObject("recommendedPity")?.let {
            it.optString("packId").ifBlank { it.optString("id") }.trim().takeIf(String::isNotEmpty)
        }

    fun shouldReserveMythic(cachedDashboard: JSONObject?, settings: JSONObject): Boolean =
        usesProtectedDailySettings(settings) && recommendedMythicPackId(cachedDashboard) == "daily"

    fun selectNativeBoosterPlan(
        bootstrap: JSONObject,
        cachedDashboard: JSONObject?,
        settings: JSONObject,
        dailyOnly: Boolean,
        nowMs: Long = System.currentTimeMillis()
    ): NativeBoosterPlan? {
        if (settings.has("masterEnabled") && settings.opt("masterEnabled") != true) return null
        if (!settings.optBoolean("autoBoosterEnabled", settings.optBoolean("autoOpenEnabled", true))) return null
        if (BoosterSettings.isCustom(settings)) {
            // Daily is a separate first pass. Strict mode must never authorize both passes.
            if (dailyOnly != (BoosterSettings.target(settings) == "daily")) return null
            return NativeBoosterPolicy.strict(bootstrap, cachedDashboard, settings, nowMs).plan
        }
        val me = bootstrap.optJSONObject("me") ?: bootstrap
        val packsState = bootstrap.optJSONObject("packs")
        val grants = me.optJSONObject("grants") ?: JSONObject()
        val cachedAll = cachedDashboard?.optJSONObject("boosters")?.optJSONArray("all") ?: JSONArray()
        fun remaining(packId: String): Int? {
            val limit = packsState?.optJSONObject("limits")?.optJSONObject(packId) ?: return null
            return if (limit.isNull("left")) null else limit.countField("left") ?: 0
        }

        if (dailyOnly) {
            // Match the WebView/extension guard, including when a cached dashboard still marks it ready.
            if (!settings.optBoolean("autoOpenUseBonusPacks", false) || !settings.optBoolean("autoOpenDailyPack", true)) return null
            if (settings.optBoolean("autoOpenPitySniper", true) &&
                (currentPity(bootstrap) ?: -1) >= GUARANTEED_MYTHIC_PITY &&
                recommendedMythicPackId(cachedDashboard) != "daily") return null
            val dailyLimitLeft = remaining("daily") ?: -1
            if (dailyLimitLeft == 0) return null
            val dailyReady = dailyLimitLeft > 0 ||
                grants.optInt("daily", 0) > 0 ||
                (dailyLimitLeft == -1 && findPackInArray(cachedAll, "daily")?.optBoolean("canOpenNow", false) == true)
            if (!dailyReady) return null
            val name = findPackInArray(cachedAll, "daily")?.optString("name")?.ifBlank { null } ?: "Pack du jour"
            return NativeBoosterPlan("daily", name, 1)
        }

        val freePacks = max(0, me.optInt("freePacks", me.optInt("freeBoosters", 0)))
        val freeMax = max(1, me.optInt("freePacksMax", 10))
        val goldenIn = if (me.has("goldenIn") && !me.isNull("goldenIn")) me.optInt("goldenIn", -1) else -1
        val pity = me.optInt("pity", 0)
        val boostersObj = cachedDashboard?.optJSONObject("boosters")
        // The daily pack has its own guarded pass. An older cache may still rank it first.
        fun regularTarget(pack: JSONObject?): JSONObject? = pack?.takeUnless {
            it.optString("packId", it.optString("id")) == "daily"
        }
        val firstRegularPack = (0 until cachedAll.length()).asSequence()
            .mapNotNull { regularTarget(cachedAll.optJSONObject(it)) }.firstOrNull()

        val baseTarget = when {
            settings.optBoolean("renaissanceFocusEnabled", false) ->
                regularTarget(boostersObj?.optJSONObject("recommendedRenaissance")) ?: firstRegularPack
            settings.optString("autoBoosterStrategy") == "ev" || settings.optString("autoOpenMode") == "recommended_ev" ->
                regularTarget(boostersObj?.optJSONObject("recommendedEv")) ?: firstRegularPack
            else -> firstRegularPack ?: regularTarget(boostersObj?.optJSONObject("recommendedNew"))
        }

        var target = baseTarget
        val isGoldenNext = goldenIn == 1 || (goldenIn < 0 && boostersObj?.optBoolean("isGoldenNext", false) == true)
        val isPityNear = pity >= 249 || (currentPity(bootstrap) == null && boostersObj?.optBoolean("isPityNear", false) == true)
        if (isGoldenNext && settings.optBoolean("autoOpenGoldenSniper", true) && !isPityNear) {
            regularTarget(boostersObj?.optJSONObject("recommendedGolden"))?.takeIf {
                it.optBoolean("goldenEligible", true)
            }?.let { target = it }
        }
        if (isPityNear && settings.optBoolean("autoOpenPitySniper", true)) {
            regularTarget(boostersObj?.optJSONObject("recommendedPity"))?.let { target = it }
        }
        if (target == null) return null
        val targetId = target.optString("packId", target.optString("id"))
        if (targetId.isBlank() || targetId == "daily") return null

        val useBonus = settings.optBoolean("autoOpenUseBonusPacks", false)
        val usesFree = target.optBoolean("usesFreePacks", true)
        val grantOnly = target.optBoolean("grantOnly", false)
        if (!useBonus && (grantOnly || !usesFree)) return null

        val grantCount = if (useBonus) grants.countField(targetId) ?: 0 else 0
        val left = remaining(targetId)
        if (left == 0 || (grantOnly && grantCount == 0)) return null
        val regular = if (usesFree && !grantOnly) {
            val reserve = max(0, settings.optInt("autoBoosterReserveFree", 0))
            val bonus = if (useBonus) me.countField("bonusPacks") ?: 0 else 0
            (freePacks.toLong() - reserve).coerceAtLeast(0) + bonus
        } else if (!grantOnly && target.countField("chakraPrice") == 0) {
            left?.toLong() ?: 0L
        } else 0L
        val avail = (regular + grantCount).coerceAtMost((left ?: Int.MAX_VALUE).toLong()).toInt()
        val minBatch = settings.optInt("autoOpenMinBatch", 1).coerceIn(1, 10)
        val isSniperExact = (isGoldenNext && settings.optBoolean("autoOpenGoldenSniper", true)) ||
            (pity >= 249 && settings.optBoolean("autoOpenPitySniper", true))
        if (avail <= 0 || (avail < minBatch && freePacks < freeMax && !isSniperExact)) return null

        var count = min(10, avail)
        val baseId = baseTarget?.optString("packId", baseTarget.optString("id")).orEmpty()
        if (isSniperExact && baseId.isNotBlank() && baseId != targetId) {
            count = 1
        } else if (goldenIn > 1 && settings.optBoolean("autoOpenGoldenSniper", true)) {
            val goldenPackId = boostersObj?.optJSONObject("recommendedGolden")?.optString("packId").orEmpty()
            if (goldenPackId.isNotBlank() && goldenPackId != targetId) {
                count = max(1, min(count, goldenIn - 1))
            }
        }
        if (settings.optBoolean("autoOpenPitySniper", true)) {
            val recommendation = recommendedMythicPackId(cachedDashboard)
            val current = currentPity(bootstrap)
            if (recommendation == "daily" && current == null) return null
            if (current != null && current >= GUARANTEED_MYTHIC_PITY) {
                if (recommendation != targetId) return null
                count = 1
            } else if (current != null && recommendation != targetId) {
                count = min(count, GUARANTEED_MYTHIC_PITY - current)
            }
        }
        val packName = target.optString("name").ifBlank { targetId }
        return NativeBoosterPlan(targetId, packName, count)
    }

    fun selectSafeRecycleCandidates(
        collection: JSONArray,
        activeListings: JSONArray,
        cachedDashboard: JSONObject?,
        pinnedIds: Set<Int>,
        settings: JSONObject,
        nowMs: Long = System.currentTimeMillis()
    ): List<NativeRecycleCandidate> {
        if (!settings.optBoolean("autoRecycleEnabled", true)) return emptyList()
        val activeByChar = mutableMapOf<Int, Int>()
        for (i in 0 until activeListings.length()) {
            val l = activeListings.optJSONObject(i) ?: return emptyList()
            if (l.optString("status").isBlank()) return emptyList()
            if (!l.isCurrentListing(nowMs)) continue
            val cid = (l.optJSONObject("character")?.cardNumber("id") ?: l.cardNumber("characterId"))
                ?.takeIf { it > 0 } ?: return emptyList()
            val qty = l.collectionQuantity()?.takeIf { it > 0 } ?: return emptyList()
            activeByChar[cid] = ((activeByChar[cid] ?: 0).toLong() + qty).coerceAtMost(Int.MAX_VALUE.toLong()).toInt()
        }

        val allowedRarities = mutableSetOf<String>()
        val rArr = settings.optJSONArray("autoRecycleRarities")
        if (rArr != null) {
            for (i in 0 until rArr.length()) allowedRarities.add(rArr.optString(i).uppercase())
        } else {
            allowedRarities.addAll(listOf("C", "U", "R"))
        }

        val cachedByChar = mutableMapOf<Int, JSONObject>()
        val dupArr = cachedDashboard?.optJSONArray("duplicates")
        if (dupArr != null) {
            for (i in 0 until dupArr.length()) {
                val d = dupArr.optJSONObject(i) ?: continue
                val cid = d.cardNumber("characterId") ?: continue
                if (cid > 0) cachedByChar[cid] = d
            }
        }

        val keepCopies = max(1, settings.optInt("autoRecycleKeepCopies", 1))
        val thresholds = settings.optJSONObject("autoRecycleMaxNetByRarity")
        val turboEnabled = settings.optBoolean("autoSellTurboLiquidity", false)
        val turboCap = settings.optDouble("autoSellTurboMaxNetProfit", 4.0)
            .takeIf { it.isFinite() && it >= 0 } ?: 4.0
        val out = mutableListOf<NativeRecycleCandidate>()
        val seen = mutableSetOf<Int>()
        for (i in 0 until collection.length()) {
            val entry = collection.optJSONObject(i) ?: continue
            val cid = entry.collectionId() ?: continue
            if (!seen.add(cid)) return emptyList()
            if (cid in pinnedIds || entry.optBoolean("pinned", false)) continue
            val count = entry.collectionQuantity() ?: continue
            val listed = activeByChar[cid] ?: 0
            val locked = when {
                !entry.isNull("locked") -> entry.cardNumber("locked") ?: continue
                !entry.isNull("lockedQty") -> entry.cardNumber("lockedQty") ?: continue
                else -> 0
            }
            val available = (count.toLong() - keepCopies - listed - locked).coerceAtLeast(0L).toInt()
            val freeCopies = if (entry.isNull("recyclable")) available
                else min(available, entry.cardNumber("recyclable") ?: continue)
            if (freeCopies <= 0) continue

            val cached = cachedByChar[cid] ?: continue
            if (cached.optBoolean("pinned", false)) continue
            val rarity = cached.optString("rarity").uppercase()
            if (rarity !in allowedRarities || rarity !in setOf("C", "U", "R", "E")) continue
            if (cached.has("canAutoRecycle") && !cached.optBoolean("canAutoRecycle")) continue
            if (cached.optString("verdict") != "RECYCLER" &&
                (cached.has("verdict") || !cached.optBoolean("canAutoRecycle"))) continue

            val customCap = thresholds?.optDouble(rarity)?.takeIf {
                it.isFinite() && it > 0 && rarity in allowedRarities && rarity != "L" && rarity != "M"
            }
            val usesTurbo = turboEnabled && cached.optJSONObject("sellProfile")?.optBoolean("turbo", true) != false
            val netCap = customCap ?: turboCap.takeIf { usesTurbo }
            if (netCap != null) {
                val fees = cached.optJSONObject("fees")
                val saleNet = fees?.optDouble("recycleSaleNet", fees.optDouble("netProceeds")) ?: Double.NaN
                if (!saleNet.isFinite() || saleNet < 0 || saleNet > netCap) continue
            }

            val name = cached.optString("name").ifBlank { "Carte #$cid" }
            out.add(NativeRecycleCandidate(cid, name, rarity, freeCopies, cached.optString("verdictReason")))
        }
        return out
    }

    fun syncBootstrapSnapshot(store: AccountStore, accountId: String, bootstrap: JSONObject, nowMs: Long) {
        val me = bootstrap.optJSONObject("me") ?: bootstrap
        val previous = store.storageGet(accountId, "local", "kmDashboard").optJSONObject("kmDashboard")
        val previousId = previous?.optJSONObject("me")?.optString("id")
        val cur = previous?.takeIf { previousId.isNullOrBlank() || previousId == me.optString("id") } ?: JSONObject()
        val curMe = cur.optJSONObject("me") ?: JSONObject()
        curMe.put("id", me.opt("id"))
        curMe.put("pseudo", me.optString("pseudo").ifBlank { me.optJSONObject("discord")?.optString("username") ?: curMe.optString("pseudo", "Joueur") })
        val rawAvatar = me.optJSONObject("discord")?.optString("avatar")
            ?.takeIf { it.isNotBlank() }
            ?: me.optString("avatar").takeIf { it.isNotBlank() }
            ?: me.optString("avatarUrl").takeIf { it.isNotBlank() }
        val avatarUrl = when {
            rawAvatar == null -> null
            rawAvatar.startsWith("https://") || rawAvatar.startsWith("http://") -> rawAvatar
            rawAvatar.startsWith("/") -> "https://kyara.games$rawAvatar"
            else -> null
        }
        if (avatarUrl != null) curMe.put("avatar", avatarUrl)
        curMe.put("chakra", me.optInt("chakra", curMe.optInt("chakra", 0)))
        curMe.put("freePacks", me.optInt("freePacks", me.optInt("freeBoosters", 0)))
        curMe.put("freePacksMax", me.optInt("freePacksMax", 10))
        curMe.put("bonusPacks", me.optInt("bonusPacks", 0))
        curMe.put("pity", me.optInt("pity", 0))
        if (me.has("marketLimits")) curMe.put("marketLimits", me.optJSONObject("marketLimits"))
        if (me.has("goldenIn") && !me.isNull("goldenIn")) curMe.put("goldenIn", me.optInt("goldenIn"))
        if (cur.has("boosters")) {
            val counters = JSONObject()
            for (key in listOf("id", "freePacks", "freePacksMax", "bonusPacks", "goldenIn", "pity", "grants")) {
                if (me.has(key)) counters.put(key, me.opt(key))
            }
            cur.put("nativeBoosterState", JSONObject().put("me", counters)
                .put("packs", JSONObject().put("limits", bootstrap.optJSONObject("packs")?.optJSONObject("limits"))))
        }
        cur.put("updatedAt", nowMs)
        cur.put("authenticated", true)
        cur.put("isGuest", false)
        cur.put("me", curMe)
        bootstrap.optJSONObject("progress")?.let { cur.put("claimableMissions", it.optInt("claimable", 0)) }
        store.storageSet(accountId, "local", JSONObject().put("kmDashboard", cur))
    }

    fun appendJournal(store: AccountStore, accountId: String, kind: String, text: String, nowMs: Long) {
        val cur = store.storageGet(accountId, "local", "kmJournal").optJSONArray("kmJournal") ?: JSONArray()
        val entry = JSONObject()
            .put("id", "$nowMs-${UUID.randomUUID().toString().take(5)}")
            .put("ts", nowMs)
            .put("at", nowMs)
            .put("kind", kind)
            .put("type", kind)
            .put("text", text)
            .put("message", text)
        val next = JSONArray().put(entry)
        for (i in 0 until min(199, cur.length())) {
            cur.optJSONObject(i)?.let { next.put(it) }
        }
        store.storageSet(accountId, "local", JSONObject().put("kmJournal", next))
    }

    fun incrementCumulativeStats(
        store: AccountStore,
        accountId: String,
        nowMs: Long,
        boosters: Int = 0,
        newCards: Int = 0,
        mythics: Int = 0,
        legendaries: Int = 0,
        recycled: Int = 0,
        chakraFromRecycle: Int = 0
    ) {
        val cur = store.storageGet(accountId, "local", "kmCumulativeStats").optJSONObject("kmCumulativeStats") ?: JSONObject()
        cur.put("boostersOpenedCount", cur.optInt("boostersOpenedCount", 0) + boosters)
        cur.put("newCardsPulledCount", cur.optInt("newCardsPulledCount", 0) + newCards)
        cur.put("mythicsPulledCount", cur.optInt("mythicsPulledCount", 0) + mythics)
        cur.put("legendariesPulledCount", cur.optInt("legendariesPulledCount", 0) + legendaries)
        cur.put("cardsRecycled", cur.optInt("cardsRecycled", 0) + recycled)
        cur.put("chakraFromRecycle", cur.optInt("chakraFromRecycle", 0) + chakraFromRecycle)
        if (!cur.has("startedAt")) cur.put("startedAt", nowMs)
        store.storageSet(accountId, "local", JSONObject().put("kmCumulativeStats", cur))
    }

    fun recordBestPulls(
        store: AccountStore,
        accountId: String,
        cards: List<JSONObject>,
        packName: String,
        pullId: String,
        nowMs: Long
    ) {
        val eligible = cards.filter { c ->
            val r = c.optString("rarity", "C").uppercase()
            r in setOf("M", "L", "E", "R") || c.optBoolean("isNew", false)
        }
        if (eligible.isEmpty()) return
        val cur = store.storageGet(accountId, "local", "kmBestPulls").optJSONArray("kmBestPulls") ?: JSONArray()
        val seenOcc = mutableMapOf<Int, Int>()
        val additions = mutableListOf<JSONObject>()
        for (c in eligible) {
            val cid = c.optInt("id", c.optInt("characterId", 0))
            if (cid <= 0) continue
            val occ = seenOcc.getOrDefault(cid, 0)
            seenOcc[cid] = occ + 1
            additions.add(
                JSONObject()
                    .put("characterId", cid)
                    .put("name", c.optString("name").ifBlank { "Carte #$cid" })
                    .put("rarity", c.optString("rarity", "C").uppercase())
                    .put("series", c.optString("series", "Autre"))
                    .put("packName", packName)
                    .put("medianPrice", c.optInt("medianPrice", 0))
                    .put("isNew", c.optBoolean("isNew", false))
                    .put("image", c.optString("image", ""))
                    .put("pulledAt", nowMs)
                    .put("pullId", pullId)
                    .put("occurrenceIndex", occ)
                    .put("isManual", false)
            )
        }
        if (additions.isEmpty()) return
        val next = JSONArray()
        additions.forEach { next.put(it) }
        for (i in 0 until min(199 - additions.size, cur.length())) {
            cur.optJSONObject(i)?.let { next.put(it) }
        }
        store.storageSet(accountId, "local", JSONObject().put("kmBestPulls", next))
    }

    fun formatAdventGift(gift: JSONObject?): String {
        if (gift == null) return "Cadeau de l'Avent"
        val parts = mutableListOf<String>()
        val chakra = gift.optInt("chakra", 0)
        if (chakra > 0) parts.add("+$chakra ◆")
        val bonusPacks = gift.optInt("bonusPacks", 0)
        if (bonusPacks > 0) parts.add("Boosters bonus x$bonusPacks")
        gift.optJSONObject("grant")?.let { g ->
            val cnt = max(1, g.optInt("count", 1))
            val pack = g.optString("pack")
            val lbl = if (pack == "golden") "Booster doré" else g.optString("name").ifBlank { pack.ifBlank { "Booster spécial" } }
            parts.add("${cnt}x $lbl")
        }
        val tickets = gift.optInt("tickets", 0)
        if (tickets > 0) parts.add("$tickets tickets arcade")
        gift.optJSONObject("regen")?.let { parts.add("Régén. +${it.optInt("pct", 0)}% (${it.optInt("hours", 0)}h)") }
        gift.optJSONObject("stock")?.let { parts.add("Stock +${it.optInt("plus", 0)} (${it.optInt("hours", 0)}h)") }
        val replays = gift.optInt("replays", 0)
        if (replays > 0) parts.add("Relance gratuite x$replays")
        val noDup = gift.optInt("noDup", 0)
        if (noDup > 0) parts.add("Anti-doublon x$noDup")
        val title = gift.optString("title").trim()
        if (title.isNotEmpty()) parts.add("Titre « $title »")
        gift.optJSONObject("badge")?.let { b ->
            val lbl = b.optString("label").ifBlank { b.optString("kanji") }
            if (lbl.isNotBlank()) parts.add("Badge $lbl")
        }
        gift.optJSONObject("frame")?.let { f ->
            val lbl = f.optString("label")
            if (lbl.isNotBlank()) parts.add("Cadre $lbl")
        }
        val cardBack = gift.optString("cardBack").trim()
        if (cardBack.isNotEmpty()) parts.add("Dos $cardBack")
        return if (parts.isEmpty()) "Cadeau de l'Avent" else parts.joinToString(", ")
    }

    private fun findPackInArray(arr: JSONArray, packId: String): JSONObject? {
        for (i in 0 until arr.length()) {
            val o = arr.optJSONObject(i) ?: continue
            if (o.optString("packId") == packId || o.optString("id") == packId) return o
        }
        return null
    }
}
