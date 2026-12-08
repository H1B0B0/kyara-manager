package com.kyaramanager.mobile

import com.kyaramanager.mobile.core.AccountStore
import com.kyaramanager.mobile.core.DiscordConfig
import com.kyaramanager.mobile.core.DiscordDropNotifier
import com.kyaramanager.mobile.core.DiscordHttpTransport
import com.kyaramanager.mobile.core.PullEntry
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

class DiscordDropNotifierTest {
    @get:Rule
    val tempFolder = TemporaryFolder()

    @Test
    fun deduplicatesRepeatedMythicDropsAndFiltersCdnImages() {
        val store = AccountStore(tempFolder.newFolder("discord"))
        store.updateDiscordConfig(
            DiscordConfig(
                enabled = true,
                mode = "webhook",
                webhookUrl = "https://discord.com/api/webhooks/123456789/abcdef_token",
                rarities = listOf("M", "L")
            )
        )

        val postedPayloads = mutableListOf<String>()
        val fakeTransport = object : DiscordHttpTransport {
            override fun postJson(url: String, headers: Map<String, String>, jsonBody: String): DiscordHttpTransport.HttpResponse {
                if (url.contains("graphql.anilist.co")) {
                    return DiscordHttpTransport.HttpResponse(
                        200,
                        """{"data":{"Character":{"image":{"large":"https://s4.anilist.co/file/anilistcdn/character/large/b9901.png"}}}}"""
                    )
                }
                postedPayloads.add(jsonBody)
                return DiscordHttpTransport.HttpResponse(204, "")
            }
        }

        val localDrops = mutableListOf<String>()
        var nowMs = 1_750_000_000_000L
        val notifier = DiscordDropNotifier(
            store = store,
            transport = fakeTransport,
            nowProvider = { nowMs },
            onLocalDropAlert = { localDrops.add(it.name) }
        )

        val firstPull = JSONArray().put(
            JSONObject("""
                {
                  "characterId": 9901,
                  "name": "Gojo Satoru",
                  "rarity": "M",
                  "series": "JJK",
                  "packName": "Pack Test",
                  "medianPrice": 1200,
                  "isNew": true,
                  "image": "https://cdn.kyara.games/cards/9901.png",
                  "pulledAt": 1750000000000,
                  "pullId": "p-1",
                  "pullFingerprint": "fp-9901-0",
                  "occurrenceIndex": 0
                }
            """.trimIndent())
        )
        assertEquals(1, notifier.handleBestPullsChange("acc-1", firstPull))
        assertEquals(1, postedPayloads.size)
        assertEquals(1, localDrops.size)
        assertTrue(postedPayloads.first().contains("s4.anilist.co"))
        assertFalse(postedPayloads.first().contains("cdn.kyara.games/cards"))

        // Second notification with different pullId for the exact same newly unlocked card (< 5 min): blocked
        nowMs += 2_000L
        val duplicateIsNew = JSONArray().put(
            JSONObject("""
                {
                  "characterId": 9901,
                  "name": "Gojo Satoru",
                  "rarity": "M",
                  "isNew": true,
                  "pulledAt": 1750000002000,
                  "pullId": "p-2",
                  "pullFingerprint": "fp-9901-dom",
                  "occurrenceIndex": 0
                }
            """.trimIndent())
        )
        assertEquals(0, notifier.handleBestPullsChange("acc-1", duplicateIsNew))
        assertEquals(1, postedPayloads.size)

        assertFalse(DiscordDropNotifier.isUsableCardImageUrl("https://cdn.kyara.games/cards/12.png"))
        assertTrue(DiscordDropNotifier.isUsableCardImageUrl("https://s4.anilist.co/file/anilistcdn/character/large/b1.png"))
    }

    @Test
    fun sendsDiscordWebhookWithoutLocalAlertWhenPullIsManual() {
        val store = AccountStore(tempFolder.newFolder("notifier-manual"))
        store.updateDiscordConfig(
            DiscordConfig(
                enabled = true,
                mode = "webhook",
                webhookUrl = "https://discord.com/api/webhooks/123456/token",
                rarities = listOf("M", "L")
            )
        )
        val postedPayloads = mutableListOf<String>()
        val localAlerts = mutableListOf<PullEntry>()
        val notifier = DiscordDropNotifier(
            store = store,
            transport = object : DiscordHttpTransport {
                override fun postJson(url: String, headers: Map<String, String>, jsonBody: String): DiscordHttpTransport.HttpResponse {
                    postedPayloads.add(jsonBody)
                    return DiscordHttpTransport.HttpResponse(204, "")
                }
            },
            nowProvider = { 1_796_000_000_000L },
            onLocalDropAlert = { localAlerts.add(it) },
            manualDiscordDelayMs = 0L
        )

        val manualPull = JSONArray(
            """
            [
              {
                "characterId": 555,
                "name": "Manual Prestige Mythic",
                "rarity": "M",
                "packName": "Prestige",
                "medianPrice": 3200,
                "isNew": true,
                "isManual": true,
                "image": "https://s4.anilist.co/file/anilistcdn/character/large/b127691-9zqh1xpIubn7.png",
                "pulledAt": 1796000001000,
                "pullId": "man-1"
              }
            ]
            """.trimIndent()
        )
        assertEquals(1, notifier.handleBestPullsChange("acc-1", manualPull))
        assertTrue(localAlerts.isEmpty())
        assertEquals(1, postedPayloads.size)
    }
}
