package com.kyaramanager.mobile.core

import org.json.JSONObject
import java.time.Instant

// Snapshot refreshes within the same profile are normal. A logout, session change or
// revoked permission invalidates the plan even if a subsequent update resumes it.
internal fun StorageChangesMap.invalidatesNativePlan(): Boolean {
    if ("settings" in this || "kmNativeAuth" in this || "kmPinnedCards" in this ||
        AccountStore.ANDROID_SESSION_PAUSED_AT in this) return true
    val dashboard = get("kmDashboard") ?: return false
    val next = dashboard.second as? JSONObject ?: return true
    val previousId = (dashboard.first as? JSONObject)?.optJSONObject("me")?.optString("id")
    return !next.optBoolean("authenticated") || next.optBoolean("isGuest") ||
        (!previousId.isNullOrBlank() && previousId != next.optJSONObject("me")?.optString("id"))
}

// JSONObject.optInt truncates fractional values and can wrap an oversized identifier.
internal fun JSONObject.countField(key: String): Int? {
    val value = opt(key) as? Number ?: return null
    val count = value.toInt()
    return count.takeIf { it >= 0 && value.toDouble() == it.toDouble() }
}

internal fun JSONObject.cardNumber(key: String): Int? =
    countField(key) ?: (opt(key) as? String)?.takeIf { text -> text.all { it in '0'..'9' } }?.toIntOrNull()

internal fun JSONObject.collectionId(): Int? =
    cardNumber(if (isNull("characterId")) "id" else "characterId")?.takeIf { it > 0 }

private val quantityKeys = arrayOf("qty", "count", "quantity")

internal fun JSONObject.collectionQuantity(): Int? {
    var quantity: Int? = null
    for (key in quantityKeys) {
        if (!has(key)) continue
        val value = cardNumber(key) ?: return null
        if (quantity != null && quantity != value) return null
        quantity = value
    }
    return quantity ?: 1
}

internal fun JSONObject.isCurrentListing(nowMs: Long, alreadyFiltered: Boolean = false): Boolean {
    val status = optString("status")
    if (status != "active" && status != "pending" && !(alreadyFiltered && status.isBlank())) return false
    // Unknown expiry still reserves its copies.
    val end = optString("endsAt").takeIf { it.isNotBlank() } ?: return true
    return runCatching { Instant.parse(end).toEpochMilli() > nowMs }.getOrDefault(true)
}
