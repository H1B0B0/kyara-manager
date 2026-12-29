package com.kyaramanager.mobile.service

/**
 * Local, conservative admission state for the platform's foreground service
 * restrictions. Only a user-visible activity clears the persisted suspension.
 * This does not change any profile or background preference.
 */
internal class ForegroundServiceAdmission(
    initiallyBlocked: Boolean,
    private val persistBlocked: (Boolean) -> Unit
) {
    @Volatile
    private var blocked = initiallyBlocked

    fun canStart(): Boolean = !blocked

    fun promoteOrStop(
        promote: () -> Unit,
        isPlatformDenial: (Throwable) -> Boolean,
        stopForLimit: () -> Unit
    ): Boolean {
        if (!canStart()) {
            stopForLimit()
            return false
        }
        try {
            promote()
            return true
        } catch (failure: IllegalStateException) {
            if (!isPlatformDenial(failure)) throw failure
            stopForLimit()
            return false
        }
    }

    fun acceptCommandOrStop(stopping: Boolean, stopService: () -> Unit): Boolean {
        if (stopping || !canStart()) {
            stopService()
            return false
        }
        return true
    }

    @Synchronized
    fun blockUntilForeground() {
        if (!blocked) {
            blocked = true
            // Keep the in-memory block even if storage is unavailable.
            try {
                persistBlocked(true)
            } catch (_: Exception) { /* Stop the service regardless. */ }
        }
    }

    fun blockAndStop(stopService: () -> Unit) {
        try {
            blockUntilForeground()
        } finally {
            // Unconditional even when a persistence operation fails.
            stopService()
        }
    }

    @Synchronized
    fun onUserForeground() {
        if (blocked) {
            blocked = false
            try {
                persistBlocked(false)
            } catch (_: Exception) { /* The activity is genuinely foreground now. */ }
        }
    }
}
