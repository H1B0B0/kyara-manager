package com.kyaramanager.mobile.ui.components

import androidx.annotation.StringRes
import com.kyaramanager.mobile.R
import com.kyaramanager.mobile.core.AccountStore
import com.kyaramanager.mobile.core.BoosterOption
import com.kyaramanager.mobile.core.BoosterSelection
import com.kyaramanager.mobile.core.BoosterWait

/** Shared by the native picker and both recommended-open buttons. */
internal class BoosterControls(private val store: AccountStore) {
    fun read(accountId: String): BoosterSelection = store.readBoosterSelection(accountId)

    fun select(accountId: String, packId: String?): BoosterSelection {
        // null explicitly restores Auto. A blank choice arms strict mode without picking a default.
        store.setBoosterSelection(accountId, packId)
        return read(accountId)
    }

    fun openRecommended(accountId: String, onWait: (BoosterWait) -> Unit, onOpen: (BoosterSelection) -> Unit) {
        // Read again at tap time. A quota, a protected draw or the pilot may have changed.
        if (store.getAccount(accountId) == null) return onWait(BoosterWait.PAUSED)
        val selection = read(accountId)
        val wait = selection.strictWait
        if (wait != null) onWait(wait) else onOpen(selection)
    }
}

internal val BoosterSelection.strictWait: BoosterWait?
    get() {
        if (!custom) return null
        waiting?.let { return it }
        val id = packId?.takeIf { it.isNotBlank() } ?: return BoosterWait.EMPTY
        val target = packs.firstOrNull { it.id == id } ?: return BoosterWait.MISSING
        return target.waiting
    }

internal val BoosterSelection.targetName: String?
    get() {
        if (!custom) return automatic?.takeIf { waiting == null }?.let { displayName(it) }
        val id = packId?.takeIf { it.isNotBlank() } ?: return null
        return packs.firstOrNull { it.id == id }?.let { displayName(it) } ?: id
    }

internal fun BoosterSelection.displayName(pack: BoosterOption): String {
    val name = pack.name.ifBlank { return pack.id }
    return if (packs.any { it.id != pack.id && it.name == name }) "$name (${pack.id})" else name
}

@get:StringRes
internal val BoosterWait.messageId: Int
    get() = when (this) {
        BoosterWait.PAUSED -> R.string.booster_wait_paused
        BoosterWait.EMPTY -> R.string.booster_wait_empty
        BoosterWait.MISSING -> R.string.booster_wait_missing
        BoosterWait.STALE -> R.string.booster_wait_stale
        BoosterWait.UNKNOWN -> R.string.booster_wait_unknown
        BoosterWait.EXHAUSTED -> R.string.booster_wait_exhausted
        BoosterWait.UNAVAILABLE -> R.string.booster_wait_unavailable
        BoosterWait.DAILY -> R.string.booster_wait_daily
        BoosterWait.BONUS -> R.string.booster_wait_bonus
        BoosterWait.RESERVE -> R.string.booster_wait_reserve
        BoosterWait.BATCH -> R.string.booster_wait_batch
        BoosterWait.MYTHIC -> R.string.booster_wait_mythic
        BoosterWait.GOLDEN -> R.string.booster_wait_golden
    }
