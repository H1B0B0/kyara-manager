package com.kyaramanager.mobile

import com.kyaramanager.mobile.core.AccountMode
import com.kyaramanager.mobile.core.AccountStore
import com.kyaramanager.mobile.core.MobileTransferCodec
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.ByteArrayOutputStream
import java.util.Base64
import java.util.zip.Deflater

class MobileTransferCodecTest {
    @get:Rule
    val tempFolder = TemporaryFolder()

    private fun compressRawB64Url(json: String): String {
        val deflater = Deflater(Deflater.DEFAULT_COMPRESSION, true)
        val input = json.toByteArray(Charsets.UTF_8)
        deflater.setInput(input)
        deflater.finish()
        val out = ByteArrayOutputStream()
        val buf = ByteArray(1024)
        while (!deflater.finished()) {
            val count = deflater.deflate(buf)
            if (count > 0) out.write(buf, 0, count)
        }
        deflater.end()
        return Base64.getUrlEncoder().withoutPadding().encodeToString(out.toByteArray())
    }

    @Test
    fun decodesSingleAndMultiPartPayloadsAndImportsMultiAccountBundle() {
        val raw = JSONObject().apply {
            put("v", 1)
            put(
                "d",
                JSONObject()
                    .put("enabled", true)
                    .put("mode", "webhook")
                    .put("webhookUrl", "https://discord.com/api/webhooks/123/abc")
                    .put("rarities", JSONArray(listOf("M", "L")))
            )
            put(
                "a",
                JSONArray()
                    .put(
                        JSONObject()
                            .put("n", "Principal PC")
                            .put("m", "silent")
                            .put(
                                "s",
                                JSONObject()
                                    .put("autoSellMode", "patient")
                                    .put("autoRecycleMaxNetByRarity", JSONObject().put("R", 5))
                                    .put("masterEnabled", true)
                            )
                            .put("p", JSONArray(listOf(12, 45)))
                            .put("w", JSONArray().put(JSONArray(listOf(101, "Gojo", "M", 1500))))
                    )
                    .put(
                        JSONObject()
                            .put("n", "Smurf PC")
                            .put("m", "hybrid")
                            .put("s", JSONObject().put("loopIntervalSec", 90))
                            .put("p", JSONArray(listOf(99)))
                    )
            )
        }.toString()

        val b64 = compressRawB64Url(raw)
        val mid = b64.length / 2
        val chunk1 = "${MobileTransferCodec.PREFIX}1/2:${b64.substring(0, mid)}"
        val chunk2 = "${MobileTransferCodec.PREFIX}2/2:${b64.substring(mid)}"

        val assembler = MobileTransferCodec.ChunkAssembler()
        val step1 = assembler.accept(chunk2) // Out-of-order scan must work too!
        assertTrue(step1 is MobileTransferCodec.ChunkAssembler.Result.Incomplete)

        val step2 = assembler.accept(chunk1)
        assertTrue(step2 is MobileTransferCodec.ChunkAssembler.Result.Complete)
        val bundle = (step2 as MobileTransferCodec.ChunkAssembler.Result.Complete).bundle
        assertEquals(2, bundle.accounts.size)
        assertFalse(bundle.accounts[0].settings.has("masterEnabled"))

        val store = AccountStore(tempFolder.newFolder("qr-import"))
        val res = store.importMobileTransferBundle(bundle)
        assertTrue(res.ok)
        assertEquals(2, res.accountsImported)
        assertEquals(3, res.pinnedCount)
        assertEquals(1, res.wishlistCount)
        assertTrue(res.discordImported)

        val accounts = store.getAccounts()
        assertEquals(2, accounts.size)
        assertEquals("Principal PC", accounts[0].name)
        assertEquals(AccountMode.SILENT, accounts[0].mode)
        assertEquals("Smurf PC", accounts[1].name)
        assertEquals(AccountMode.HYBRID, accounts[1].mode)

        val acc0Local = store.storageGet(accounts[0].id, "local", listOf("settings", "kmPinnedCards", "kmWishlist"))
        assertEquals("patient", acc0Local.getJSONObject("settings").getString("autoSellMode"))
        assertEquals(5, acc0Local.getJSONObject("settings").getJSONObject("autoRecycleMaxNetByRarity").getInt("R"))
        assertEquals(2, acc0Local.getJSONArray("kmPinnedCards").length())
        assertEquals(101, acc0Local.getJSONArray("kmWishlist").getJSONObject(0).getInt("characterId"))
        assertTrue(store.getDiscordConfig().enabled)
    }
}
