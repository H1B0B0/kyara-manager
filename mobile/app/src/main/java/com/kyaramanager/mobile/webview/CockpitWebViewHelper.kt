package com.kyaramanager.mobile.webview

import android.content.Context
import android.util.Log
import android.view.ViewGroup
import android.webkit.ConsoleMessage
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import java.io.ByteArrayInputStream

object CockpitWebViewHelper {
    fun buildCockpitWebView(
        context: Context,
        appContext: Context,
        accountId: String,
        appVersion: String,
        nativeBridge: NativeJsBridge,
        configureSettings: (WebView) -> Unit,
        onRegister: (WebView) -> Unit,
        onOpenKyaraUrl: (String) -> Unit,
        onOpenExternalUrl: (String) -> Unit
    ): WebView {
        val wv = WebView(context)
        wv.layoutParams = ViewGroup.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.MATCH_PARENT
        )
        configureSettings(wv)
        wv.setBackgroundColor(0xFF0B0A0F.toInt())
        wv.addJavascriptInterface(nativeBridge, "__kmNative")
        wv.webChromeClient = object : WebChromeClient() {
            override fun onConsoleMessage(msg: ConsoleMessage): Boolean {
                Log.i("KyaraCockpit", "${msg.messageLevel()}: ${msg.message()} (${msg.sourceId()}:${msg.lineNumber()})")
                return true
            }
        }
        wv.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? {
                val url = request.url.toString()
                if (!url.startsWith(ChromeShimScript.EXT_BASE_URL)) return null
                val rel = url.substringBefore("?").substringBefore("#")
                    .removePrefix(ChromeShimScript.EXT_BASE_URL)
                    .trimStart('/')
                if (rel.contains("..")) return null
                val corsHeaders = mapOf(
                    "Access-Control-Allow-Origin" to "*",
                    "Cache-Control" to "no-store"
                )
                return runCatching {
                    if (rel == "sidepanel/index.html") {
                        Log.i("KyaraCockpit", "Serving sidepanel/index.html for account=$accountId")
                        val rawHtml = readAssetText(appContext, "extension/sidepanel/index.html")
                        val patch = ChromeShimScript.buildCockpitHeadHtmlPatch(accountId, appVersion)
                        val patched = rawHtml.replaceFirst("<head>", "<head>\n$patch")
                        WebResourceResponse(
                            "text/html",
                            "UTF-8",
                            200,
                            "OK",
                            corsHeaders,
                            ByteArrayInputStream(patched.toByteArray(Charsets.UTF_8))
                        )
                    } else {
                        if (rel.endsWith(".js", true)) {
                            Log.i("KyaraCockpit", "Serving asset $rel")
                        }
                        val stream = appContext.assets.open("extension/$rel")
                        WebResourceResponse(guessMimeType(rel), "UTF-8", 200, "OK", corsHeaders, stream)
                    }
                }.onFailure { err ->
                    Log.e("KyaraCockpit", "Asset load error rel=$rel: ${err.message}")
                }.getOrNull()
            }

            override fun onPageFinished(view: WebView, url: String?) {
                view.evaluateJavascript("document.getElementById('root')?.innerHTML?.length || 0") { len ->
                    Log.i("KyaraCockpit", "onPageFinished url=$url root.innerHTML.length=$len")
                }
            }

            override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
                Log.e("KyaraCockpit", "onReceivedError ${request.url}: ${error.errorCode} ${error.description}")
            }

            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                val target = request.url.toString()
                if (target.startsWith("https://kyara.games/")) {
                    onOpenKyaraUrl(target)
                    return true
                }
                if (target.startsWith(ChromeShimScript.ASSET_ORIGIN)) return false
                if (target.startsWith("http")) {
                    onOpenExternalUrl(target)
                    return true
                }
                return false
            }
        }

        // Register before loadUrl so early React chrome.storage calls receive callbacks cleanly.
        onRegister(wv)
        wv.loadUrl("${ChromeShimScript.EXT_BASE_URL}sidepanel/index.html")
        return wv
    }

    private fun readAssetText(ctx: Context, assetPath: String): String = try {
        ctx.assets.open(assetPath).bufferedReader(Charsets.UTF_8).use { it.readText() }
    } catch (_: Exception) {
        ""
    }

    private fun guessMimeType(relPath: String): String = when {
        relPath.endsWith(".js", true) || relPath.endsWith(".mjs", true) -> "application/javascript"
        relPath.endsWith(".css", true) -> "text/css"
        relPath.endsWith(".html", true) -> "text/html"
        relPath.endsWith(".json", true) -> "application/json"
        relPath.endsWith(".png", true) -> "image/png"
        relPath.endsWith(".svg", true) -> "image/svg+xml"
        relPath.endsWith(".woff2", true) -> "font/woff2"
        else -> "application/octet-stream"
    }

    fun isInAppAuthOrGameHost(host: String): Boolean {
        val h = host.lowercase()
        val allowed = listOf(
            "kyara.games",
            "discord.com",
            "discordapp.com",
            "supabase.co",
            "google.com",
            "gstatic.com",
            "cloudflare.com",
            "hcaptcha.com",
            "apple.com",
            "github.com",
            "twitch.tv"
        )
        return allowed.any { h == it || h.endsWith(".$it") }
    }

    fun handlePopupWindow(view: WebView, resultMsg: android.os.Message?): Boolean {
        val transport = resultMsg?.obj as? WebView.WebViewTransport ?: return false
        val popup = WebView(view.context).apply {
            settings.javaScriptEnabled = true
            webViewClient = object : WebViewClient() {
                override fun shouldOverrideUrlLoading(v: WebView, req: WebResourceRequest): Boolean {
                    view.loadUrl(req.url.toString())
                    v.destroy()
                    return true
                }
            }
        }
        transport.webView = popup
        resultMsg.sendToTarget()
        return true
    }
}
