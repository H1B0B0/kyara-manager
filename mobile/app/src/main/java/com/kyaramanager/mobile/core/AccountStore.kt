package com.kyaramanager.mobile.core

import com.kyaramanager.mobile.service.NativeBoosterPolicy
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.util.UUID
import java.util.concurrent.CopyOnWriteArraySet
import java.util.concurrent.Executors

typealias StorageChangesMap = Map<String, Pair<Any?, Any?>>
typealias StorageChangeListener = (accountId: String, area: String, changes: StorageChangesMap) -> Unit

class AccountStore(
    private val baseDir: File,
    private val asyncLocalPersist: Boolean = false
) {
    val rootDir: File get() = baseDir
    private val persistExecutor by lazy {
        Executors.newSingleThreadExecutor { r -> Thread(r, "km-store-io").apply { isDaemon = true } }
    }
    private val lock = Any()
    private val accountsFile = File(baseDir, "accounts.json")
    private val prefsFile = File(baseDir, "mobile-prefs.json")
    private val discordFile = File(baseDir, "discord.json")
    private val accountsDir = File(baseDir, "accounts")

    private val accounts = mutableListOf<AccountRecord>()
    @Volatile private var accountsSnapshot: List<AccountRecord> = emptyList()
    @Volatile private var prefs = MobilePrefs()
    // A round trip A → B → A still revokes a plan computed before the switch.
    private var pilotRevision = 0L
    private val profileRevisions = mutableMapOf<String, Long>()
    @Volatile private var discord = DiscordConfig()
    private val localCache = mutableMapOf<String, JSONObject>()
    private val sessionCache = mutableMapOf<String, JSONObject>()
    private val listeners = CopyOnWriteArraySet<StorageChangeListener>()

    init {
        baseDir.mkdirs()
        accountsDir.mkdirs()
        load()
    }

    fun addStorageListener(listener: StorageChangeListener): () -> Unit {
        listeners.add(listener)
        return { listeners.remove(listener) }
    }

    private fun load() = synchronized(lock) {
        val rawAcc = readJsonArray(accountsFile)
        accounts.clear()
        if (rawAcc != null && rawAcc.length() > 0) {
            for (i in 0 until rawAcc.length()) {
                val obj = rawAcc.optJSONObject(i) ?: continue
                val id = obj.optString("id").trim()
                if (id.isNotEmpty()) {
                    accounts.add(
                        AccountRecord(
                            id = id,
                            name = obj.optString("name").ifBlank { "Compte Kyara" },
                            mode = AccountMode.fromWire(obj.optString("mode")),
                            createdAt = obj.optLong("createdAt", System.currentTimeMillis())
                        )
                    )
                }
            }
        }
        if (accounts.isEmpty()) {
            accounts.add(AccountRecord(id = "acc-1", name = "Compte principal", mode = AccountMode.SILENT))
            persistAccountsLocked()
            seedDefaultSettingsLocked("acc-1")
        }

        readJsonObject(prefsFile)?.let { obj ->
            prefs = MobilePrefs(
                selectedAccountId = obj.optString("selectedAccountId").ifBlank { accounts.first().id },
                backgroundServiceEnabled = obj.optBoolean("backgroundServiceEnabled", false),
                batteryEcoMode = obj.optBoolean("batteryEcoMode", true),
                keepWakeLock = obj.optBoolean("keepWakeLock", false),
                localDropAlerts = obj.optBoolean("localDropAlerts", true),
                localMarketAlerts = obj.optBoolean("localMarketAlerts", false),
                kyaraAudioMuted = obj.optBoolean("kyaraAudioMuted", false),
                autoCheckUpdates = obj.optBoolean("autoCheckUpdates", true),
                multiProfileSupported = obj.optBoolean("multiProfileSupported", true),
                dynamicColor = obj.optBoolean("dynamicColor", false),
                dynamicBackground = obj.optBoolean("dynamicBackground", true),
                lightTheme = obj.optBoolean("lightTheme", false),
                themeOnboardingShown = obj.optBoolean("themeOnboardingShown", false),
                lastNotifiedUpdateVersion = obj.optString("lastNotifiedUpdateVersion", ""),
                dismissedUpdateVersion = obj.optString("dismissedUpdateVersion", "")
            )
        }
        if (accounts.none { it.id == prefs.selectedAccountId }) {
            prefs = prefs.copy(selectedAccountId = accounts.first().id)
            persistPrefsLocked()
        }
        accountsSnapshot = accounts.toList()

        readJsonObject(discordFile)?.let { obj ->
            discord = DiscordDropNotifier.normalizeConfig(ExtensionMigration.discordFromJson(obj))
        }
    }

    fun getAccounts(): List<AccountRecord> = accountsSnapshot
    fun getAccount(id: String): AccountRecord? = accountsSnapshot.firstOrNull { it.id == id }

    // The default cookie jar belongs to the initial account even if that account is deleted.
    internal fun usesDefaultWebViewProfile(id: String): Boolean = id == "acc-1" && getAccount(id) != null
    fun getPrefs(): MobilePrefs = prefs

    fun updatePrefs(transform: (MobilePrefs) -> MobilePrefs): MobilePrefs = synchronized(lock) {
        val updated = transform(prefs)
        val validSel = if (accounts.any { it.id == updated.selectedAccountId }) updated.selectedAccountId else accounts.first().id
        if (prefs.selectedAccountId != validSel) pilotRevision++
        prefs = updated.copy(selectedAccountId = validSel)
        persistPrefsLocked()
        prefs
    }

    fun getDiscordConfig(): DiscordConfig = synchronized(lock) { discord }

    fun updateDiscordConfig(cfg: DiscordConfig): DiscordConfig = synchronized(lock) {
        discord = DiscordDropNotifier.normalizeConfig(cfg)
        writeSerialized(discordFile, ExtensionMigration.discordToJson(discord).toString(2))
        discord
    }

    fun createAccount(name: String, mode: AccountMode = AccountMode.SILENT): AccountRecord = synchronized(lock) {
        val label = name.trim().ifBlank { "Compte ${accounts.size + 1}" }
        val acc = AccountRecord(
            id = "acc-${UUID.randomUUID().toString().take(8)}",
            name = label,
            mode = mode,
            createdAt = System.currentTimeMillis()
        )
        pilotRevision++
        accounts.add(acc)
        accountsSnapshot = accounts.toList()
        seedDefaultSettingsLocked(acc.id)
        prefs = prefs.copy(selectedAccountId = acc.id)
        persistAccountsLocked()
        persistPrefsLocked()
        acc
    }

    fun updateAccount(id: String, name: String? = null, mode: AccountMode? = null): AccountRecord? = synchronized(lock) {
        val idx = accounts.indexOfFirst { it.id == id }
        if (idx < 0) return null
        val cur = accounts[idx]
        val updated = cur.copy(
            name = name?.trim()?.takeIf { it.isNotEmpty() } ?: cur.name,
            mode = mode ?: cur.mode
        )
        if (cur.mode != updated.mode) invalidateProfile(id)
        accounts[idx] = updated
        accountsSnapshot = accounts.toList()
        persistAccountsLocked()
        updated
    }

    fun deleteAccount(id: String): Boolean = synchronized(lock) {
        if (accounts.size <= 1) return false
        val removed = accounts.removeAll { it.id == id }
        if (!removed) return false
        pilotRevision++
        accountsSnapshot = accounts.toList()
        profileRevisions.remove(id)
        localCache.remove(id)
        sessionCache.remove(id)
        File(accountsDir, id).deleteRecursively()
        if (prefs.selectedAccountId == id) {
            prefs = prefs.copy(selectedAccountId = accounts.first().id)
            persistPrefsLocked()
        }
        persistAccountsLocked()
        true
    }

    fun storageGet(accountId: String, area: String, keysSpec: Any?): JSONObject {
        val result = JSONObject()
        val areaMap = synchronized(lock) { getAreaLocked(accountId, area) }
        when (keysSpec) {
            null, JSONObject.NULL -> {
                synchronized(lock) {
                    val it = areaMap.keys()
                    while (it.hasNext()) {
                        val k = it.next()
                        result.put(k, cloneJsonValue(areaMap.opt(k)))
                    }
                }
            }
            is String -> {
                synchronized(lock) {
                    if (areaMap.has(keysSpec)) {
                        result.put(keysSpec, cloneJsonValue(areaMap.opt(keysSpec)))
                    }
                }
            }
            is JSONArray -> {
                synchronized(lock) {
                    for (i in 0 until keysSpec.length()) {
                        val k = keysSpec.optString(i)
                        if (k.isNotEmpty() && areaMap.has(k)) {
                            result.put(k, cloneJsonValue(areaMap.opt(k)))
                        }
                    }
                }
            }
            is Collection<*> -> {
                synchronized(lock) {
                    for (rawK in keysSpec) {
                        val k = rawK?.toString() ?: continue
                        if (areaMap.has(k)) {
                            result.put(k, cloneJsonValue(areaMap.opt(k)))
                        }
                    }
                }
            }
            is JSONObject -> {
                synchronized(lock) {
                    val it = keysSpec.keys()
                    while (it.hasNext()) {
                        val k = it.next()
                        val v = if (areaMap.has(k)) areaMap.opt(k) else keysSpec.opt(k)
                        result.put(k, cloneJsonValue(v))
                    }
                }
            }
        }
        return result
    }

    fun storageSet(accountId: String, area: String, items: JSONObject): StorageChangesMap {
        val changes = synchronized(lock) { setStorageItemsLocked(accountId, area, items) }
        if (changes.isNotEmpty()) emitChanges(accountId, area, changes)
        return changes
    }

    private fun invalidateProfile(accountId: String) {
        profileRevisions[accountId] = (profileRevisions[accountId] ?: 0L) + 1
    }

    /** Capture before queuing work. Checking only the current value misses pause/resume and A/B/A. */
    internal fun pilotGuard(accountId: String): () -> Boolean = synchronized(lock) {
        val selected = pilotRevision
        val profile = profileRevisions[accountId]
        val valid = {
            synchronized(lock) {
                selected == pilotRevision && profile == profileRevisions[accountId] && getAccount(accountId) != null
            }
        }
        valid
    }

    fun readBoosterSelection(accountId: String, nowMs: Long = System.currentTimeMillis()): BoosterSelection =
        synchronized(lock) {
            val account = getAccount(accountId) ?: return@synchronized BoosterSelection(waiting = BoosterWait.PAUSED)
            NativeBoosterPolicy.selection(getAreaLocked(accountId, "local"), account.mode, nowMs)
        }

    /** null restores Auto. A blank string deliberately selects strict mode without an authorized target. */
    fun setBoosterSelection(accountId: String, packId: String?) {
        val changes = synchronized(lock) {
            if (getAccount(accountId) == null) return
            val settings = cloneJsonValue(getAreaLocked(accountId, "local").optJSONObject("settings")) as? JSONObject
                ?: JSONObject()
            val auto = BoosterSettings.automaticMode(settings)
            if (auto == "recommended_ev") settings.put("autoBoosterStrategy", "ev")
            settings.put("autoOpenMode", if (packId == null) auto else "custom")
                .put("autoOpenCustomPackId", packId.orEmpty())
            setStorageItemsLocked(accountId, "local", JSONObject().put("settings", settings))
        }
        if (changes.isNotEmpty()) emitChanges(accountId, "local", changes)
    }

    fun patchLocalSettings(accountId: String, patch: JSONObject) {
        val changes = synchronized(lock) {
            if (accounts.none { it.id == accountId }) return
            val settings = cloneJsonValue(getAreaLocked(accountId, "local").optJSONObject("settings")) as? JSONObject
                ?: JSONObject()
            if (patch.has("autoOpenMode") && BoosterSettings.isCustom(patch) &&
                !BoosterSettings.isCustom(settings) && !patch.has("autoOpenCustomPackId")) {
                settings.put("autoOpenCustomPackId", "")
            }
            if (patch.opt("autoOpenMode") == "recommended_new" && !patch.has("autoBoosterStrategy")) {
                settings.put("autoBoosterStrategy", "new")
            }
            if (!patch.has("autoOpenMode") && patch.has("autoBoosterStrategy") && !BoosterSettings.isCustom(settings)) {
                val mode = if (patch.opt("autoBoosterStrategy") == "ev") "recommended_ev" else "recommended_new"
                settings.put("autoOpenMode", mode)
            }
            patch.keys().forEach { key -> settings.put(key, patch.get(key)) }
            setStorageItemsLocked(accountId, "local", JSONObject().put("settings", settings))
        }
        if (changes.isNotEmpty()) emitChanges(accountId, "local", changes)
    }

    private fun setStorageItemsLocked(accountId: String, area: String, items: JSONObject): StorageChangesMap {
        val changes = linkedMapOf<String, Pair<Any?, Any?>>()
        val map = getAreaLocked(accountId, area)
        // A native request may finish after the WebView paused this account. Only a
        // verified reconnect writes the new snapshot and clears the marker together.
        val stillPaused = area == "local" && map.optLong(ANDROID_SESSION_PAUSED_AT, 0) > 0 &&
            items.optLong(ANDROID_SESSION_PAUSED_AT, -1) != 0L
        val keys = items.keys()
        while (keys.hasNext()) {
            val k = keys.next()
            if (stillPaused && (k == "kmDashboard" || k == "kmOwnedIds" || k == "kmOwnedCounts")) continue
            val rawNew = items.opt(k)
            if (rawNew == null || rawNew === JSONObject.NULL) continue
            val oldVal = map.opt(k)
            val newVal = cloneJsonValue(rawNew)
            if (area == "local" && k == "settings" && newVal is JSONObject) BoosterSettings.normalize(newVal)
            if (oldVal?.toString() != newVal?.toString()) {
                map.put(k, newVal)
                changes[k] = Pair(cloneJsonValue(oldVal), cloneJsonValue(newVal))
            }
        }
        if (changes.isNotEmpty() && area == "local") {
            if (changes.invalidatesNativePlan()) invalidateProfile(accountId)
            persistLocalLocked(accountId, map)
        }
        return changes
    }

    fun storageRemove(accountId: String, area: String, keysSpec: Any?): StorageChangesMap {
        val keys = when (keysSpec) {
            is String -> listOf(keysSpec)
            is JSONArray -> (0 until keysSpec.length()).mapNotNull { keysSpec.optString(it).takeIf { s -> s.isNotEmpty() } }
            is Collection<*> -> keysSpec.mapNotNull { it?.toString() }
            else -> emptyList()
        }
        val changes = linkedMapOf<String, Pair<Any?, Any?>>()
        synchronized(lock) {
            val map = getAreaLocked(accountId, area)
            for (k in keys) {
                if (map.has(k)) {
                    val oldVal = cloneJsonValue(map.opt(k))
                    map.remove(k)
                    changes[k] = Pair(oldVal, null)
                }
            }
            if (changes.isNotEmpty() && area == "local") {
                if (changes.invalidatesNativePlan()) invalidateProfile(accountId)
                persistLocalLocked(accountId, map)
            }
        }
        if (changes.isNotEmpty()) {
            emitChanges(accountId, area, changes)
        }
        return changes
    }

    fun readSummaryStats(accountId: String): AccountSummaryStats = synchronized(lock) {
        AccountSnapshotReader.readSummaryStats(getAreaLocked(accountId, "local"))
    }

    fun readPulls(accountId: String, accountName: String): List<PullEntry> = synchronized(lock) {
        AccountSnapshotReader.readPulls(getAreaLocked(accountId, "local"), accountId, accountName)
    }

    fun readJournal(accountId: String, accountName: String): List<JournalEntry> = synchronized(lock) {
        AccountSnapshotReader.readJournal(getAreaLocked(accountId, "local"), accountId, accountName)
    }

    fun importExtensionMigration(accountId: String, rawJson: String): ExtensionMigrationResult {
        val (result, bundle, _) = ExtensionMigration.parseAndPrepare(rawJson)
        if (result.ok && bundle != null) {
            storageSet(accountId, "local", bundle)
        }
        return result
    }

    fun exportAccountMigrationJson(accountId: String): String = synchronized(lock) {
        ExtensionMigration.exportBundle(getAreaLocked(accountId, "local"))
    }

    fun importMobileTransferBundle(bundle: MobileTransferBundle): MobileTransferImportResult {
        val existing = getAccounts()
        var pinnedTotal = 0
        var wishlistTotal = 0
        bundle.accounts.forEachIndexed { idx, acc ->
            val target = if (idx < existing.size) {
                updateAccount(existing[idx].id, name = acc.name, mode = acc.mode) ?: existing[idx]
            } else {
                createAccount(acc.name, acc.mode)
            }
            val curSettings = storageGet(target.id, "local", "settings").optJSONObject("settings") ?: JSONObject()
            val merged = JSONObject(acc.settings.toString()).apply {
                put("masterEnabled", curSettings.optBoolean("masterEnabled", false))
            }
            val patch = JSONObject().put("settings", merged)
            if (acc.pinnedCards.isNotEmpty()) {
                patch.put("kmPinnedCards", JSONArray(acc.pinnedCards))
                pinnedTotal += acc.pinnedCards.size
            }
            if (acc.wishlist.length() > 0) {
                patch.put("kmWishlist", acc.wishlist)
                wishlistTotal += acc.wishlist.length()
            }
            storageSet(target.id, "local", patch)
        }
        getAccounts().firstOrNull()?.id?.let { firstId ->
            updatePrefs { it.copy(selectedAccountId = firstId) }
        }
        val discordOk = bundle.discord?.let { updateDiscordConfig(it); true } ?: false
        return MobileTransferImportResult(
            ok = true,
            accountsImported = bundle.accounts.size,
            pinnedCount = pinnedTotal,
            wishlistCount = wishlistTotal,
            discordImported = discordOk
        )
    }

    private fun getAreaLocked(accountId: String, area: String): JSONObject {
        if (area == "session") {
            return sessionCache.getOrPut(accountId) { JSONObject() }
        }
        return localCache.getOrPut(accountId) {
            val file = File(File(accountsDir, accountId), "local.json")
            val local = readJsonObject(file) ?: JSONObject()
            local.optJSONObject("settings")?.let(BoosterSettings::normalize)
            // 1.3.4 could persist a late authenticated bootstrap alongside a reconnect pause.
            if (local.optLong(ANDROID_SESSION_PAUSED_AT, 0) > 0) {
                local.optJSONObject("kmDashboard")?.put("authenticated", false)
            }
            local
        }
    }

    private fun seedDefaultSettingsLocked(accountId: String) {
        val map = getAreaLocked(accountId, "local")
        if (!map.has("settings")) {
            map.put("settings", JSONObject().apply { put("masterEnabled", false) })
            persistLocalLocked(accountId, map)
        }
    }

    private fun emitChanges(accountId: String, area: String, changes: StorageChangesMap) {
        for (listener in listeners) {
            try {
                listener(accountId, area, changes)
            } catch (_: Exception) {
            }
        }
    }

    private fun persistAccountsLocked() {
        val arr = JSONArray()
        for (acc in accounts) {
            arr.put(JSONObject().apply {
                put("id", acc.id)
                put("name", acc.name)
                put("mode", acc.mode.wire)
                put("createdAt", acc.createdAt)
            })
        }
        writeSerialized(accountsFile, arr.toString(2))
    }

    private fun persistPrefsLocked() {
        val obj = JSONObject().apply {
            put("selectedAccountId", prefs.selectedAccountId)
            put("backgroundServiceEnabled", prefs.backgroundServiceEnabled)
            put("batteryEcoMode", prefs.batteryEcoMode)
            put("keepWakeLock", prefs.keepWakeLock)
            put("localDropAlerts", prefs.localDropAlerts)
            put("localMarketAlerts", prefs.localMarketAlerts)
            put("kyaraAudioMuted", prefs.kyaraAudioMuted)
            put("autoCheckUpdates", prefs.autoCheckUpdates)
            put("multiProfileSupported", prefs.multiProfileSupported)
            put("dynamicColor", prefs.dynamicColor)
            put("dynamicBackground", prefs.dynamicBackground)
            put("lightTheme", prefs.lightTheme)
            put("themeOnboardingShown", prefs.themeOnboardingShown)
            put("lastNotifiedUpdateVersion", prefs.lastNotifiedUpdateVersion)
            put("dismissedUpdateVersion", prefs.dismissedUpdateVersion)
        }
        writeSerialized(prefsFile, obj.toString(2))
    }

    private fun writeSerialized(target: File, payload: String) {
        if (asyncLocalPersist) {
            persistExecutor.execute { atomicWriteText(target, payload) }
        } else {
            atomicWriteText(target, payload)
        }
    }

    private fun persistLocalLocked(accountId: String, map: JSONObject) {
        val file = File(File(accountsDir, accountId), "local.json")
        val payload = map.toString()
        if (asyncLocalPersist) {
            persistExecutor.execute { atomicWriteText(file, payload) }
        } else {
            atomicWriteText(file, payload)
        }
    }

    companion object {
        const val ANDROID_SESSION_PAUSED_AT = "kmAndroidSessionPausedAt"
        fun cloneJsonValue(v: Any?): Any? = when (v) {
            null, JSONObject.NULL -> null
            is JSONObject -> JSONObject(v.toString())
            is JSONArray -> JSONArray(v.toString())
            else -> v
        }

        private fun readJsonObject(file: File): JSONObject? = try {
            if (!file.exists()) null else JSONObject(file.readText(Charsets.UTF_8))
        } catch (_: Exception) {
            null
        }

        private fun readJsonArray(file: File): JSONArray? = try {
            if (!file.exists()) null else JSONArray(file.readText(Charsets.UTF_8))
        } catch (_: Exception) {
            null
        }

        private val tmpSeq = java.util.concurrent.atomic.AtomicLong(0L)

        fun atomicWriteText(target: File, content: String) {
            target.parentFile?.mkdirs()
            val seq = tmpSeq.incrementAndGet()
            val tmp = File(target.parentFile, "${target.name}.$seq.tmp")
            tmp.writeText(content, Charsets.UTF_8)
            if (!tmp.renameTo(target)) {
                target.writeText(content, Charsets.UTF_8)
                tmp.delete()
            }
        }
    }
}
