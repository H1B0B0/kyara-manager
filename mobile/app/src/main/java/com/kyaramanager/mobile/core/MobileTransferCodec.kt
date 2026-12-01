package com.kyaramanager.mobile.core

import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.util.Base64
import java.util.TreeMap
import java.util.zip.Inflater

data class MobileTransferAccount(
    val name: String,
    val mode: AccountMode,
    val settings: JSONObject,
    val pinnedCards: List<Int>,
    val wishlist: JSONArray
)

data class MobileTransferBundle(
    val accounts: List<MobileTransferAccount>,
    val discord: DiscordConfig? = null
)

data class MobileTransferImportResult(
    val ok: Boolean,
    val error: String? = null,
    val accountsImported: Int = 0,
    val pinnedCount: Int = 0,
    val wishlistCount: Int = 0,
    val discordImported: Boolean = false,
    val needsMoreChunks: Boolean = false,
    val chunkIndex: Int = 0,
    val chunkTotal: Int = 0
)

sealed interface ParsedTransferChunk {
    data class Single(val payloadB64: String) : ParsedTransferChunk
    data class Multi(val index: Int, val total: Int, val sliceB64: String) : ParsedTransferChunk
}

object MobileTransferCodec {
    const val PREFIX = "KM-SYNC1:"
    private const val MAX_UNCOMPRESSED_BYTES = 512 * 1024
    private val MULTI_REGEX = Regex("^(\\d+)/(\\d+):([A-Za-z0-9_-]+)$")

    fun parseQrChunk(raw: String): ParsedTransferChunk? {
        val trimmed = raw.trim()
        if (!trimmed.startsWith(PREFIX)) return null
        val body = trimmed.removePrefix(PREFIX).trim()
        if (body.isEmpty()) return null
        val m = MULTI_REGEX.matchEntire(body)
        if (m != null) {
            val idx = m.groupValues[1].toIntOrNull() ?: return null
            val total = m.groupValues[2].toIntOrNull() ?: return null
            val slice = m.groupValues[3]
            if (idx < 1 || total < 2 || total > 24 || idx > total || slice.isEmpty()) return null
            return ParsedTransferChunk.Multi(idx, total, slice)
        }
        return ParsedTransferChunk.Single(body)
    }

    fun decodePayload(b64Url: String): MobileTransferBundle {
        val compressed = Base64.getUrlDecoder().decode(b64Url.trim())
        val jsonBytes = inflateRaw(compressed)
        val root = JSONObject(String(jsonBytes, Charsets.UTF_8))
        val version = root.optInt("v", 0)
        if (version != 1) {
            throw IllegalArgumentException("Version de transfert non supportée ($version).")
        }

        val accArr = root.optJSONArray("a") ?: throw IllegalArgumentException("Aucun compte trouvé dans le transfert.")
        val accounts = mutableListOf<MobileTransferAccount>()
        for (i in 0 until accArr.length()) {
            val obj = accArr.optJSONObject(i) ?: continue
            val name = obj.optString("n").trim().ifEmpty { "Compte ${i + 1}" }
            val mode = AccountMode.fromWire(obj.optString("m"))
            val rawSettings = obj.optJSONObject("s") ?: JSONObject()
            val sanitizedSettings = JSONObject(rawSettings.toString()).apply { remove("masterEnabled") }

            val pinned = mutableListOf<Int>()
            val seenPinned = HashSet<Int>()
            obj.optJSONArray("p")?.let { pArr ->
                for (j in 0 until pArr.length()) {
                    val cid = pArr.optInt(j, -1)
                    if (cid > 0 && seenPinned.add(cid)) pinned.add(cid)
                }
            }

            val wishlist = JSONArray()
            obj.optJSONArray("w")?.let { wArr ->
                for (j in 0 until wArr.length()) {
                    val item = wArr.opt(j)
                    when (item) {
                        is JSONArray -> {
                            val cid = item.optInt(0, -1)
                            if (cid > 0) {
                                val wObj = JSONObject()
                                    .put("characterId", cid)
                                    .put("name", item.optString(1))
                                    .put("rarity", item.optString(2, "C"))
                                val maxPrice = item.optInt(3, 0)
                                if (maxPrice > 0) wObj.put("maxPrice", maxPrice)
                                wishlist.put(wObj)
                            }
                        }
                        is JSONObject -> wishlist.put(item)
                    }
                }
            }

            accounts.add(MobileTransferAccount(name, mode, sanitizedSettings, pinned, wishlist))
        }

        if (accounts.isEmpty()) {
            throw IllegalArgumentException("Aucun compte valide dans le transfert.")
        }

        val discord = root.optJSONObject("d")?.let { ExtensionMigration.discordFromJson(it) }
        return MobileTransferBundle(accounts = accounts, discord = discord)
    }

    private fun inflateRaw(compressed: ByteArray): ByteArray {
        val inflater = Inflater(true)
        return try {
            inflater.setInput(compressed)
            val out = ByteArrayOutputStream()
            val buf = ByteArray(4096)
            var total = 0
            while (!inflater.finished()) {
                val count = inflater.inflate(buf)
                if (count == 0) {
                    if (inflater.needsInput() || inflater.needsDictionary()) break
                } else {
                    total += count
                    if (total > MAX_UNCOMPRESSED_BYTES) {
                        throw IllegalArgumentException("Transfert trop volumineux.")
                    }
                    out.write(buf, 0, count)
                }
            }
            out.toByteArray()
        } finally {
            inflater.end()
        }
    }

    class ChunkAssembler {
        private var expectedTotal = 0
        private val parts = TreeMap<Int, String>()

        @Synchronized
        fun reset() {
            expectedTotal = 0
            parts.clear()
        }

        @Synchronized
        fun accept(raw: String): Result {
            return when (val parsed = parseQrChunk(raw)) {
                null -> Result.Invalid("Ce QR code n'est pas un transfert Kyara Desktop (préfixe KM-SYNC1 manquant).")
                is ParsedTransferChunk.Single -> {
                    reset()
                    runCatching { decodePayload(parsed.payloadB64) }.fold(
                        onSuccess = { Result.Complete(it) },
                        onFailure = { Result.Invalid(it.message ?: "Code de transfert corrompu.") }
                    )
                }
                is ParsedTransferChunk.Multi -> {
                    if (expectedTotal != parsed.total) {
                        expectedTotal = parsed.total
                        parts.clear()
                    }
                    parts[parsed.index] = parsed.sliceB64
                    if (parts.size < expectedTotal) {
                        Result.Incomplete(collected = parts.size, total = expectedTotal)
                    } else {
                        val joined = (1..expectedTotal).joinToString("") { parts[it] ?: "" }
                        reset()
                        runCatching { decodePayload(joined) }.fold(
                            onSuccess = { Result.Complete(it) },
                            onFailure = { Result.Invalid(it.message ?: "Code multi-QR corrompu.") }
                        )
                    }
                }
            }
        }

        sealed interface Result {
            data class Incomplete(val collected: Int, val total: Int) : Result
            data class Complete(val bundle: MobileTransferBundle) : Result
            data class Invalid(val reason: String) : Result
        }
    }
}
