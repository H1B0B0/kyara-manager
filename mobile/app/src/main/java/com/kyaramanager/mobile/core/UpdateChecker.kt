package com.kyaramanager.mobile.core

import okhttp3.OkHttpClient
import okhttp3.Request
import org.json.JSONObject
import java.util.concurrent.TimeUnit

interface UpdateHttpClient {
    fun get(url: String): Pair<Int, String>
}

class OkHttpUpdateClient(
    private val client: OkHttpClient = OkHttpClient.Builder()
        .connectTimeout(6, TimeUnit.SECONDS)
        .readTimeout(8, TimeUnit.SECONDS)
        .build()
) : UpdateHttpClient {
    override fun get(url: String): Pair<Int, String> {
        val req = Request.Builder()
            .url(url)
            .header("Accept", "application/vnd.github+json")
            .header("User-Agent", "KyaraManagerMobile")
            .build()
        client.newCall(req).execute().use { resp ->
            return Pair(resp.code, resp.body?.string() ?: "")
        }
    }
}

class UpdateChecker(
    private val currentVersion: String,
    private val httpClient: UpdateHttpClient = OkHttpUpdateClient()
) {
    private fun unavailable() = UpdateInfo(false, currentVersion, currentVersion, null, null, checkFailed = true)

    fun checkForUpdate(): UpdateInfo {
        return try {
            val (code, body) = httpClient.get(RELEASE_API_URL)
            if (code !in 200..299 || body.isBlank()) {
                return unavailable()
            }
            parseReleaseJson(body)
        } catch (_: Exception) {
            unavailable()
        }
    }

    fun parseReleaseJson(rawJson: String): UpdateInfo {
        val json = JSONObject(rawJson)
        val title = json.optString("name", "")
        val tagName = json.optString("tag_name", "")
        if (json.optBoolean("draft") || json.optBoolean("prerelease") ||
            (tagName.isNotBlank() && tagName != "mobile-latest" && !tagName.matches(Regex("""mobile-v\d+\.\d+\.\d+""")))) {
            return unavailable()
        }
        val publishedVersion = extractVersion(tagName) ?: extractVersion(title)
        val htmlUrl = json.optString("html_url").takeIf { it.startsWith("https://") }
        val notes = parseReleaseNotes(json.optString("body", ""))

        var candidate: UpdateInfo? = null
        val assets = json.optJSONArray("assets")
        if (assets != null) {
            for (i in 0 until assets.length()) {
                val asset = assets.optJSONObject(i) ?: continue
                val name = asset.optString("name", "")
                val dl = asset.optString("browser_download_url", "")
                if (!name.endsWith(".apk", ignoreCase = true) || name.contains("debug", ignoreCase = true)) continue
                if (!dl.startsWith("https://github.com/H1B0B0/kyara-manager/releases/download/") ||
                    dl.substringAfterLast('/') != name) continue
                val assetVersion = extractVersion(name)
                // The rolling release may retain the previous APK while it is being replaced.
                if (publishedVersion != null && assetVersion != null && assetVersion != publishedVersion) continue
                val version = assetVersion ?: publishedVersion ?: continue
                if (candidate != null && compareSemver(version, candidate.latestVersion) <= 0) continue
                candidate = UpdateInfo(
                    hasUpdate = compareSemver(version, currentVersion) > 0,
                    currentVersion = currentVersion,
                    latestVersion = version,
                    downloadUrl = dl,
                    releaseNotesUrl = htmlUrl,
                    apkSizeBytes = asset.optLong("size", 0L).takeIf { it > 0L },
                    releaseNotes = notes
                )
            }
        }

        return candidate ?: unavailable()
    }

    companion object {
        const val RELEASE_API_URL =
            "https://api.github.com/repos/H1B0B0/kyara-manager/releases/tags/mobile-latest"
        const val RELEASES_PAGE_URL =
            "https://github.com/H1B0B0/kyara-manager/releases/tag/mobile-latest"

        private val VERSION_RE = Regex("v?(\\d+\\.\\d+\\.\\d+)")

        fun extractVersion(text: String?): String? =
            text?.let { VERSION_RE.find(it)?.groupValues?.getOrNull(1) }

        fun parseReleaseNotes(body: String?): List<String> {
            if (body.isNullOrBlank()) return emptyList()
            val urlOnly = Regex("^https?://\\S+$", RegexOption.IGNORE_CASE)
            return body.lineSequence()
                .map { raw ->
                    raw.trim()
                        .removePrefix("- ")
                        .removePrefix("* ")
                        .removePrefix("• ")
                        .replace(Regex("^#+\\s*"), "")
                        .replace("`", "")
                        .replace("**", "")
                        .trim()
                }
                .filter { line ->
                    line.length >= 6 &&
                        !urlOnly.matches(line) &&
                        !line.startsWith("---") &&
                        !line.startsWith("sha256", ignoreCase = true)
                }
                .distinct()
                .take(4)
                .toList()
        }

        fun compareSemver(a: String, b: String): Int {
            val pa = a.substringBefore("-").split(".").map { it.toIntOrNull() ?: 0 }
            val pb = b.substringBefore("-").split(".").map { it.toIntOrNull() ?: 0 }
            for (i in 0 until maxOf(pa.size, pb.size)) {
                val va = pa.getOrElse(i) { 0 }
                val vb = pb.getOrElse(i) { 0 }
                if (va != vb) return va.compareTo(vb)
            }
            return 0
        }
    }
}
