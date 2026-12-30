package com.kyaramanager.mobile.core

import org.json.JSONObject

enum class BoosterWait {
    PAUSED, EMPTY, MISSING, STALE, UNKNOWN, EXHAUSTED, UNAVAILABLE, DAILY, BONUS, RESERVE, BATCH, MYTHIC, GOLDEN
}

data class BoosterOption(val id: String, val name: String, val waiting: BoosterWait? = null)

data class BoosterSelection(
    val custom: Boolean = false,
    val packId: String? = null,
    val packs: List<BoosterOption> = emptyList(),
    val waiting: BoosterWait? = null,
    val automatic: BoosterOption? = null,
    val playerId: String? = null
)

/** The extension, imports and the native pilot share these per-profile settings. */
internal object BoosterSettings {
    private val automaticModes = setOf("recommended_new", "recommended_ev", "auto", "renaissance")

    fun isCustom(settings: JSONObject): Boolean {
        if (settings.has("autoOpenMode")) return settings.optString("autoOpenMode") !in automaticModes
        val orphan = settings.opt("autoOpenCustomPackId")
        return orphan != null && orphan !== JSONObject.NULL && orphan != ""
    }

    fun target(settings: JSONObject): String? {
        if (settings.optString("autoOpenMode") !in setOf("custom", "strict")) return null
        return (settings.opt("autoOpenCustomPackId") as? String)?.takeIf {
            it.isNotBlank() && it == it.trim() && it != "." && it != ".."
        }
    }

    // Unknown modes and orphaned IDs require a new explicit choice, never an Auto fallback.
    fun normalize(settings: JSONObject) {
        if (!isCustom(settings)) return
        val id = target(settings)
        settings.put("autoOpenMode", "custom").put("autoOpenCustomPackId", id.orEmpty())
    }

    fun automaticMode(settings: JSONObject): String =
        if (settings.optString("autoBoosterStrategy") == "ev" || settings.optString("autoOpenMode") == "recommended_ev")
            "recommended_ev" else "recommended_new"
}
