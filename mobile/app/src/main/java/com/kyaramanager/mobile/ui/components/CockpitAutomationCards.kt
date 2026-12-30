package com.kyaramanager.mobile.ui.components

import com.kyaramanager.mobile.R
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.AutoAwesome
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.Recycling
import androidx.compose.material.icons.rounded.Remove
import androidx.compose.material.icons.rounded.Sell
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilledTonalIconButton
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.kyaramanager.mobile.core.BoosterSelection
import com.kyaramanager.mobile.ui.theme.ObsidianColors
import com.kyaramanager.mobile.ui.theme.semanticGold
import org.json.JSONArray
import org.json.JSONObject

@Composable
internal fun CockpitExpressActionsCard(
    boosterSelection: BoosterSelection,
    busyAction: String?,
    feedback: Pair<Boolean, String>?,
    onRunCommand: (commandType: String, label: String) -> Unit
) {
    val cs = MaterialTheme.colorScheme
    val context = LocalContext.current
    val wait = boosterSelection.strictWait
    CockpitCard(title = stringResource(R.string.screen_quick_actions)) {
        ExpressiveConnectedButtonRow(
            items = listOf(
                ExpressiveConnectedItem(stringResource(R.string.screen_full_cycle), Icons.Rounded.PlayArrow, enabled = busyAction == null) {
                    onRunCommand("km:cmd:run-cycle", context.getString(R.string.screen_full_cycle))
                },
                ExpressiveConnectedItem(stringResource(R.string.screen_booster), Icons.Rounded.AutoAwesome, enabled = busyAction == null && wait == null) {
                    onRunCommand("km:cmd:open-recommended", context.getString(R.string.screen_open_booster))
                }
            )
        )
        if (boosterSelection.custom) {
            val name = boosterSelection.targetName
            Text(
                text = if (wait != null) stringResource(wait.messageId)
                    else stringResource(R.string.booster_current_target, name.orEmpty()),
                fontSize = 12.sp,
                lineHeight = 16.sp,
                color = cs.onSurfaceVariant
            )
        }
        ExpressiveConnectedButtonRow(
            items = listOf(
                ExpressiveConnectedItem(stringResource(R.string.screen_sell), Icons.Rounded.Sell, enabled = busyAction == null) {
                    onRunCommand("km:cmd:sell-now", context.getString(R.string.screen_market_sale))
                },
                ExpressiveConnectedItem(stringResource(R.string.screen_recycle), Icons.Rounded.Recycling, enabled = busyAction == null) {
                    onRunCommand("km:cmd:recycle-now", context.getString(R.string.screen_recycling))
                }
            )
        )
        if (busyAction != null) {
            ExpressiveWavyLoadingBar(color = cs.primary, modifier = Modifier.fillMaxWidth())
            Text(stringResource(R.string.screen_action_in_progress, busyAction), color = cs.onSurfaceVariant, fontSize = 11.5.sp)
        }
        feedback?.let { (ok, msg) ->
            Text(
                text = msg,
                color = if (ok) ObsidianColors.Emerald else cs.error,
                fontSize = 12.sp
            )
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun CockpitPilotCadenceCard(settings: JSONObject, onPatch: (JSONObject) -> Unit) {
    val masterOn = settings.optBoolean("masterEnabled", false)
    val loopSec = settings.optInt("loopIntervalSec", 45)
    val dryRun = settings.optBoolean("dryRun", false)
    val safeMode = settings.optBoolean("multiAccountSafeMode", false)

    CockpitCard(title = stringResource(R.string.screen_pilot_and_timing)) {
        CockpitSwitchRow(stringResource(R.string.screen_enable_pilot), stringResource(R.string.screen_enable_pilot_hint), masterOn) {
            onPatch(JSONObject().put("masterEnabled", it))
        }
        CockpitSubLabel(stringResource(R.string.screen_cycle_interval))
        ExpressiveMorphingSegmentedRow(
            items = listOf(45 to stringResource(R.string.screen_seconds_short, 45),
                60 to stringResource(R.string.screen_seconds_short, 60),
                90 to stringResource(R.string.screen_seconds_short, 90),
                120 to stringResource(R.string.screen_seconds_short, 120)),
            selected = loopSec,
            onSelect = { sec -> onPatch(JSONObject().put("loopIntervalSec", sec)) }
        )
        CockpitSwitchRow(stringResource(R.string.screen_dry_run), stringResource(R.string.screen_dry_run_hint), dryRun) {
            onPatch(JSONObject().put("dryRun", it))
        }
        CockpitSwitchRow(stringResource(R.string.screen_safe_multi_account), stringResource(R.string.screen_safe_multi_account_hint), safeMode) {
            onPatch(JSONObject().put("multiAccountSafeMode", it))
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun CockpitBoostersCard(
    settings: JSONObject,
    selection: BoosterSelection,
    onSelect: (String?) -> Unit,
    onSync: () -> Unit,
    onPatch: (JSONObject) -> Unit
) {
    val autoBooster = settings.optBoolean("autoBoosterEnabled", settings.optBoolean("autoOpenEnabled", true))
    val dailyPack = if (selection.custom) settings.opt("autoOpenDailyPack") == true else settings.optBoolean("autoOpenDailyPack", true)
    val strategy = if (settings.optString("autoOpenMode") == "recommended_ev") "ev" else settings.optString("autoBoosterStrategy", "new")
    val goldenSniper = settings.optBoolean("autoOpenGoldenSniper", true)
    val pitySniper = settings.optBoolean("autoOpenPitySniper", true)
    val useBonus = settings.optBoolean("autoOpenUseBonusPacks", false)
    val reserve = settings.optInt("autoBoosterReserveFree", 0).coerceIn(0, 10)
    val minBatch = settings.optInt("autoOpenMinBatch", 1).coerceIn(1, 10)

    CockpitCard(title = stringResource(R.string.screen_automatic_boosters)) {
        CockpitSwitchRow(stringResource(R.string.screen_automatic_opening), stringResource(R.string.screen_automatic_opening_hint), autoBooster) {
            onPatch(JSONObject().put("autoBoosterEnabled", it).put("autoOpenEnabled", it))
        }
        CockpitSubLabel(stringResource(R.string.booster_mode))
        BoosterPicker(selection, onSelect, onSync)
        val dailyHint = if (selection.custom) R.string.booster_strict_daily else R.string.screen_daily_pack_hint
        val goldenHint = if (selection.custom) R.string.booster_strict_golden else R.string.screen_golden_sniper_hint
        val pityHint = if (selection.custom) R.string.booster_strict_mythic else R.string.screen_pity_sniper_hint
        CockpitSwitchRow(stringResource(R.string.screen_daily_pack), stringResource(dailyHint), dailyPack) {
            onPatch(JSONObject().put("autoOpenDailyPack", it))
        }
        if (!selection.custom) {
            CockpitSubLabel(stringResource(R.string.screen_booster_strategy))
            ExpressiveMorphingSegmentedRow(
                items = listOf("new" to stringResource(R.string.screen_new_cards), "ev" to stringResource(R.string.screen_expected_value)),
                selected = strategy,
                onSelect = { key -> onPatch(JSONObject().put("autoBoosterStrategy", key)) }
            )
        }
        CockpitSwitchRow(stringResource(R.string.screen_golden_sniper), stringResource(goldenHint), goldenSniper) {
            onPatch(JSONObject().put("autoOpenGoldenSniper", it))
        }
        CockpitSwitchRow(stringResource(R.string.screen_pity_sniper), stringResource(pityHint), pitySniper) {
            onPatch(JSONObject().put("autoOpenPitySniper", it))
        }
        CockpitSwitchRow(stringResource(R.string.screen_use_bonus_boosters), stringResource(R.string.screen_use_bonus_boosters_hint), useBonus) {
            onPatch(JSONObject().put("autoOpenUseBonusPacks", it))
        }
        CockpitStepperRow(stringResource(R.string.screen_free_boosters_reserve), reserve, 0, 10) {
            onPatch(JSONObject().put("autoBoosterReserveFree", it))
        }
        CockpitStepperRow(stringResource(R.string.screen_minimum_opening_batch), minBatch, 1, 10) {
            onPatch(JSONObject().put("autoOpenMinBatch", it))
        }
    }
}

@Composable
fun CockpitMissionsAndGamesCard(settings: JSONObject, onPatch: (JSONObject) -> Unit) {
    val claim = settings.optBoolean("autoClaimMissionsEnabled", settings.optBoolean("autoClaimMissions", true))
    val advent = settings.optBoolean("autoClaimAdventEnabled", true)
    val games = settings.optBoolean("autoGamesEnabled", true)
    val dedicated = settings.optBoolean("autoGamesDedicatedTab", true)

    CockpitCard(title = stringResource(R.string.screen_missions_advent_games)) {
        CockpitSwitchRow(stringResource(R.string.screen_claim_missions), stringResource(R.string.screen_claim_missions_hint), claim) {
            onPatch(JSONObject().put("autoClaimMissionsEnabled", it).put("autoClaimMissions", it))
        }
        CockpitSwitchRow(stringResource(R.string.screen_advent_calendar), stringResource(R.string.screen_advent_calendar_hint), advent) {
            onPatch(JSONObject().put("autoClaimAdventEnabled", it))
        }
        CockpitSwitchRow(stringResource(R.string.screen_auto_game_room), stringResource(R.string.screen_auto_game_room_hint), games) {
            onPatch(JSONObject().put("autoGamesEnabled", it))
        }
        CockpitSwitchRow(stringResource(R.string.screen_dedicated_mini_games), stringResource(R.string.screen_dedicated_mini_games_hint), dedicated) {
            onPatch(JSONObject().put("autoGamesDedicatedTab", it))
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun CockpitRecycleCard(settings: JSONObject, onPatch: (JSONObject) -> Unit) {
    val cs = MaterialTheme.colorScheme
    val enabled = settings.optBoolean("autoRecycleEnabled", true)
    val selectedRarities = jsonStringSet(settings.optJSONArray("autoRecycleRarities"), setOf("C", "U", "R"))
    val keepCopies = settings.optInt("autoRecycleKeepCopies", 1).coerceIn(1, 5)
    val maxNetMap = settings.optJSONObject("autoRecycleMaxNetByRarity") ?: JSONObject()

    CockpitCard(title = stringResource(R.string.screen_smart_auto_recycle)) {
        CockpitSwitchRow(stringResource(R.string.screen_recycle_weak_duplicates), stringResource(R.string.screen_recycle_weak_duplicates_hint), enabled) {
            onPatch(JSONObject().put("autoRecycleEnabled", it))
        }
        CockpitSubLabel(stringResource(R.string.screen_eligible_rarities))
        FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            listOf("C", "U", "R", "E").forEach { r ->
                val active = r in selectedRarities
                FilterChip(
                    selected = active,
                    onClick = {
                        val next = if (active) selectedRarities - r else selectedRarities + r
                        onPatch(JSONObject().put("autoRecycleRarities", JSONArray(next.toList())))
                    },
                    label = { Text(r, fontSize = 12.sp, fontWeight = FontWeight.SemiBold) },
                    colors = FilterChipDefaults.filterChipColors(
                        selectedContainerColor = cs.secondaryContainer,
                        selectedLabelColor = cs.onSecondaryContainer
                    )
                )
            }
        }
        CockpitStepperRow(stringResource(R.string.screen_copies_to_keep), keepCopies, 1, 5) {
            onPatch(JSONObject().put("autoRecycleKeepCopies", it))
        }
        HorizontalDivider(color = cs.outlineVariant.copy(alpha = 0.4f))
        CockpitSubLabel(stringResource(R.string.screen_max_net_gain_per_rarity))
        listOf("C" to stringResource(R.string.screen_common_short), "U" to stringResource(R.string.screen_uncommon_short), "R" to stringResource(R.string.screen_rare_short), "E" to stringResource(R.string.screen_epic_short)).forEach { (code, label) ->
            val curVal = maxNetMap.optInt(code, 0)
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Text(label, color = cs.onSurface, fontSize = 12.5.sp, modifier = Modifier.weight(1f))
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                    TextButton(
                        onClick = {
                            val nextMap = JSONObject(maxNetMap.toString()).apply { remove(code) }
                            onPatch(JSONObject().put("autoRecycleMaxNetByRarity", nextMap))
                        },
                        contentPadding = PaddingValues(horizontal = 6.dp, vertical = 2.dp)
                    ) {
                        Text(if (curVal <= 0) stringResource(R.string.screen_mode_auto) else stringResource(R.string.screen_reset), fontSize = 11.sp, color = if (curVal <= 0) cs.primary else cs.onSurfaceVariant)
                    }
                    StepMiniButton(Icons.Rounded.Remove, enabled = curVal > 0) {
                        val nextVal = (curVal - 1).coerceAtLeast(0)
                        val nextMap = JSONObject(maxNetMap.toString())
                        if (nextVal <= 0) nextMap.remove(code) else nextMap.put(code, nextVal)
                        onPatch(JSONObject().put("autoRecycleMaxNetByRarity", nextMap))
                    }
                    Text(
                        text = if (curVal > 0) "$curVal ◆" else stringResource(R.string.screen_mode_auto),
                        color = semanticGold(),
                        fontFamily = FontFamily.Monospace,
                        fontSize = 12.sp,
                        fontWeight = FontWeight.Bold
                    )
                    StepMiniButton(Icons.Rounded.Add, enabled = curVal < 500) {
                        val nextMap = JSONObject(maxNetMap.toString()).put(code, (curVal + 1).coerceAtMost(500))
                        onPatch(JSONObject().put("autoRecycleMaxNetByRarity", nextMap))
                    }
                }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
fun CockpitSellCard(settings: JSONObject, listingLimit: Int, onPatch: (JSONObject) -> Unit) {
    val cs = MaterialTheme.colorScheme
    val enabled = settings.optBoolean("autoSellEnabled", true)
    val sellMode = settings.optString("autoSellMode", "adaptive")
    val rarities = jsonStringSet(settings.optJSONArray("autoSellRarities"), setOf("C", "U", "R", "E"))
    val maxListings = settings.optInt("autoSellMaxListings", 10).coerceAtLeast(1).coerceAtMost(listingLimit)
    val durationHours = settings.optInt("autoSellDurationHours", 12)
    val turbo = settings.optBoolean("autoSellTurboLiquidity", true)
    val crashProt = settings.optBoolean("autoSellCrashProtection", true)

    CockpitCard(title = stringResource(R.string.screen_market_auto_sale)) {
        CockpitSwitchRow(stringResource(R.string.screen_auto_listings), stringResource(R.string.screen_auto_listings_hint), enabled) {
            onPatch(JSONObject().put("autoSellEnabled", it))
        }
        CockpitSubLabel(stringResource(R.string.screen_pricing_profile))
        SingleChoiceSegmentedButtonRow(modifier = Modifier.fillMaxWidth()) {
            listOf("adaptive" to stringResource(R.string.screen_pricing_adaptive), "fast" to stringResource(R.string.screen_pricing_fast), "normal" to stringResource(R.string.screen_pricing_normal), "patient" to stringResource(R.string.screen_pricing_patient))
                .forEachIndexed { idx, (key, lbl) ->
                    SegmentedButton(
                        selected = sellMode == key,
                        onClick = { onPatch(JSONObject().put("autoSellMode", key)) },
                        shape = SegmentedButtonDefaults.itemShape(index = idx, count = 4)
                    ) {
                        Text(
                            text = lbl,
                            fontSize = 11.sp,
                            maxLines = 1,
                            softWrap = false,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                }
        }
        CockpitSubLabel(stringResource(R.string.screen_rarities_for_sale))
        FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            listOf("C", "U", "R", "E", "L", "M").forEach { r ->
                val active = r in rarities
                FilterChip(
                    selected = active,
                    onClick = {
                        val next = if (active) rarities - r else rarities + r
                        onPatch(
                            JSONObject()
                                .put("autoSellRarities", JSONArray(next.toList()))
                                .put("autoSellIncludeL", "L" in next)
                                .put("autoSellIncludeM", "M" in next)
                        )
                    },
                    label = { Text(r, fontSize = 12.sp, fontWeight = FontWeight.SemiBold) },
                    colors = FilterChipDefaults.filterChipColors(
                        selectedContainerColor = cs.secondaryContainer,
                        selectedLabelColor = cs.onSecondaryContainer
                    )
                )
            }
        }
        CockpitStepperRow(stringResource(R.string.screen_active_listing_limit), maxListings, 1, listingLimit) {
            onPatch(JSONObject().put("autoSellMaxListings", it))
        }
        CockpitSubLabel(stringResource(R.string.screen_listing_duration))
        SingleChoiceSegmentedButtonRow(modifier = Modifier.fillMaxWidth()) {
            val durations = listOf(12, 24, 48)
            durations.forEachIndexed { idx, hrs ->
                SegmentedButton(
                    selected = durationHours == hrs,
                    onClick = { onPatch(JSONObject().put("autoSellDurationHours", hrs)) },
                    shape = SegmentedButtonDefaults.itemShape(index = idx, count = durations.size)
                ) {
                    Text(stringResource(R.string.screen_hours_short, hrs), fontSize = 12.sp)
                }
            }
        }
        CockpitSwitchRow(stringResource(R.string.screen_turbo_liquidity), stringResource(R.string.screen_turbo_liquidity_hint), turbo) {
            onPatch(JSONObject().put("autoSellTurboLiquidity", it))
        }
        CockpitSwitchRow(stringResource(R.string.screen_crash_protection), stringResource(R.string.screen_crash_protection_hint), crashProt) {
            onPatch(JSONObject().put("autoSellCrashProtection", it))
        }
    }
}

@Composable
fun CockpitBuyAndWishlistCard(settings: JSONObject, onPatch: (JSONObject) -> Unit) {
    val wishlistAuto = settings.optBoolean("wishlistAutoBuyEnabled", false)
    val flipAuto = settings.optBoolean("autoMarketEnabled", settings.optBoolean("autoBuyFlipEnabled", false))
    val missingAuto = settings.optBoolean("autoBuyMissingEnabled", false)
    val renaissanceFocus = settings.optBoolean("renaissanceFocusEnabled", false)
    val reserve = settings.optInt("autoMarketReserveChakra", settings.optInt("autoBuyMinChakraReserve", 200)).coerceIn(0, 5000)

    CockpitCard(title = stringResource(R.string.screen_auto_buy_renaissance)) {
        CockpitSwitchRow(stringResource(R.string.screen_wishlist_auto_buy), stringResource(R.string.screen_wishlist_auto_buy_hint), wishlistAuto) {
            onPatch(JSONObject().put("wishlistAutoBuyEnabled", it))
        }
        CockpitSwitchRow(stringResource(R.string.screen_auto_market_flip), stringResource(R.string.screen_auto_market_flip_hint), flipAuto) {
            onPatch(JSONObject().put("autoMarketEnabled", it).put("autoBuyFlipEnabled", it))
        }
        CockpitSwitchRow(stringResource(R.string.screen_complete_missing_cards), stringResource(R.string.screen_complete_missing_cards_hint), missingAuto) {
            onPatch(JSONObject().put("autoBuyMissingEnabled", it))
        }
        CockpitSwitchRow(stringResource(R.string.screen_renaissance_priority), stringResource(R.string.screen_renaissance_priority_hint), renaissanceFocus) {
            onPatch(JSONObject().put("renaissanceFocusEnabled", it))
        }
        CockpitStepperRow(stringResource(R.string.screen_minimum_chakra_reserve), reserve, 0, 5000, step = 50, suffix = " ◆") {
            onPatch(JSONObject().put("autoMarketReserveChakra", it).put("autoBuyMinChakraReserve", it))
        }
    }
}

@Composable
private fun CockpitCard(title: String, content: @Composable () -> Unit) {
    val cs = MaterialTheme.colorScheme
    Surface(
        color = cs.surfaceContainer.copy(alpha = 0.84f),
        border = BorderStroke(1.dp, cs.outlineVariant),
        shape = RoundedCornerShape(28.dp),
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Text(title, color = cs.onSurface, fontSize = 15.5.sp, fontWeight = FontWeight.Bold)
            content()
        }
    }
}

@Composable
private fun CockpitSubLabel(text: String) {
    Text(
        text = text,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        fontSize = 11.5.sp,
        fontWeight = FontWeight.SemiBold
    )
}

@Composable
private fun CockpitSwitchRow(title: String, subtitle: String, checked: Boolean, onCheckedChange: (Boolean) -> Unit) {
    val cs = MaterialTheme.colorScheme
    Row(
        modifier = Modifier.fillMaxWidth(),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        Column(modifier = Modifier.weight(1f)) {
            Text(title, color = cs.onSurface, fontSize = 13.sp, fontWeight = FontWeight.Medium)
            Text(subtitle, color = cs.onSurfaceVariant, fontSize = 11.5.sp, lineHeight = 15.sp)
        }
        ExpressiveSwitch(checked = checked, onCheckedChange = onCheckedChange)
    }
}

@Composable
private fun CockpitStepperRow(
    label: String,
    value: Int,
    min: Int,
    max: Int,
    step: Int = 1,
    suffix: String = "",
    onChange: (Int) -> Unit
) {
    val cs = MaterialTheme.colorScheme
    Row(
        modifier = Modifier.fillMaxWidth(),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween
    ) {
        Text(label, color = cs.onSurface, fontSize = 12.5.sp, modifier = Modifier.weight(1f))
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            StepMiniButton(Icons.Rounded.Remove, enabled = value > min) { onChange((value - step).coerceAtLeast(min)) }
            Text("$value$suffix", color = cs.onSurface, fontFamily = FontFamily.Monospace, fontWeight = FontWeight.Bold, fontSize = 13.sp)
            StepMiniButton(Icons.Rounded.Add, enabled = value < max) { onChange((value + step).coerceAtMost(max)) }
        }
    }
}

@Composable
private fun StepMiniButton(icon: androidx.compose.ui.graphics.vector.ImageVector, enabled: Boolean, onClick: () -> Unit) {
    FilledTonalIconButton(
        onClick = onClick,
        enabled = enabled,
        shape = RoundedCornerShape(10.dp),
        modifier = Modifier.size(30.dp)
    ) {
        Icon(icon, contentDescription = null, modifier = Modifier.size(16.dp))
    }
}

private fun jsonStringSet(arr: JSONArray?, fallback: Set<String>): Set<String> {
    if (arr == null) return fallback
    val out = linkedSetOf<String>()
    for (i in 0 until arr.length()) {
        val v = arr.optString(i).trim().uppercase()
        if (v.isNotBlank()) out.add(v)
    }
    return out
}
