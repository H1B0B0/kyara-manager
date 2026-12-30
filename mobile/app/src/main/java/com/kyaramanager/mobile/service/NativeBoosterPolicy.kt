package com.kyaramanager.mobile.service

import com.kyaramanager.mobile.core.AccountMode
import com.kyaramanager.mobile.core.AccountStore
import com.kyaramanager.mobile.core.BoosterOption
import com.kyaramanager.mobile.core.BoosterSelection
import com.kyaramanager.mobile.core.BoosterSettings
import com.kyaramanager.mobile.core.BoosterWait
import com.kyaramanager.mobile.core.countField
import org.json.JSONObject
import java.time.Instant
import kotlin.math.min

/** The UI and the headless engine use the same eligibility and protection checks. */
internal object NativeBoosterPolicy {
    private const val MAX_AGE_MS = 120_000L
    private const val GUARANTEED = NativeKyaraPlanner.GUARANTEED_MYTHIC_PITY

    data class Decision(val plan: NativeBoosterPlan? = null, val wait: BoosterWait? = null)

    private fun blocked(reason: BoosterWait) = Decision(wait = reason)

    private fun packId(pack: JSONObject?): String? =
        (pack?.opt("packId") as? String)?.takeIf { it.isNotBlank() && it == it.trim() && it != "." && it != ".." }

    private fun choices(boosters: JSONObject?): Map<String, JSONObject> {
        val all = boosters?.optJSONArray("all") ?: return emptyMap()
        val byId = linkedMapOf<String, JSONObject>()
        val duplicates = mutableSetOf<String>()
        for (index in 0 until all.length()) {
            val pack = all.optJSONObject(index) ?: continue
            val id = packId(pack) ?: continue
            if (byId.put(id, pack) != null) duplicates.add(id)
        }
        duplicates.forEach { byId.remove(it) }
        return byId
    }

    private fun fresh(boosters: JSONObject, me: JSONObject, nowMs: Long): Boolean {
        val stamp = boosters.opt("observedAt") as? Number ?: return false
        val observed = stamp.toLong()
        if (stamp.toDouble() != observed.toDouble() || observed <= 0 || observed > nowMs ||
            nowMs - observed > MAX_AGE_MS) return false
        val owner = boosters.opt("accountId") as? String ?: return false
        return owner.isNotBlank() && !me.isNull("id") && owner == me.optString("id")
    }

    fun strict(bootstrap: JSONObject, dashboard: JSONObject?, settings: JSONObject, nowMs: Long): Decision {
        val id = BoosterSettings.target(settings) ?: return blocked(BoosterWait.EMPTY)
        if (settings.opt("masterEnabled") != true || !settings.optBoolean("autoBoosterEnabled",
                settings.optBoolean("autoOpenEnabled", true))) return blocked(BoosterWait.PAUSED)
        val boosters = dashboard?.optJSONObject("boosters") ?: return blocked(BoosterWait.STALE)
        if (dashboard.opt("authenticated") != true || dashboard.optBoolean("isGuest") ||
            dashboard.optJSONObject("me")?.optString("id") != boosters.opt("accountId")) return blocked(BoosterWait.STALE)
        return decide(id, choices(boosters)[id], boosters, bootstrap, settings, nowMs)
    }

    private fun decide(
        id: String, pack: JSONObject?, boosters: JSONObject, bootstrap: JSONObject, settings: JSONObject, nowMs: Long
    ): Decision {
        val me = bootstrap.optJSONObject("me") ?: bootstrap
        if (!fresh(boosters, me, nowMs)) return blocked(BoosterWait.STALE)
        if (pack == null) return blocked(BoosterWait.MISSING)
        val daily = id == "daily"
        val useBonus = settings.opt("autoOpenUseBonusPacks") == true
        if (daily && (!useBonus || settings.opt("autoOpenDailyPack") != true)) return blocked(BoosterWait.DAILY)
        if (!pack.isNull("schedule")) {
            val schedule = pack.optJSONObject("schedule") ?: return blocked(BoosterWait.UNKNOWN)
            val active = runCatching {
                val start = Instant.parse(schedule.getString("start")).toEpochMilli()
                val end = Instant.parse(schedule.getString("end")).toEpochMilli()
                nowMs >= start && nowMs < end
            }.getOrNull() ?: return blocked(BoosterWait.UNKNOWN)
            if (!active) return blocked(BoosterWait.UNAVAILABLE)
        }

        if (pack.opt("costKnown") != true || pack.opt("quotaKnown") != true) return blocked(BoosterWait.UNKNOWN)
        val usesFree = pack.opt("usesFreePacks") as? Boolean ?: return blocked(BoosterWait.UNKNOWN)
        val grantOnly = pack.opt("grantOnly") as? Boolean ?: return blocked(BoosterWait.UNKNOWN)
        val price = pack.countField("chakraPrice") ?: return blocked(BoosterWait.UNKNOWN)
        val limited = (pack.opt("limited") as? Boolean ?: return blocked(BoosterWait.UNKNOWN)) ||
            !pack.isNull("dailyLeft")
        val limits = bootstrap.optJSONObject("packs")?.optJSONObject("limits") ?: return blocked(BoosterWait.UNKNOWN)
        val left = if (daily || limited || limits.has(id)) {
            val limit = limits.optJSONObject(id) ?: return blocked(BoosterWait.UNKNOWN)
            val remaining = limit.countField("left") ?: return blocked(BoosterWait.UNKNOWN)
            if (!limit.isNull("perDay") && remaining > (limit.countField("perDay") ?: return blocked(BoosterWait.UNKNOWN))) {
                return blocked(BoosterWait.UNKNOWN)
            }
            if (daily || limited) min(remaining, pack.countField("dailyLeft") ?: return blocked(BoosterWait.UNKNOWN))
            else remaining
        } else Int.MAX_VALUE
        if (left == 0) return blocked(BoosterWait.EXHAUSTED)
        if (pack.opt("canOpenNow") != true) return blocked(BoosterWait.UNAVAILABLE)
        if (!useBonus && (grantOnly || !usesFree)) return blocked(BoosterWait.BONUS)

        val pity = me.countField("pity")
        val goldenIn = me.countField("goldenIn")
        val protectMythic = settings.opt("autoOpenPitySniper") != false
        val protectGolden = settings.opt("autoOpenGoldenSniper") != false
        if (protectMythic && (boosters.opt("pityKnown") != true || pity == null || pity > GUARANTEED)) {
            return blocked(BoosterWait.UNKNOWN)
        }
        if (protectGolden && (boosters.opt("goldenKnown") != true || goldenIn == null)) return blocked(BoosterWait.UNKNOWN)
        val mythicNow = protectMythic && pity == GUARANTEED
        val goldenNow = protectGolden && goldenIn != null && goldenIn <= 1
        if (mythicNow && packId(boosters.optJSONObject("recommendedPity")) != id) return blocked(BoosterWait.MYTHIC)
        if (goldenNow && (packId(boosters.optJSONObject("recommendedGolden")) != id ||
                pack.opt("goldenEligible") == false)) return blocked(BoosterWait.GOLDEN)

        val grants = me.optJSONObject("grants")
        val granted = if (useBonus && grants?.has(id) == true) {
            grants.countField(id) ?: return blocked(BoosterWait.UNKNOWN)
        } else 0
        if (grantOnly && granted == 0) return blocked(BoosterWait.EXHAUSTED)
        val regular = if (usesFree && !grantOnly) me.countField("freePacks") ?: return blocked(BoosterWait.UNKNOWN) else 0
        val bonus = if (usesFree && !grantOnly && useBonus && me.has("bonusPacks")) {
            me.countField("bonusPacks") ?: return blocked(BoosterWait.UNKNOWN)
        } else 0
        val reserve = if (settings.has("autoBoosterReserveFree")) {
            settings.countField("autoBoosterReserveFree") ?: return blocked(BoosterWait.UNKNOWN)
        } else 0
        val freeDaily = if (!usesFree && !grantOnly && price == 0 && left != Int.MAX_VALUE) left else 0
        val stock = (regular - reserve).coerceAtLeast(0).toLong() + granted + bonus + freeDaily
        val openable = pack.countField("openableFreeCount") ?: return blocked(BoosterWait.UNKNOWN)
        val available = minOf(stock, left.toLong(), openable.toLong()).toInt()
        if (available == 0) return blocked(if (regular > 0 && reserve >= regular) BoosterWait.RESERVE else BoosterWait.EXHAUSTED)
        val minBatch = settings.optInt("autoOpenMinBatch", 1).coerceIn(1, 10)
        val full = regular >= (me.countField("freePacksMax") ?: 10).coerceAtLeast(1)
        if (!daily && !full && !mythicNow && !goldenNow && available < minBatch) return blocked(BoosterWait.BATCH)

        var count = if (daily || mythicNow || goldenNow) 1 else min(10, available)
        if (protectMythic && pity != null && pity < GUARANTEED) count = min(count, GUARANTEED - pity)
        if (protectGolden && goldenIn != null && goldenIn > 1) count = min(count, goldenIn - 1)
        return Decision(NativeBoosterPlan(id, pack.optString("name").ifBlank { id }, count))
    }

    // Only the WebView supplies a complete catalog. A native bootstrap can update the
    // counters and remaining quotas, but must never renew the catalog's observedAt.
    fun selection(local: JSONObject, mode: AccountMode, nowMs: Long): BoosterSelection {
        val settings = local.optJSONObject("settings") ?: JSONObject()
        val custom = BoosterSettings.isCustom(settings)
        val target = BoosterSettings.target(settings)
        val dashboard = local.optJSONObject("kmDashboard")
        val boosters = dashboard?.optJSONObject("boosters") ?: JSONObject()
        val me = dashboard?.optJSONObject("me") ?: JSONObject()
        val catalog = choices(boosters)
        val paused = mode == AccountMode.MANUAL || settings.opt("masterEnabled") != true ||
            !settings.optBoolean("autoBoosterEnabled", settings.optBoolean("autoOpenEnabled", true)) ||
            local.optLong(AccountStore.ANDROID_SESSION_PAUSED_AT, 0) > 0 ||
            dashboard?.opt("authenticated") != true || dashboard.optBoolean("isGuest")
        val bootstrap = dashboard?.optJSONObject("nativeBoosterState") ?: run {
            val limits = JSONObject()
            for ((id, pack) in catalog) {
                if (pack.opt("limited") == true || id == "daily") limits.put(id, JSONObject().put("left", pack.opt("dailyLeft")))
            }
            JSONObject().put("me", me).put("packs", JSONObject().put("limits", limits))
        }
        val packs = catalog.map { (id, pack) ->
            val wait = decide(id, pack, boosters, bootstrap, settings, nowMs).wait
            BoosterOption(id, pack.optString("name").ifBlank { id }, wait)
        }
        val auto = JSONObject(settings.toString()).put("autoOpenMode", BoosterSettings.automaticMode(settings))
            .put("autoOpenCustomPackId", "")
        val plan = if (paused) null else NativeKyaraPlanner.selectNativeBoosterPlan(bootstrap, dashboard, auto, true, nowMs)
            ?: NativeKyaraPlanner.selectNativeBoosterPlan(bootstrap, dashboard, auto, false, nowMs)
        val waiting = when {
            paused -> BoosterWait.PAUSED
            !custom -> if (NativeKyaraPlanner.shouldReserveMythic(dashboard, settings) &&
                NativeKyaraPlanner.currentPity(bootstrap) == GUARANTEED) BoosterWait.MYTHIC else null
            target == null -> BoosterWait.EMPTY
            !fresh(boosters, me, nowMs) -> BoosterWait.STALE
            else -> if (target !in catalog) BoosterWait.MISSING else packs.first { it.id == target }.waiting
        }
        val playerId = if (me.isNull("id")) null else me.optString("id").takeIf { it.isNotBlank() }
        return BoosterSelection(custom, target, packs, waiting, plan?.let { BoosterOption(it.packId, it.packName) }, playerId)
    }
}
