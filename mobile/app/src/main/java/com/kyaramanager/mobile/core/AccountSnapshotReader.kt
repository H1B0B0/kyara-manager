package com.kyaramanager.mobile.core

import org.json.JSONArray
import org.json.JSONObject

object AccountSnapshotReader {
    fun readSummaryStats(map: JSONObject): AccountSummaryStats {
        val dash = map.optJSONObject("kmDashboard")
        val settings = map.optJSONObject("settings")
        val me = dash?.optJSONObject("me")
        val activeListings = dash?.optJSONArray("activeListings")
        val collectionStats = dash?.optJSONObject("collectionStats")
        val status = dash?.optJSONObject("status")

        val isGuest = dash?.optBoolean("isGuest", false) ?: false
        val auth = dash?.optBoolean("authenticated", false) ?: false
        val pseudo = me?.optString("pseudo")?.takeIf { it.isNotBlank() }
            ?: me?.optString("username")?.takeIf { it.isNotBlank() }
        val discordId = me?.optString("discordId")?.takeIf { it.isNotBlank() }
            ?: me?.optJSONObject("discord")?.optString("id")?.takeIf { it.isNotBlank() }
        val avatarUrl = normalizeAvatarUrl(me?.optString("avatar"), discordId)
            ?: normalizeAvatarUrl(me?.optString("avatarUrl"), discordId)
            ?: normalizeAvatarUrl(me?.optJSONObject("discord")?.optString("avatar"), discordId)
        val freePacks = me?.optInt("freePacks", me.optInt("freeBoosters", 0)) ?: 0
        val freeMax = maxOf(1, me?.optInt("freePacksMax", 10) ?: 10)
        val bonusPacks = maxOf(0, me?.optInt("bonusPacks", 0) ?: 0)
        val now = System.currentTimeMillis()
        val listingLimit = me?.optJSONObject("marketLimits")?.countField("listings") ?: 10
        val listingsMax = (settings?.optInt("autoSellMaxListings", 10) ?: 10).coerceAtLeast(1).coerceAtMost(listingLimit)
        val sounds = dash?.optJSONObject("sounds")?.takeIf { auth && !isGuest && me != null }?.let {
            val owned = it.countField("owned") ?: return@let null
            val total = it.countField("total") ?: return@let null
            val notes = it.countField("notes") ?: return@let null
            if (owned <= total) SoundCollection(owned, total, notes) else null
        }

        return AccountSummaryStats(
            chakra = me?.optInt("chakra", 0) ?: 0,
            boostersCount = freePacks,
            boostersMax = freeMax,
            bonusPacks = bonusPacks,
            marketActive = activeListings?.let { rows ->
                (0 until rows.length()).count { rows.optJSONObject(it)?.isCurrentListing(now, alreadyFiltered = true) == true }
            } ?: 0,
            marketMax = listingsMax,
            marketListingLimit = listingLimit,
            sounds = sounds,
            pity = me?.optInt("pity", 0) ?: 0,
            ownedCount = collectionStats?.optInt("uniqueOwned", 0) ?: 0,
            totalCatalog = collectionStats?.optInt("catalogSize", 0) ?: 0,
            pseudo = pseudo,
            avatarUrl = avatarUrl,
            authenticated = auth && !isGuest && me != null,
            isGuest = isGuest,
            masterEnabled = settings?.optBoolean("masterEnabled", false) ?: false,
            lastAction = status?.optString("lastAction") ?: "",
            lastCycleAt = status?.optLong("lastCycleAt", 0L) ?: 0L
        )
    }

    fun readPulls(map: JSONObject, accountId: String, accountName: String): List<PullEntry> {
        val arr = map.optJSONArray("kmBestPulls") ?: return emptyList()
        val list = mutableListOf<PullEntry>()
        for (i in 0 until arr.length()) {
            val o = arr.optJSONObject(i) ?: continue
            val cid = o.optInt("characterId", 0)
            if (cid <= 0) continue
            list.add(
                PullEntry(
                    accountId = accountId,
                    accountName = accountName,
                    characterId = cid,
                    name = o.optString("name").ifBlank { "Carte #$cid" },
                    rarity = o.optString("rarity", "C").uppercase(),
                    series = o.optString("series", "Autre"),
                    packName = o.optString("packName", "Booster"),
                    medianPrice = o.optInt("medianPrice", 0),
                    isNew = o.optBoolean("isNew", false),
                    image = normalizeAssetUrl(o.optString("image")),
                    pulledAt = o.optLong("pulledAt", 0L),
                    pullId = o.optString("pullId").takeIf { it.isNotBlank() },
                    pullFingerprint = o.optString("pullFingerprint").takeIf { it.isNotBlank() },
                    occurrenceIndex = o.optInt("occurrenceIndex", 0),
                    isManual = o.optBoolean("isManual", false)
                )
            )
        }
        return list
    }

    fun readJournal(map: JSONObject, accountId: String, accountName: String): List<JournalEntry> {
        val arr = map.optJSONArray("kmJournal") ?: return emptyList()
        val list = mutableListOf<JournalEntry>()
        for (i in 0 until arr.length()) {
            val o = arr.optJSONObject(i) ?: continue
            list.add(
                JournalEntry(
                    id = "${accountId}_${i}_${o.optLong("at", 0L)}",
                    accountId = accountId,
                    accountName = accountName,
                    at = o.optLong("at", 0L),
                    kind = o.optString("kind", "info"),
                    text = o.optString("text").ifBlank { o.optString("message") },
                    detail = o.optString("detail", "")
                )
            )
        }
        return list
    }

    private fun normalizeAvatarUrl(raw: String?, discordId: String?): String? {
        val direct = normalizeAssetUrl(raw)
        if (direct != null) return direct
        val hash = raw?.trim().orEmpty()
        if (hash.isNotEmpty() && !discordId.isNullOrBlank() && Regex("^[A-Za-z0-9_.-]{16,}$").matches(hash)) {
            val ext = if (hash.startsWith("a_")) "gif" else "png"
            return "https://cdn.discordapp.com/avatars/$discordId/$hash.$ext?size=128"
        }
        return null
    }

    private fun normalizeAssetUrl(raw: String?): String? {
        val v = raw?.trim().orEmpty()
        return when {
            v.isEmpty() -> null
            v.startsWith("https://") || v.startsWith("http://") -> v
            v.startsWith("/") -> "https://kyara.games$v"
            else -> null
        }
    }
}
