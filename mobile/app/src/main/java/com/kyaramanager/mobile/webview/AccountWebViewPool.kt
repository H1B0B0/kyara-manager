package com.kyaramanager.mobile.webview

import android.annotation.SuppressLint
import android.content.Context
import android.content.MutableContextWrapper
import android.graphics.Bitmap
import android.os.Handler
import android.os.Looper
import android.os.Message
import android.view.View
import android.view.ViewGroup
import android.webkit.CookieManager
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import com.kyaramanager.mobile.core.AccountMode
import com.kyaramanager.mobile.core.AccountStore
import org.json.JSONObject
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors

data class AccountViewMeta(
    val url: String = "https://kyara.games/",
    val loading: Boolean = false,
    val lastError: String? = null
)

class AccountWebViewPool(
    private val appContext: Context,
    private val store: AccountStore,
    private val bridge: ChromeBridge,
    private val appVersion: String,
    private val onMetaUpdated: () -> Unit
) {
    private class AccountViews(
        val accountId: String,
        val mainContext: MutableContextWrapper,
        val mainView: WebView,
        var gamesView: WebView? = null
    )

    private val mainHandler = Handler(Looper.getMainLooper())
    private val ioExecutor = Executors.newCachedThreadPool()
    private val viewsByAccount = ConcurrentHashMap<String, AccountViews>()
    private val cockpitViews = ConcurrentHashMap<String, WebView>()
    private val metaByAccount = ConcurrentHashMap<String, AccountViewMeta>()
    private val cyclingAccounts = ConcurrentHashMap<String, Int>()

    @Volatile
    private var hostContainer: ViewGroup? = null

    @Volatile
    private var activeActivityContext: Context? = null

    @Volatile
    private var visibleAccountId: String? = null

    @Volatile
    private var kyaraLiveInteractive: Boolean = false

    @Volatile
    private var appInForeground: Boolean = true

    val isMultiProfileSupported: Boolean by lazy {
        runCatching { WebViewFeature.isFeatureSupported(WebViewFeature.MULTI_PROFILE) }.getOrDefault(false)
    }

    private val pageHookJs: String by lazy { readAssetText("extension/content/page-hook.js") }
    private val contentJs: String by lazy { readAssetText("extension/content/content.js") }
    private val contentCss: String by lazy { readAssetText("extension/content/content.css") }
    private val inPageCss: String by lazy { readAssetText("extension/content/in-page.css") }

    fun attachHostContainer(activityContext: Context, container: ViewGroup) {
        mainHandler.post {
            activeActivityContext = activityContext
            hostContainer = container
            for (bundle in viewsByAccount.values) {
                bundle.mainContext.baseContext = activityContext
                attachViewToHost(bundle.mainView)
                bundle.gamesView?.let { attachViewToHost(it) }
            }
            syncVisibility()
        }
    }

    fun detachHostContainer() {
        mainHandler.post {
            for (bundle in viewsByAccount.values) {
                bundle.mainContext.baseContext = appContext
                (bundle.mainView.parent as? ViewGroup)?.removeView(bundle.mainView)
                (bundle.gamesView?.parent as? ViewGroup)?.removeView(bundle.gamesView)
            }
            hostContainer = null
            activeActivityContext = null
            syncVisibility()
        }
    }

    fun setAppForeground(inForeground: Boolean) {
        appInForeground = inForeground
        mainHandler.post { syncVisibility() }
    }

    fun setVisibleAccount(accountId: String, liveInteractive: Boolean) {
        visibleAccountId = accountId
        kyaraLiveInteractive = liveInteractive
        mainHandler.post {
            if (liveInteractive) {
                ensureMainViewLocked(accountId, attachNow = true)
            }
            syncVisibility()
        }
    }

    fun setAccountCycleWake(accountId: String, active: Boolean) {
        cyclingAccounts.compute(accountId) { _, cur ->
            val next = (cur ?: 0) + if (active) 1 else -1
            if (next <= 0) null else next
        }
        mainHandler.post {
            if (active) ensureMainViewLocked(accountId, attachNow = true)
            syncVisibility()
        }
    }

    fun warmupActiveAuthenticatedAccounts() {
        mainHandler.post {
            for (acc in store.getAccounts()) {
                if (acc.mode == AccountMode.MANUAL) continue
                val stats = store.readSummaryStats(acc.id)
                if (stats.authenticated && stats.masterEnabled) {
                    ensureMainViewLocked(acc.id, attachNow = true)
                }
            }
            syncVisibility()
        }
    }

    fun getMeta(accountId: String): AccountViewMeta =
        metaByAccount[accountId] ?: AccountViewMeta()

    fun deliverMessage(accountId: String, role: String, reqId: String, messageJson: String): Boolean {
        if (store.getAccount(accountId) == null) return false
        val jsCall = "window.__kmDeliverMessage && window.__kmDeliverMessage(${JSONObject.quote(reqId)}, ${JSONObject.quote(messageJson)});"
        if (role == "games") {
            val gv = viewsByAccount[accountId]?.gamesView ?: return false
            mainHandler.post { gv.evaluateJavascript(jsCall, null) }
            return true
        }
        mainHandler.post {
            val bundle = ensureMainViewLocked(accountId, attachNow = true)
            bundle.mainView.evaluateJavascript(jsCall, null)
        }
        return true
    }

    fun broadcastStorageChanged(accountId: String, area: String, changesJson: String) {
        val bundle = viewsByAccount[accountId]
        val cockpit = cockpitViews[accountId]
        val jsCall = "window.__kmOnStorageChanged && window.__kmOnStorageChanged(${JSONObject.quote(area)}, ${JSONObject.quote(changesJson)});"
        mainHandler.post {
            bundle?.mainView?.evaluateJavascript(jsCall, null)
            bundle?.gamesView?.evaluateJavascript(jsCall, null)
            cockpit?.evaluateJavascript(jsCall, null)
        }
    }

    fun ensureGamesView(accountId: String, onReady: (Boolean) -> Unit) {
        mainHandler.post {
            val bundle = ensureMainViewLocked(accountId, attachNow = true)
            val existing = bundle.gamesView
            if (existing != null) {
                onReady(true)
                return@post
            }
            val ctx = MutableContextWrapper(activeActivityContext ?: appContext)
            val gv = createConfiguredWebView(ctx, accountId, role = "games", muted = true, onPageDone = {
                onReady(true)
            })
            bundle.gamesView = gv
            attachViewToHost(gv)
            setBackgroundCyclingState(gv)
            gv.loadUrl(KYARA_GAMES_URL)
        }
    }

    fun closeGamesView(accountId: String) {
        mainHandler.post {
            val bundle = viewsByAccount[accountId] ?: return@post
            val gv = bundle.gamesView ?: return@post
            bundle.gamesView = null
            (gv.parent as? ViewGroup)?.removeView(gv)
            gv.stopLoading()
            gv.destroy()
        }
    }

    fun destroyAccount(accountId: String) {
        mainHandler.post {
            val bundle = viewsByAccount.remove(accountId) ?: return@post
            metaByAccount.remove(accountId)
            (bundle.mainView.parent as? ViewGroup)?.removeView(bundle.mainView)
            (bundle.gamesView?.parent as? ViewGroup)?.removeView(bundle.gamesView)
            bundle.mainView.destroy()
            bundle.gamesView?.destroy()
        }
    }

    fun loadUrl(accountId: String, url: String) {
        mainHandler.post {
            val bundle = ensureMainViewLocked(accountId, attachNow = true)
            bundle.mainView.loadUrl(url)
        }
    }

    fun reload(accountId: String) {
        mainHandler.post { viewsByAccount[accountId]?.mainView?.reload() }
    }

    fun goBack(accountId: String): Boolean {
        val wv = viewsByAccount[accountId]?.mainView ?: return false
        return if (wv.canGoBack()) {
            mainHandler.post { wv.goBack() }
            true
        } else false
    }

    fun releaseCockpitWebView(accountId: String, webView: WebView) {
        cockpitViews.remove(accountId, webView)
        mainHandler.post {
            (webView.parent as? ViewGroup)?.removeView(webView)
            webView.destroy()
        }
    }

    fun createCockpitWebView(context: Context, accountId: String): WebView {
        return CockpitWebViewHelper.buildCockpitWebView(
            context = context,
            appContext = appContext,
            accountId = accountId,
            appVersion = appVersion,
            nativeBridge = NativeJsBridge(accountId, bridge, ioExecutor, ::dispatchNativeCallbackJs),
            configureSettings = { configureCommonSettings(it) },
            onRegister = { wv -> cockpitViews[accountId] = wv },
            onOpenKyaraUrl = { target ->
                loadUrl(accountId, target)
                bridge.handleTabsCreate(accountId, target)
            },
            onOpenExternalUrl = { target ->
                bridge.handleTabsCreate(accountId, target)
            }
        )
    }

    private fun ensureMainViewLocked(accountId: String, attachNow: Boolean): AccountViews {
        viewsByAccount[accountId]?.let { return it }
        val ctx = MutableContextWrapper(activeActivityContext ?: appContext)
        val wv = createConfiguredWebView(ctx, accountId, role = "kyara", muted = false)
        val bundle = AccountViews(accountId, ctx, wv)
        viewsByAccount[accountId] = bundle
        metaByAccount[accountId] = AccountViewMeta(url = KYARA_HOME_URL, loading = true)
        if (attachNow) {
            attachViewToHost(wv)
            if (visibleAccountId != accountId || !kyaraLiveInteractive || !appInForeground) {
                setBackgroundCyclingState(wv)
            }
        }
        wv.loadUrl(KYARA_HOME_URL)
        return bundle
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun createConfiguredWebView(
        ctx: Context,
        accountId: String,
        role: String,
        muted: Boolean,
        onPageDone: (() -> Unit)? = null
    ): WebView {
        val wv = WebView(ctx)
        applyIsolatedProfileIfNeeded(wv, accountId)
        configureCommonSettings(wv)
        if (muted && WebViewFeature.isFeatureSupported(WebViewFeature.MUTE_AUDIO)) {
            WebViewCompat.setAudioMuted(wv, true)
        }
        wv.setBackgroundColor(0xFF0B0A0F.toInt())
        wv.addJavascriptInterface(NativeJsBridge(accountId, bridge, ioExecutor, ::dispatchNativeCallbackJs), "__kmNative")
        wv.webChromeClient = object : WebChromeClient() {
            override fun onCreateWindow(
                view: WebView,
                isDialog: Boolean,
                isUserGesture: Boolean,
                resultMsg: Message?
            ): Boolean = CockpitWebViewHelper.handlePopupWindow(view, resultMsg)
        }

        var callbackFired = false
        wv.webViewClient = object : WebViewClient() {
            override fun onPageStarted(view: WebView, url: String?, favicon: Bitmap?) {
                if (role == "kyara") {
                    metaByAccount[accountId] = AccountViewMeta(url = url ?: KYARA_HOME_URL, loading = true, lastError = null)
                    onMetaUpdated()
                }
            }

            override fun onPageCommitVisible(view: WebView, url: String?) {
                if (!url.isNullOrBlank() && url.startsWith("https://kyara.games/")) {
                    injectPageHook(view)
                }
            }

            override fun onPageFinished(view: WebView, url: String?) {
                val safeUrl = url ?: KYARA_HOME_URL
                if (role == "kyara") {
                    metaByAccount[accountId] = (metaByAccount[accountId] ?: AccountViewMeta()).copy(
                        url = safeUrl,
                        loading = false
                    )
                    onMetaUpdated()
                }
                if (safeUrl.startsWith("https://kyara.games/")) {
                    injectExtensionIntoKyara(view, accountId, role)
                    if (!callbackFired && onPageDone != null) {
                        callbackFired = true
                        mainHandler.postDelayed({ onPageDone() }, 600L)
                    }
                }
            }

            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                val host = (request.url.host ?: "").lowercase()
                val scheme = (request.url.scheme ?: "").lowercase()
                if (scheme != "http" && scheme != "https") return false
                if (CockpitWebViewHelper.isInAppAuthOrGameHost(host)) return false
                bridge.handleTabsCreate(accountId, request.url.toString())
                return true
            }

            override fun onReceivedError(
                view: WebView,
                request: WebResourceRequest,
                error: android.webkit.WebResourceError
            ) {
                if (request.isForMainFrame && role == "kyara") {
                    metaByAccount[accountId] = (metaByAccount[accountId] ?: AccountViewMeta()).copy(
                        loading = false,
                        lastError = error.description?.toString()
                    )
                    onMetaUpdated()
                }
            }
        }
        return wv
    }

    private fun applyIsolatedProfileIfNeeded(wv: WebView, accountId: String) {
        val isPrimary = accountId == "acc-1" || store.getAccounts().indexOfFirst { it.id == accountId } <= 0
        if (isPrimary || !isMultiProfileSupported) return
        runCatching {
            WebViewCompat.setProfile(wv, "kyara-profile-$accountId")
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun configureCommonSettings(wv: WebView) {
        wv.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            javaScriptCanOpenWindowsAutomatically = true
            setSupportMultipleWindows(true)
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            userAgentString = userAgentString.replace("; wv)", ")")
        }
        CookieManager.getInstance().setAcceptCookie(true)
        CookieManager.getInstance().setAcceptThirdPartyCookies(wv, true)
    }

    private fun injectPageHook(view: WebView) {
        if (pageHookJs.isNotBlank()) {
            view.evaluateJavascript(pageHookJs, null)
        }
    }

    private fun injectExtensionIntoKyara(view: WebView, accountId: String, role: String) {
        injectPageHook(view)
        if (contentCss.isNotBlank()) {
            view.evaluateJavascript(ChromeShimScript.buildCssInjectionScript("km-ext-content-css", contentCss), null)
        }
        if (inPageCss.isNotBlank()) {
            view.evaluateJavascript(ChromeShimScript.buildCssInjectionScript("km-ext-inpage-css", inPageCss), null)
        }
        // Hide floating desktop pill HUD on mobile since bottom bar provides native cockpit & status
        view.evaluateJavascript(
            ChromeShimScript.buildCssInjectionScript(
                "km-mobile-hide-hud",
                "#km-floating-hud, #km-update-toast { display: none !important; }"
            ),
            null
        )
        val shim = ChromeShimScript.buildShimBootstrap(accountId, role, appVersion)
        view.evaluateJavascript(shim, null)
        val liveNow = role == "kyara" && appInForeground && kyaraLiveInteractive && visibleAccountId == accountId
        view.evaluateJavascript("globalThis.__kmMobileLiveVisible = $liveNow;", null)
        if (contentJs.isNotBlank()) {
            val guarded = "if (!globalThis.__kyaraManagerRuntime || globalThis.__kyaraManagerRuntime.version !== ${JSONObject.quote(appVersion)}) {\n$contentJs\n}"
            view.evaluateJavascript(guarded, null)
        }
    }

    private fun attachViewToHost(wv: WebView) {
        val host = hostContainer ?: return
        if (wv.parent !== host) {
            (wv.parent as? ViewGroup)?.removeView(wv)
            host.addView(
                wv,
                ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
            )
        }
    }

    private fun syncVisibility() {
        val visId = visibleAccountId
        val showLive = appInForeground && kyaraLiveInteractive
        for ((accId, bundle) in viewsByAccount) {
            val gamesBusy = (cyclingAccounts[accId] ?: 0) > 0 || bridge.isGamesRunActive(accId)
            bundle.gamesView?.let { gv ->
                if (bridge.isGamesRunActive(accId)) setBackgroundCyclingState(gv) else freezeIdleWebView(gv)
            }
            if (showLive && accId == visId) {
                bundle.mainView.evaluateJavascript(
                    "globalThis.__kmMobileLiveVisible = true; document.getElementById('km-mobile-bg-freeze')?.remove();",
                    null
                )
                bundle.mainView.visibility = View.VISIBLE
                bundle.mainView.alpha = 1f
                bundle.mainView.translationX = 0f
                bundle.mainView.isEnabled = true
                bundle.mainView.isFocusable = true
                bundle.mainView.isFocusableInTouchMode = true
                bundle.mainView.onResume()
                bundle.mainView.requestFocus()
                bundle.mainView.bringToFront()
            } else if (gamesBusy) {
                setBackgroundCyclingState(bundle.mainView)
            } else {
                freezeIdleWebView(bundle.mainView)
            }
        }
    }

    private fun setBackgroundCyclingState(wv: WebView) {
        wv.evaluateJavascript("globalThis.__kmMobileLiveVisible = false;", null)
        wv.evaluateJavascript(
            ChromeShimScript.buildCssInjectionScript(
                "km-mobile-bg-freeze",
                "*, *::before, *::after { animation: none !important; transition: none !important; }"
            ),
            null
        )
        wv.visibility = View.INVISIBLE
        wv.alpha = 0f
        wv.translationX = -10_000f
        wv.isEnabled = false
        wv.onResume()
    }

    private fun freezeIdleWebView(wv: WebView) {
        wv.evaluateJavascript("globalThis.__kmMobileLiveVisible = false;", null)
        wv.visibility = View.GONE
        wv.alpha = 0f
        wv.translationX = -10_000f
        wv.isEnabled = false
        wv.onPause()
    }

    private fun readAssetText(assetPath: String): String = try {
        appContext.assets.open(assetPath).bufferedReader(Charsets.UTF_8).use { it.readText() }
    } catch (_: Exception) {
        ""
    }

    private fun dispatchNativeCallbackJs(accountId: String, js: String) {
        mainHandler.post {
            val bundle = viewsByAccount[accountId]
            bundle?.mainView?.evaluateJavascript(js, null)
            bundle?.gamesView?.evaluateJavascript(js, null)
            cockpitViews[accountId]?.evaluateJavascript(js, null)
        }
    }

    companion object {
        const val KYARA_HOME_URL = "https://kyara.games/"
        const val KYARA_GAMES_URL = "https://kyara.games/jouer"
    }
}
