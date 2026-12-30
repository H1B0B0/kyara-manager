package com.kyaramanager.mobile.webview

import android.annotation.SuppressLint
import android.content.Context
import android.os.PowerManager
import android.view.View
import android.webkit.WebView

/**
 * WebView subclass that keeps Chromium's AwContents/Blink compositor awake when cycling
 * in the background while MainActivity is stopped (except under Battery Saver mode, where
 * pure Kotlin headless cycles take over cleanly).
 */
@SuppressLint("ViewConstructor")
class BackgroundSafeWebView(context: Context) : WebView(context) {
    @Volatile
    private var backgroundKeepAlive: Boolean = false
    private var realWindowVisibility: Int = View.VISIBLE

    private fun isBatterySaverActive(): Boolean = runCatching {
        (context.getSystemService(Context.POWER_SERVICE) as? PowerManager)?.isPowerSaveMode == true
    }.getOrDefault(false)

    override fun onWindowVisibilityChanged(visibility: Int) {
        realWindowVisibility = visibility
        val effective = if (backgroundKeepAlive && !isBatterySaverActive()) View.VISIBLE else visibility
        super.onWindowVisibilityChanged(effective)
    }

    override fun onVisibilityChanged(changedView: View, visibility: Int) {
        val effective = if (backgroundKeepAlive && !isBatterySaverActive()) View.VISIBLE else visibility
        super.onVisibilityChanged(changedView, effective)
    }

    override fun getWindowVisibility(): Int =
        if (backgroundKeepAlive && !isBatterySaverActive()) View.VISIBLE else super.getWindowVisibility()

    override fun onDetachedFromWindow() {
        backgroundKeepAlive = false
        super.onDetachedFromWindow()
    }

    fun setBackgroundKeepAlive(enabled: Boolean) {
        if (enabled && !isBatterySaverActive()) {
            backgroundKeepAlive = true
            runCatching {
                super.setVisibility(View.VISIBLE)
                super.onWindowVisibilityChanged(View.VISIBLE)
                super.onVisibilityChanged(this, View.VISIBLE)
                resumeTimers()
                onResume()
            }
        } else {
            if (!backgroundKeepAlive) return
            backgroundKeepAlive = false
            runCatching { super.onWindowVisibilityChanged(realWindowVisibility) }
        }
    }
}

data class PendingJsMessage(
    val reqId: String,
    val messageType: String,
    val jsCall: String,
    val queuedAtMs: Long,
    val canDeliver: (() -> Boolean)? = null
)

/**
 * Bounded FIFO queue holding RPC dispatches until the WebView finishes injecting ChromeShimScript + content.js.
 */
class PendingMessageQueue(
    private val maxSize: Int = 16,
    private val ttlMs: Long = 75_000L
) {
    private val lock = Any()
    private val items = ArrayDeque<PendingJsMessage>()

    fun enqueue(msg: PendingJsMessage, nowMs: Long = System.currentTimeMillis()) {
        synchronized(lock) {
            pruneExpiredLocked(nowMs)
            if (msg.messageType == "km:alarm-tick") {
                items.removeAll { it.messageType == "km:alarm-tick" }
            }
            while (items.size >= maxSize) {
                items.removeFirst()
            }
            items.addLast(msg)
        }
    }

    fun drainValid(nowMs: Long = System.currentTimeMillis()): List<PendingJsMessage> {
        synchronized(lock) {
            pruneExpiredLocked(nowMs)
            if (items.isEmpty()) return emptyList()
            val out = items.toList()
            items.clear()
            return out
        }
    }

    fun isNotEmpty(): Boolean = synchronized(lock) { items.isNotEmpty() }

    private fun pruneExpiredLocked(nowMs: Long) {
        items.removeAll { nowMs - it.queuedAtMs > ttlMs }
    }
}
