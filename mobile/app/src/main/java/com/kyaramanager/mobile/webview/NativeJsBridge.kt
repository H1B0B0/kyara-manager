package com.kyaramanager.mobile.webview

import android.webkit.JavascriptInterface
import org.json.JSONArray
import org.json.JSONObject
import java.util.concurrent.Executor

class NativeJsBridge(
    private val accountId: String,
    private val bridge: ChromeBridge,
    private val ioExecutor: Executor,
    private val dispatchCallbackJs: (accountId: String, js: String) -> Unit
) {
    @JavascriptInterface
    fun storageGet(reqId: String, area: String, keysJson: String) {
        ioExecutor.execute {
            try {
                val keysSpec: Any? = when {
                    keysJson.isBlank() || keysJson == "null" -> null
                    keysJson.startsWith("[") -> JSONArray(keysJson)
                    keysJson.startsWith("{") -> JSONObject(keysJson)
                    keysJson.startsWith("\"") -> JSONArray("[$keysJson]").getString(0)
                    else -> keysJson
                }
                val res = bridge.handleStorageGet(accountId, area, keysSpec)
                deliverNativeCallback(reqId, res.toString(), null)
            } catch (e: Exception) {
                deliverNativeCallback(reqId, "{}", e.message)
            }
        }
    }

    @JavascriptInterface
    fun storageSet(reqId: String, area: String, itemsJson: String) {
        ioExecutor.execute {
            try {
                bridge.handleStorageSet(accountId, area, JSONObject(itemsJson))
                deliverNativeCallback(reqId, "{}", null)
            } catch (e: Exception) {
                deliverNativeCallback(reqId, "{}", e.message)
            }
        }
    }

    @JavascriptInterface
    fun storageRemove(reqId: String, area: String, keysJson: String) {
        ioExecutor.execute {
            try {
                val keysSpec: Any? = when {
                    keysJson.startsWith("[") -> JSONArray(keysJson)
                    keysJson.startsWith("\"") -> JSONArray("[$keysJson]").getString(0)
                    else -> keysJson
                }
                bridge.handleStorageRemove(accountId, area, keysSpec)
                deliverNativeCallback(reqId, "{}", null)
            } catch (e: Exception) {
                deliverNativeCallback(reqId, "{}", e.message)
            }
        }
    }

    @JavascriptInterface
    fun runtimeSendMessage(reqId: String, messageJson: String) {
        ioExecutor.execute {
            try {
                val msg = JSONObject(messageJson)
                bridge.handleRuntimeMessage(accountId, msg).whenComplete { res, err ->
                    if (err != null) {
                        deliverNativeCallback(reqId, null, err.message ?: "runtime_error")
                    } else {
                        deliverNativeCallback(reqId, res ?: "", null)
                    }
                }
            } catch (e: Exception) {
                deliverNativeCallback(reqId, null, e.message ?: "invalid_message")
            }
        }
    }

    @JavascriptInterface
    fun runtimeReply(reqId: String, responseJson: String, errorMsg: String) {
        bridge.resolveReply(reqId, responseJson.takeIf { it.isNotBlank() }, errorMsg.takeIf { it.isNotBlank() })
    }

    @JavascriptInterface
    fun tabsCreate(url: String) {
        bridge.handleTabsCreate(accountId, url)
    }

    @JavascriptInterface
    fun sharedCacheGet(reqId: String, path: String) {
        ioExecutor.execute {
            val cached = bridge.sharedHub.get(path)
            if (cached != null) {
                deliverNativeCallback(reqId, """{"hit":true,"data":$cached}""", null)
            } else {
                deliverNativeCallback(reqId, """{"hit":false}""", null)
            }
        }
    }

    @JavascriptInterface
    fun sharedCachePut(path: String, dataJson: String) {
        ioExecutor.execute {
            bridge.sharedHub.put(path, dataJson)
        }
    }

    @JavascriptInterface
    fun getGlobalCooldownUntil(): Long = bridge.sharedHub.getCooldownUntil()

    @JavascriptInterface
    fun reportGlobalCooldown(untilMs: Long) {
        bridge.sharedHub.reportCooldown(untilMs)
    }

    @JavascriptInterface
    fun syncSiteAuth(authJson: String) {
        ioExecutor.execute {
            bridge.handleSyncSiteAuth(accountId, authJson)
        }
    }

    private fun deliverNativeCallback(reqId: String, resultJson: String?, error: String?) {
        val js = "window.__kmNativeCallback && window.__kmNativeCallback(" +
            "${JSONObject.quote(reqId)}, " +
            "${if (resultJson != null) JSONObject.quote(resultJson) else "null"}, " +
            "${if (error != null) JSONObject.quote(error) else "null"});"
        dispatchCallbackJs(accountId, js)
    }
}
