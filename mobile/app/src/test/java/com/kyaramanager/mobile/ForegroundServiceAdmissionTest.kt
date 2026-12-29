package com.kyaramanager.mobile

import com.kyaramanager.mobile.service.ForegroundServiceAdmission
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ForegroundServiceAdmissionTest {
    @Test
    fun `promotion rejected on create blocks starts and stops before a queued command`() {
        var persisted = false
        var stopCount = 0
        val gate = ForegroundServiceAdmission(false) { persisted = it }
        val denied = IllegalStateException("simulated platform denial")
        val promoted = gate.promoteOrStop(
            promote = { throw denied },
            isPlatformDenial = { it === denied },
            stopForLimit = { gate.blockAndStop { stopCount++ } }
        )
        assertFalse(promoted)
        assertTrue(persisted)
        assertFalse(gate.acceptCommandOrStop(stopping = false) { stopCount++ })
        assertEquals(2, stopCount)
    }

    @Test
    fun `persisted block denies new starts and settles an already delivered create without work`() {
        var promotionAttempts = 0
        var stopCount = 0
        val gate = ForegroundServiceAdmission(true) {}
        assertFalse(gate.canStart()) // start(context) must not issue a new framework request
        // A framework-delivered create racing the block has to settle its outstanding promotion.
        assertFalse(gate.promoteOrStop(
            promote = { promotionAttempts++ },
            isPlatformDenial = { false },
            stopForLimit = { stopCount++ }
        ))
        assertFalse(gate.acceptCommandOrStop(stopping = false) { stopCount++ })
        assertEquals(1, promotionAttempts)
        assertEquals(2, stopCount)
        gate.onUserForeground()
        assertTrue(gate.promoteOrStop(
            promote = { promotionAttempts++ },
            isPlatformDenial = { false },
            stopForLimit = { stopCount++ }
        ))
        assertEquals(2, promotionAttempts)
        assertTrue(gate.acceptCommandOrStop(stopping = false) { stopCount++ })
    }

    @Test
    fun `suspension arising during accepted promotion prevents scheduler work`() {
        var stopCount = 0
        val gate = ForegroundServiceAdmission(false) {}
        val canRunWork = gate.promoteOrStop(
            promote = { gate.blockUntilForeground() },
            isPlatformDenial = { false },
            stopForLimit = { stopCount++ }
        )
        assertFalse(canRunWork)
        assertEquals(1, stopCount)
        assertFalse(gate.canStart())
    }

    @Test
    fun `manual stopping rejects late commands without changing admission preferences`() {
        var writes = 0
        val gate = ForegroundServiceAdmission(false) { writes++ }
        var stopCount = 0
        assertFalse(gate.acceptCommandOrStop(stopping = true) { stopCount++ })
        assertEquals(1, stopCount)
        assertEquals(0, writes)
        assertTrue(gate.canStart())
    }

    @Test(expected = IllegalStateException::class)
    fun `unexpected promotion defects are not silently swallowed`() {
        val gate = ForegroundServiceAdmission(false) {}
        gate.promoteOrStop(
            promote = { error("unexpected") },
            isPlatformDenial = { false },
            stopForLimit = { throw AssertionError("must not treat unrelated failure as refusal") }
        )
    }

    @Test
    fun `timed out service stops even when another start arrived`() {
        val events = mutableListOf<String>()
        val gate = ForegroundServiceAdmission(false) { events.add("persist:$it") }
        var latestStartId = 7
        val timeoutStartId = latestStartId
        latestStartId += 1 // alarm delivered before timeout callback
        gate.blockAndStop { events.add("stop-all") }

        assertTrue(latestStartId > timeoutStartId)
        assertFalse(gate.canStart())
        assertEquals(listOf("persist:true", "stop-all"), events)
    }

    @Test
    fun `alarm recovery and periodic watchdog do not clear platform suspension`() {
        var persisted = false
        var attemptedStarts = 0
        val gate = ForegroundServiceAdmission(persisted) { persisted = it }
        gate.blockAndStop {}
        repeat(5) {
            if (gate.canStart()) attemptedStarts++
        }
        val afterProcessRestart = ForegroundServiceAdmission(persisted) { persisted = it }
        repeat(5) {
            if (afterProcessRestart.canStart()) attemptedStarts++
        }
        assertEquals(0, attemptedStarts)
        assertTrue(persisted)
        afterProcessRestart.onUserForeground()
        assertTrue(afterProcessRestart.canStart())
        assertFalse(persisted)
    }

    @Test
    fun `denied initial start remains blocked until foreground activity`() {
        var persisted = false
        val gate = ForegroundServiceAdmission(false) { persisted = it }
        gate.blockUntilForeground()
        assertFalse(gate.canStart())
        assertTrue(persisted)
        gate.onUserForeground()
        assertTrue(gate.canStart())
    }

    @Test
    fun `stopping for timeout is unconditional even if persistence throws`() {
        var stopped = false
        val gate = ForegroundServiceAdmission(false) { throw IllegalStateException("test failure") }
        gate.blockAndStop { stopped = true }
        assertTrue(stopped)
        assertFalse(gate.canStart())
    }
}
