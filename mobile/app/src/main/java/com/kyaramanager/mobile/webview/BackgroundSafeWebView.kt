package com.kyaramanager.mobile.webview

import android.annotation.SuppressLint
import android.content.Context
import android.view.View
import android.webkit.WebView

/**
 * WebView subclass that keeps Chromium's AwContents/Blink compositor awake when cycling
 * in the background while MainActivity is stopped (e.g. behind another foreground app).
 */
@SuppressLint("ViewConstructor")
class BackgroundSafeWebView(context: Context) : WebView(context) {
    @Volatile
    private var backgroundKeepAlive: Boolean = false
    private var realWindowVisibility: Int = View.VISIBLE

    override fun onWindowVisibilityChanged(visibility: Int) {
        realWindowVisibility = visibility
        super.onWindowVisibilityChanged(if (backgroundKeepAlive) View.VISIBLE else visibility)
    }

    override fun onVisibilityChanged(changedView: View, visibility: Int) {
        super.onVisibilityChanged(changedView, if (backgroundKeepAlive) View.VISIBLE else visibility)
    }

    override fun getWindowVisibility(): Int =
        if (backgroundKeepAlive) View.VISIBLE else super.getWindowVisibility()

    override fun onDetachedFromWindow() {
        super.onDetachedFromWindow()
        if (backgroundKeepAlive) {
            super.onWindowVisibilityChanged(View.VISIBLE)
        }
    }

    fun setBackgroundKeepAlive(enabled: Boolean) {
        if (enabled) {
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
    val queuedAtMs: Long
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
