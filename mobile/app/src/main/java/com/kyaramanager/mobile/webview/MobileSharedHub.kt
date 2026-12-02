package com.kyaramanager.mobile.webview

import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicLong

/**
 * Shared public-market GET cache and global 429 cooldown across all mobile accounts
 * so multiple accounts on the same device/IP avoid redundant calls or bursting into rate limits.
 */
class MobileSharedHub(
    private val nowProvider: () -> Long = { System.currentTimeMillis() }
) {
    private data class CacheEntry(
        val dataJson: String,
        val expiresAtMs: Long,
        val cachedAtMs: Long
    )

    private val cache = ConcurrentHashMap<String, CacheEntry>()
    private val cooldownUntilMs = AtomicLong(0L)

    fun get(path: String): String? {
        val ttl = resolveTtlMs(path) ?: return null
        if (ttl <= 0L) return null
        val entry = cache[path] ?: return null
        val now = nowProvider()
        if (entry.expiresAtMs <= now) {
            cache.remove(path, entry)
            return null
        }
        return entry.dataJson
    }

    fun put(path: String, dataJson: String) {
        val ttl = resolveTtlMs(path) ?: return
        if (dataJson.isBlank() || dataJson == "null") return
        val now = nowProvider()
        if (cache.size >= MAX_ENTRIES) {
            evictExpiredOrOldest(now)
        }
        cache[path] = CacheEntry(
            dataJson = dataJson,
            expiresAtMs = now + ttl,
            cachedAtMs = now
        )
    }

    fun reportCooldown(untilMs: Long, nowMs: Long = nowProvider()) {
        val clamped = untilMs.coerceAtMost(nowMs + MAX_COOLDOWN_WINDOW_MS)
        if (clamped <= nowMs) return
        cooldownUntilMs.accumulateAndGet(clamped) { prev, next -> maxOf(prev, next) }
    }

    fun getCooldownUntil(): Long = cooldownUntilMs.get()

    fun getCooldownRemainingMs(nowMs: Long = nowProvider()): Long {
        val rem = cooldownUntilMs.get() - nowMs
        return if (rem > 0L) rem else 0L
    }

    private fun evictExpiredOrOldest(now: Long) {
        val it = cache.entries.iterator()
        while (it.hasNext()) {
            val e = it.next()
            if (e.value.expiresAtMs <= now) it.remove()
        }
        while (cache.size >= MAX_ENTRIES) {
            val oldest = cache.entries.minByOrNull { it.value.cachedAtMs }?.key ?: break
            cache.remove(oldest)
        }
    }

    companion object {
        private const val MAX_ENTRIES = 400
        private const val MAX_COOLDOWN_WINDOW_MS = 120_000L
        private val PACK_CHARS_RE = Regex("^/packs/[^/]+/characters$")

        fun resolveTtlMs(path: String): Long? = when {
            path == "/characters" || PACK_CHARS_RE.matches(path) -> 30L * 60L * 1000L
            path.startsWith("/market/prices/") -> 3L * 60L * 1000L
            path.startsWith("/market/listings?") || path.startsWith("/market/buy-orders?characterId=") -> 25L * 1000L
            else -> null
        }
    }
}
