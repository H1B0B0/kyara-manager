package com.kyaramanager.mobile

import com.kyaramanager.mobile.core.AutoTradeStore
import com.kyaramanager.mobile.core.MobileAutoTradeConfig
import com.kyaramanager.mobile.core.MobileGiftLedgerEntry
import com.kyaramanager.mobile.core.MobileTradeHistoryEntry
import com.kyaramanager.mobile.service.NativeAccountTradeState
import com.kyaramanager.mobile.service.NativeAutoTradePlanner
import com.kyaramanager.mobile.service.NativeCatalogCard
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.nio.file.Files

class NativeAutoTraderTest {
    private val catalog = listOf(
        NativeCatalogCard(1, "Gojo", "JJK", "M"),
        NativeCatalogCard(2, "Sukuna", "JJK", "M"),
        NativeCatalogCard(3, "Yuji", "JJK", "L")
    )

    @Test
    fun plansSwapsGiftsWithPriorityAndSisterShield() {
        val now = 1_700_000_000_000L
        val a = NativeAccountTradeState("a1", "Main", "u1", 500, mutableSetOf(1), mutableMapOf(1 to 1), mapOf("JJK" to 1))
        val b = NativeAccountTradeState("a2", "Smurf", "u2", 500, mutableSetOf(2, 3), mutableMapOf(2 to 1, 3 to 1), mapOf("JJK" to 2))

        val plan = NativeAutoTradePlanner.planTrades(
            statesInput = listOf(a, b),
            catalog = catalog,
            pricesById = mapOf(1 to 400, 2 to 400, 3 to 90),
            ledger = listOf(MobileGiftLedgerEntry("a2", "a1", 200, now - 5_000L)),
            cfg = MobileAutoTradeConfig(enabled = true, priorityAccountId = "a1"),
            nowMs = now
        )
        assertEquals(1, plan.swaps.size)
        assertEquals(1, plan.gifts.size)
        assertEquals("a1", plan.gifts.first().toAccountId)
        assertEquals(1, plan.gifts.first().counterChakra)
        assertEquals(200 + 89, plan.quotaUsed48h)

        val shield = NativeAutoTradePlanner.computeSisterNeededIds(listOf(a, b), listOf("M", "L"), catalog)
        assertEquals(listOf(1), shield["a1"])
        assertEquals(listOf(2, 3), shield["a2"])
    }

    @Test
    fun autoTradeStorePersistsConfigLedgerAndHistory() {
        val dir = Files.createTempDirectory("km-autotrade-test").toFile()
        try {
            val store1 = AutoTradeStore(dir)
            store1.updateConfig { it.copy(enabled = true, priorityAccountId = "a1") }
            store1.prependHistory(
                MobileTradeHistoryEntry(
                    id = "tr-1",
                    ts = System.currentTimeMillis(),
                    kind = "gift",
                    fromAccountId = "a2",
                    fromAccountName = "Smurf",
                    toAccountId = "a1",
                    toAccountName = "Main",
                    cardId = 3,
                    cardName = "Yuji",
                    cardRarity = "L",
                    estimatedValue = 90,
                    counterChakra = 1,
                    netGiftValue = 89
                )
            )
            val store2 = AutoTradeStore(dir)
            assertTrue(store2.getConfig().enabled)
            assertEquals("a1", store2.getConfig().priorityAccountId)
            assertEquals(1, store2.getHistory().size)
            assertEquals("Yuji", store2.getHistory().first().cardName)
        } finally {
            dir.deleteRecursively()
        }
    }
}
