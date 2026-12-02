package com.kyaramanager.mobile

import com.kyaramanager.mobile.webview.MobileSharedHub
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class MobileSharedHubTest {
    @Test
    fun cachesPublicMarketEndpointsWithTtlAndSkipsPrivateAccountPaths() {
        var nowMs = 100_000L
        val hub = MobileSharedHub { nowMs }

        hub.put("/me/collection", """{"items":[]}""")
        assertNull(hub.get("/me/collection"))

        hub.put("/market/prices/42", """{"median7d":15}""")
        assertEquals("""{"median7d":15}""", hub.get("/market/prices/42"))

        // Still fresh before 3 min TTL
        nowMs += 120_000L
        assertEquals("""{"median7d":15}""", hub.get("/market/prices/42"))

        // Expired after 3 min TTL
        nowMs += 65_000L
        assertNull(hub.get("/market/prices/42"))

        // Global cooldown clamps to 120s max and exposes remaining ms
        hub.reportCooldown(nowMs + 300_000L)
        assertEquals(120_000L, hub.getCooldownRemainingMs())
        nowMs += 125_000L
        assertTrue(hub.getCooldownRemainingMs() == 0L)
    }
}
