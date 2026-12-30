package com.kyaramanager.mobile.webview

import android.annotation.SuppressLint
import android.content.Context
import android.content.MutableContextWrapper
import android.graphics.Bitmap
import android.os.Handler
import android.os.Looper
import android.os.Message
import android.os.PowerManager
import android.view.View
import android.view.ViewGroup
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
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

internal fun liveAccountId(
    selectedAccountId: String?,
    inForeground: Boolean,
    liveInteractive: Boolean,
    hostAttached: Boolean
): String? = selectedAccountId?.takeIf { inForeground && liveInteractive && hostAttached }

class AccountWebViewPool(
    private val appContext: Context,
    private val store: AccountStore,
    private val bridge: ChromeBridge,
    private val onMetaUpdated: () -> Unit
) {
    // Both the content runtime and the cockpit use the embedded extension's
    // manifest. The native updater independently uses BuildConfig.VERSION_NAME.
    private val extensionVersion by lazy {
        ChromeShimScript.manifestVersion(CockpitWebViewHelper.readAssetText(appContext, "extension/manifest.json"))
    }

    private class AccountViews(
        val accountId: String,
        val mainContext: MutableContextWrapper,
        val mainView: WebView,
        var gamesView: WebView? = null,
        var audioMuted: Boolean = true,
        @Volatile var contentReady: Boolean = false,
        val pendingMessages: PendingMessageQueue = PendingMessageQueue()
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

    fun hasAttachedHost(): Boolean = hostContainer != null

    fun isPrimaryAccount(accountId: String): Boolean = store.usesDefaultWebViewProfile(accountId)

    val isMultiProfileSupported: Boolean by lazy {
        runCatching { WebViewFeature.isFeatureSupported(WebViewFeature.MULTI_PROFILE) }.getOrDefault(false)
    }

    val supportsAudioMute: Boolean by lazy { WebViewFeature.isFeatureSupported(WebViewFeature.MUTE_AUDIO) }

    private fun currentLiveAccount() =
        liveAccountId(visibleAccountId, appInForeground, kyaraLiveInteractive, hasAttachedHost())

    private val pageHookJs: String by lazy { CockpitWebViewHelper.readAssetText(appContext, "extension/content/page-hook.js") }
    private val contentJs: String by lazy { CockpitWebViewHelper.readAssetText(appContext, "extension/content/content.js") }
    private val contentCss: String by lazy { CockpitWebViewHelper.readAssetText(appContext, "extension/content/content.css") }
    private val inPageCss: String by lazy { CockpitWebViewHelper.readAssetText(appContext, "extension/content/in-page.css") }

    private fun isBatterySaverActive(): Boolean = runCatching {
        (appContext.getSystemService(Context.POWER_SERVICE) as? PowerManager)?.isPowerSaveMode == true
    }.getOrDefault(false)

    fun attachHostContainer(activityContext: Context, container: ViewGroup) {
        mainHandler.post {
            activeActivityContext = activityContext
            hostContainer = container
            for (bundle in viewsByAccount.values) {
                runCatching {
                    bundle.mainContext.baseContext = activityContext
                    (bundle.mainView as? BackgroundSafeWebView)?.setBackgroundKeepAlive(false)
                    attachViewToHost(bundle.mainView)
                    bundle.gamesView?.let { attachViewToHost(it) }
                }
            }
            syncVisibility()
        }
    }

    fun detachHostContainer(expectedContainer: ViewGroup? = null, destroyIdleViews: Boolean = false) {
        mainHandler.post {
            if (expectedContainer != null && hostContainer !== expectedContainer) {
                return@post
            }
            hostContainer = null
            activeActivityContext = null
            if (destroyIdleViews) {
                val snapshot = viewsByAccount.values.toList()
                viewsByAccount.clear()
                cyclingAccounts.clear()
                for (bundle in snapshot) {
                    runCatching {
                        bundle.mainContext.baseContext = appContext
                        (bundle.mainView.parent as? ViewGroup)?.removeView(bundle.mainView)
                        bundle.mainView.stopLoading()
                        bundle.mainView.onPause()
                        bundle.mainView.destroy()
                    }
                    bundle.gamesView?.let { gv ->
                        runCatching {
                            (gv.parent as? ViewGroup)?.removeView(gv)
                            gv.stopLoading()
                            gv.onPause()
                            gv.destroy()
                        }
                    }
                }
                val cockpitList = cockpitViews.values.toList()
                cockpitViews.clear()
                for (cv in cockpitList) {
                    runCatching {
                        (cv.parent as? ViewGroup)?.removeView(cv)
                        cv.stopLoading()
                        cv.destroy()
                    }
                }
            } else {
                for (bundle in viewsByAccount.values) {
                    runCatching {
                        bundle.mainContext.baseContext = appContext
                        (bundle.mainView.parent as? ViewGroup)?.removeView(bundle.mainView)
                        (bundle.gamesView?.parent as? ViewGroup)?.removeView(bundle.gamesView)
                    }
                }
                syncVisibility()
            }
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
            if (active && !isBatterySaverActive()) {
                ensureMainViewLocked(accountId, attachNow = true)
            }
            syncVisibility()
        }
    }

    fun warmupActiveAuthenticatedAccounts() {
        if (isBatterySaverActive()) return
        val candidates = store.getAccounts().filter { shouldWarmUp(it.id) }
        candidates.forEachIndexed { index, account ->
            mainHandler.postDelayed({
                ioExecutor.execute {
                    // A queued warmup must not wake another account after the pilot was paused.
                    if (!isBatterySaverActive() && shouldWarmUp(account.id)) mainHandler.post {
                        ensureMainViewLocked(account.id, attachNow = true)
                        syncVisibility()
                    }
                }
            }, index * 10_000L)
        }
    }

    private fun shouldWarmUp(accountId: String): Boolean {
        val account = store.getAccount(accountId) ?: return false
        if (account.mode == AccountMode.MANUAL) return false
        val stats = store.readSummaryStats(accountId)
        return stats.authenticated && stats.masterEnabled
    }

    fun getMeta(accountId: String): AccountViewMeta =
        metaByAccount[accountId] ?: AccountViewMeta()

    fun deliverMessage(accountId: String, role: String, reqId: String, messageJson: String): Boolean {
        if (store.getAccount(accountId) == null) return false
        val jsCall = ChromeShimScript.buildDeliverMessageJs(reqId, messageJson)
        val msgType = runCatching { JSONObject(messageJson).optString("type") }.getOrDefault("")
        val guard = when (msgType) {
            "km:cmd:open-recommended", "km:alarm-tick" -> store.pilotGuard(accountId)
            else -> null // A manual open-pack command carries its own explicit target.
        }
        val pending = PendingJsMessage(reqId, msgType, jsCall, System.currentTimeMillis(), guard)
        if (role == "games") {
            val gv = viewsByAccount[accountId]?.gamesView ?: return false
            mainHandler.post {
                setBackgroundCyclingState(gv)
                evaluateDeliverWithReinjectFallback(gv, accountId, role, pending)
            }
            return true
        }
        mainHandler.post {
            val bundle = ensureMainViewLocked(accountId, attachNow = true)
                ?: return@post bridge.resolveReply(reqId, null, "Profil WebView indisponible")
            syncVisibility()
            if (!bundle.contentReady) {
                bundle.pendingMessages.enqueue(pending)
                syncVisibility()
            } else {
                evaluateDeliverWithReinjectFallback(bundle.mainView, accountId, role, pending)
            }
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
                ?: return@post onReady(false)
            val existing = bundle.gamesView
            if (existing != null) {
                onReady(true)
                return@post
            }
            val ctx = MutableContextWrapper(activeActivityContext ?: appContext)
            val gv = createConfiguredWebView(ctx, accountId, role = "games", onPageDone = {
                onReady(true)
            }) ?: return@post onReady(false)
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
            ensureMainViewLocked(accountId, attachNow = true)?.mainView?.loadUrl(url)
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
            appVersion = extensionVersion,
            nativeBridge = NativeJsBridge(accountId, bridge, ioExecutor, ::dispatchNativeCallbackJs),
            configureSettings = { CockpitWebViewHelper.configureCommonSettings(it) },
            onRegister = { wv -> cockpitViews[accountId] = wv },
            onOpenKyaraUrl = { target ->
                bridge.handleTabsCreate(accountId, target)
            },
            onOpenExternalUrl = { target ->
                bridge.handleTabsCreate(accountId, target)
            }
        )
    }

    private fun ensureMainViewLocked(accountId: String, attachNow: Boolean): AccountViews? {
        if (store.getAccount(accountId) == null) return null
        viewsByAccount[accountId]?.let { return it }
        val ctx = MutableContextWrapper(activeActivityContext ?: appContext)
        val wv = createConfiguredWebView(ctx, accountId, role = "kyara") ?: return null
        val bundle = AccountViews(accountId, ctx, wv)
        viewsByAccount[accountId] = bundle
        metaByAccount[accountId] = AccountViewMeta(url = KYARA_HOME_URL, loading = true)
        if (attachNow) {
            attachViewToHost(wv)
            if (hostContainer == null) wv.layout(0, 0, 1, 1)
            if (currentLiveAccount() != accountId) {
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
        onPageDone: (() -> Unit)? = null
    ): WebView? {
        val wv = BackgroundSafeWebView(ctx)
        if (!applyIsolatedProfileIfNeeded(wv, accountId)) {
            wv.destroy()
            metaByAccount[accountId] = AccountViewMeta(
                lastError = appContext.getString(com.kyaramanager.mobile.R.string.screen_multi_account_webview)
            )
            onMetaUpdated()
            return null
        }
        CockpitWebViewHelper.configureCommonSettings(wv)
        // Start silent before navigation, even when warming up a background account.
        setAudioMuted(wv, true)
        wv.setBackgroundColor(0xFF0B0A0F.toInt())
        wv.addJavascriptInterface(NativeJsBridge(accountId, bridge, ioExecutor, ::dispatchNativeCallbackJs), "__kmNative")
        wv.webChromeClient = object : WebChromeClient() {
            override fun onCreateWindow(
                view: WebView,
                isDialog: Boolean,
                isUserGesture: Boolean,
                resultMsg: Message?
            ): Boolean = CockpitWebViewHelper.handlePopupWindow(view, resultMsg) {
                applyIsolatedProfileIfNeeded(it, accountId)
            }
        }

        var callbackFired = false
        wv.webViewClient = object : WebViewClient() {
            override fun onPageStarted(view: WebView, url: String?, favicon: Bitmap?) {
                if (role == "kyara") {
                    viewsByAccount[accountId]?.contentReady = false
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
                    if (role == "kyara") {
                        viewsByAccount[accountId]?.let { bundle ->
                            bundle.contentReady = true
                            val pending = bundle.pendingMessages.drainValid(System.currentTimeMillis())
                            pending.forEach { msg ->
                                evaluateDeliverWithReinjectFallback(view, accountId, role, msg)
                            }
                        }
                        syncVisibility()
                    }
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

            override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
                val bundle = viewsByAccount[accountId]
                if (role == "games") {
                    if (bundle?.gamesView === view) bundle.gamesView = null
                } else if (bundle?.mainView === view) {
                    viewsByAccount.remove(accountId, bundle)
                    metaByAccount[accountId] = (metaByAccount[accountId] ?: AccountViewMeta()).copy(
                        loading = false,
                        lastError = "Session WebView rechargée"
                    )
                    onMetaUpdated()
                    if (kyaraLiveInteractive && visibleAccountId == accountId) {
                        mainHandler.post { ensureMainViewLocked(accountId, attachNow = true); syncVisibility() }
                    }
                }
                (view.parent as? ViewGroup)?.removeView(view)
                runCatching { view.destroy() }
                return true
            }
        }
        return wv
    }

    private fun applyIsolatedProfileIfNeeded(wv: WebView, accountId: String): Boolean {
        if (isPrimaryAccount(accountId)) return true
        if (!isMultiProfileSupported) return false
        return runCatching { WebViewCompat.setProfile(wv, "kyara-profile-$accountId") }.isSuccess
    }

    private fun injectPageHook(view: WebView) {
        if (pageHookJs.isNotBlank()) {
            view.evaluateJavascript(pageHookJs, null)
        }
    }

    private fun injectExtensionIntoKyara(view: WebView, accountId: String, role: String) {
        CockpitWebViewHelper.injectExtensionIntoKyara(
            view = view,
            accountId = accountId,
            role = role,
            appVersion = extensionVersion,
            liveNow = role == "kyara" && currentLiveAccount() == accountId,
            multiAccount = store.getAccounts().size >= 2,
            pageHookJs = pageHookJs,
            contentCss = contentCss,
            inPageCss = inPageCss,
            contentJs = contentJs
        )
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

    private fun evaluateDeliverWithReinjectFallback(view: WebView, accountId: String, role: String, msg: PendingJsMessage) {
        fun canDeliver(): Boolean {
            if (msg.canDeliver?.invoke() != false) return true
            val error = appContext.getString(com.kyaramanager.mobile.R.string.booster_wait_stale)
            bridge.resolveReply(msg.reqId, JSONObject().put("ok", false).put("skipped", true).put("error", error).toString(), null)
            return false
        }
        if (!canDeliver()) return
        view.evaluateJavascript(msg.jsCall) { res ->
            if (res == "\"missing\"") {
                injectExtensionIntoKyara(view, accountId, role)
                if (canDeliver()) view.evaluateJavascript(msg.jsCall, null)
            }
        }
    }

    fun refreshAudio() {
        mainHandler.post { syncAudio(currentLiveAccount()) }
    }

    private fun setAudioMuted(view: WebView, muted: Boolean) {
        if (WebViewFeature.isFeatureSupported(WebViewFeature.MUTE_AUDIO)) {
            WebViewCompat.setAudioMuted(view, muted)
        } else if (muted && view.url != null) {
            // Older WebViews cannot mute Web Audio. At least stop ongoing HTML media.
            view.evaluateJavascript("document.querySelectorAll('audio,video').forEach(el => el.pause());", null)
        }
    }

    private fun syncAudio(liveId: String?) {
        // Only the visible account can play Kyara audio. Auxiliary game views stay muted.
        val audible = liveId?.takeUnless { store.getPrefs().kyaraAudioMuted }?.let { viewsByAccount[it] }
        for (bundle in viewsByAccount.values) {
            if (bundle === audible || bundle.audioMuted) continue
            setAudioMuted(bundle.mainView, true)
            bundle.audioMuted = true
        }
        if (audible != null && audible.audioMuted) {
            setAudioMuted(audible.mainView, false)
            audible.audioMuted = false
        }
    }

    private fun syncVisibility() {
        val visId = currentLiveAccount()
        syncAudio(visId)
        for ((accId, bundle) in viewsByAccount) {
            val loadingOrQueued = !bundle.contentReady && (bundle.pendingMessages.isNotEmpty() || metaByAccount[accId]?.loading == true)
            val gamesBusy = (cyclingAccounts[accId] ?: 0) > 0 || bridge.isGamesRunActive(accId) || loadingOrQueued
            bundle.gamesView?.let { gv ->
                if (bridge.isGamesRunActive(accId)) {
                    CockpitWebViewHelper.applyBackgroundCyclingState(gv)
                } else {
                    CockpitWebViewHelper.applyFrozenIdleState(gv)
                }
            }
            when {
                accId == visId -> CockpitWebViewHelper.applyLiveState(bundle.mainView)
                gamesBusy -> CockpitWebViewHelper.applyBackgroundCyclingState(bundle.mainView)
                else -> CockpitWebViewHelper.applyFrozenIdleState(bundle.mainView)
            }
        }
    }

    private fun setBackgroundCyclingState(wv: WebView) = CockpitWebViewHelper.applyBackgroundCyclingState(wv)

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
        const val KYARA_SOUNDS_URL = "https://kyara.games/sons"
        const val KYARA_GAMES_URL = "https://kyara.games/jouer"
    }
}
