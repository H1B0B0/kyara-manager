package com.kyaramanager.mobile.ui.screens

import android.os.Build
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.material3.AssistChip
import androidx.compose.material3.AssistChipDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.kyaramanager.mobile.MobileUiState
import com.kyaramanager.mobile.R
import com.kyaramanager.mobile.core.AppLanguage
import com.kyaramanager.mobile.core.DiscordConfig
import com.kyaramanager.mobile.core.ExtensionMigrationResult
import com.kyaramanager.mobile.core.MobilePrefs
import com.kyaramanager.mobile.core.MobileTransferImportResult
import com.kyaramanager.mobile.ui.components.AppUpdatesCard
import com.kyaramanager.mobile.ui.components.ExpressiveButton
import com.kyaramanager.mobile.ui.components.ExpressiveMorphingSegmentedRow
import com.kyaramanager.mobile.ui.components.ExpressiveSwitch
import com.kyaramanager.mobile.ui.components.SettingsSectionCard
import com.kyaramanager.mobile.ui.components.TransferAndBackupCard
import com.kyaramanager.mobile.ui.theme.ObsidianColors
import com.kyaramanager.mobile.ui.theme.semanticEmerald
import com.kyaramanager.mobile.ui.theme.semanticWarning

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
fun SettingsScreen(
    state: MobileUiState,
    language: AppLanguage,
    onSelectLanguage: (AppLanguage) -> Unit,
    onUpdatePrefs: ((MobilePrefs) -> MobilePrefs) -> Unit,
    onRequestBatteryExemption: () -> Unit,
    onOpenAppSettings: () -> Unit,
    onSaveDiscord: (DiscordConfig) -> Unit,
    onTestDiscord: (DiscordConfig, (Boolean, String) -> Unit) -> Unit,
    onScanTransferQr: () -> Unit,
    onImportTransferCode: (String) -> MobileTransferImportResult,
    onImportJson: (String) -> ExtensionMigrationResult,
    onExportJson: () -> String,
    onCheckUpdates: () -> Unit,
    onInstallUpdate: () -> Unit,
    onOpenUrl: (String) -> Unit
) {
    val cs = MaterialTheme.colorScheme
    val context = LocalContext.current
    val haptics = LocalHapticFeedback.current
    var discordDraft by remember(state.discordConfig) { mutableStateOf(state.discordConfig) }
    var discordFeedback by remember { mutableStateOf<Pair<Boolean, String>?>(null) }

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .imePadding(),
        contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 12.dp, bottom = 124.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 2.dp, vertical = 2.dp),
                verticalArrangement = Arrangement.spacedBy(2.dp)
            ) {
                Text(
                    text = stringResource(R.string.shell_nav_settings),
                    color = cs.onBackground,
                    fontSize = 24.sp,
                    fontWeight = FontWeight.ExtraBold,
                    letterSpacing = (-0.5).sp
                )
                Text(
                    text = stringResource(R.string.shell_settings_intro),
                    color = cs.onSurfaceVariant,
                    fontSize = 12.sp
                )
            }
        }

        item {
            SettingsSectionCard(title = stringResource(R.string.shell_language_title)) {
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    AppLanguage.entries.forEach { option ->
                        FilterChip(
                            selected = language == option,
                            onClick = { onSelectLanguage(option) },
                            label = { Text(stringResource(option.label)) }
                        )
                    }
                }
            }
        }

        item {
            SettingsSectionCard(title = stringResource(R.string.shell_appearance)) {
                ExpressiveMorphingSegmentedRow(
                    items = listOf(false to stringResource(R.string.shell_theme_dark), true to stringResource(R.string.shell_theme_light)),
                    selected = state.prefs.lightTheme,
                    onSelect = { isLight ->
                        onUpdatePrefs { it.copy(lightTheme = isLight) }
                    }
                )
                SettingSwitchRow(
                    title = stringResource(R.string.shell_dynamic_background),
                    subtitle = stringResource(R.string.shell_dynamic_background_details),
                    checked = state.prefs.dynamicBackground,
                    onCheckedChange = { v ->
                        haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                        onUpdatePrefs { it.copy(dynamicBackground = v) }
                    }
                )
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    SettingSwitchRow(
                        title = stringResource(R.string.shell_device_colors),
                        subtitle = stringResource(R.string.shell_device_colors_details),
                        checked = state.prefs.dynamicColor,
                        onCheckedChange = { v ->
                            haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                            onUpdatePrefs { it.copy(dynamicColor = v) }
                        }
                    )
                }
            }
        }

        item {
            SettingsSectionCard(title = stringResource(R.string.shell_background_settings)) {
                SettingSwitchRow(
                    title = stringResource(R.string.shell_persistent_service),
                    subtitle = stringResource(R.string.shell_persistent_service_details),
                    checked = state.prefs.backgroundServiceEnabled,
                    onCheckedChange = { v -> onUpdatePrefs { it.copy(backgroundServiceEnabled = v) } }
                )
                SettingSwitchRow(
                    title = stringResource(R.string.shell_battery_preset),
                    subtitle = stringResource(R.string.shell_battery_preset_details),
                    checked = state.prefs.batteryEcoMode,
                    onCheckedChange = { v -> onUpdatePrefs { it.copy(batteryEcoMode = v) } }
                )
                SettingSwitchRow(
                    title = stringResource(R.string.shell_wake_lock),
                    subtitle = stringResource(R.string.shell_wake_lock_details),
                    checked = state.prefs.keepWakeLock,
                    onCheckedChange = { v -> onUpdatePrefs { it.copy(keepWakeLock = v) } }
                )
                SettingSwitchRow(
                    title = stringResource(R.string.shell_drop_alerts),
                    subtitle = stringResource(R.string.shell_drop_alerts_details),
                    checked = state.prefs.localDropAlerts,
                    onCheckedChange = { v -> onUpdatePrefs { it.copy(localDropAlerts = v) } }
                )
                SettingSwitchRow(
                    title = stringResource(R.string.shell_market_alerts),
                    subtitle = stringResource(R.string.shell_market_alerts_details),
                    checked = state.prefs.localMarketAlerts,
                    onCheckedChange = { v -> onUpdatePrefs { it.copy(localMarketAlerts = v) } }
                )

                HorizontalDivider(color = cs.outlineVariant.copy(alpha = 0.5f))

                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    DiagnosticChip(
                        label = if (state.ignoringBatteryOptimizations) stringResource(R.string.shell_battery_unrestricted) else stringResource(R.string.shell_battery_optimized),
                        ok = state.ignoringBatteryOptimizations,
                        onClick = onRequestBatteryExemption
                    )
                    DiagnosticChip(
                        label = if (state.hasNotificationPermission) stringResource(R.string.shell_notifications_granted) else stringResource(R.string.shell_notifications_blocked),
                        ok = state.hasNotificationPermission,
                        onClick = onOpenAppSettings
                    )
                    DiagnosticChip(
                        label = if (state.serviceRunning) stringResource(R.string.shell_service_active) else stringResource(R.string.shell_service_stopped),
                        ok = state.serviceRunning,
                        onClick = onOpenAppSettings
                    )
                }

                Text(
                    text = stringResource(R.string.shell_battery_tip),
                    color = cs.onSurfaceVariant,
                    fontSize = 11.5.sp,
                    lineHeight = 15.5.sp
                )

                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                    OutlinedButton(
                        onClick = onRequestBatteryExemption,
                        border = BorderStroke(
                            1.dp,
                            if (state.ignoringBatteryOptimizations) semanticEmerald() else semanticWarning()
                        ),
                        shape = MaterialTheme.shapes.small,
                        modifier = Modifier.weight(1f)
                    ) {
                        Text(
                            text = if (state.ignoringBatteryOptimizations) stringResource(R.string.shell_battery_ok) else stringResource(R.string.shell_disable_eco),
                            color = if (state.ignoringBatteryOptimizations) semanticEmerald() else semanticWarning(),
                            fontSize = 12.sp,
                            fontWeight = FontWeight.SemiBold
                        )
                    }
                    OutlinedButton(
                        onClick = onOpenAppSettings,
                        border = BorderStroke(1.dp, cs.outline),
                        shape = MaterialTheme.shapes.small,
                        modifier = Modifier.weight(1f)
                    ) {
                        Text(stringResource(R.string.shell_app_info), color = cs.onSurface, fontSize = 12.sp)
                    }
                }
            }
        }

        item {
            SettingsSectionCard(title = stringResource(R.string.shell_discord_share)) {
                SettingSwitchRow(
                    title = stringResource(R.string.shell_discord_enable),
                    subtitle = stringResource(R.string.shell_discord_drops),
                    checked = discordDraft.enabled,
                    onCheckedChange = { v -> discordDraft = discordDraft.copy(enabled = v) }
                )

                SingleChoiceSegmentedButtonRow(modifier = Modifier.fillMaxWidth()) {
                    listOf("webhook" to stringResource(R.string.shell_discord_webhook), "relay" to stringResource(R.string.shell_discord_relay)).forEachIndexed { idx, (modeKey, label) ->
                        SegmentedButton(
                            selected = discordDraft.mode == modeKey,
                            onClick = { discordDraft = discordDraft.copy(mode = modeKey) },
                            shape = SegmentedButtonDefaults.itemShape(index = idx, count = 2),
                            colors = SegmentedButtonDefaults.colors(
                                activeContainerColor = cs.primaryContainer,
                                activeContentColor = cs.onPrimaryContainer,
                                inactiveContainerColor = cs.surfaceContainerLow,
                                inactiveContentColor = cs.onSurfaceVariant
                            )
                        ) {
                            Text(label, fontSize = 12.sp)
                        }
                    }
                }

                OutlinedTextField(
                    value = if (discordDraft.mode == "relay") discordDraft.relayUrl else discordDraft.webhookUrl,
                    onValueChange = { txt ->
                        discordDraft = if (discordDraft.mode == "relay") discordDraft.copy(relayUrl = txt)
                        else discordDraft.copy(webhookUrl = txt)
                    },
                    label = { Text(if (discordDraft.mode == "relay") stringResource(R.string.shell_discord_relay_url) else stringResource(R.string.shell_discord_webhook_url), fontSize = 12.sp) },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )

                if (discordDraft.mode == "relay") {
                    OutlinedTextField(
                        value = discordDraft.relayMemberKey,
                        onValueChange = { discordDraft = discordDraft.copy(relayMemberKey = it) },
                        label = { Text(stringResource(R.string.shell_discord_member_key), fontSize = 12.sp) },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                }

                FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    listOf("M" to stringResource(R.string.shell_rarity_mythic), "L" to stringResource(R.string.shell_rarity_legendary), "E" to stringResource(R.string.shell_rarity_epic), "R" to stringResource(R.string.shell_rarity_rare)).forEach { (code, lbl) ->
                        val active = discordDraft.rarities.contains(code)
                        FilterChip(
                            selected = active,
                            onClick = {
                                val next = if (active) discordDraft.rarities - code else discordDraft.rarities + code
                                discordDraft = discordDraft.copy(rarities = next)
                            },
                            label = { Text(lbl, fontSize = 11.sp) },
                            colors = FilterChipDefaults.filterChipColors(
                                selectedContainerColor = cs.secondaryContainer,
                                selectedLabelColor = cs.onSecondaryContainer
                            )
                        )
                    }
                }

                OutlinedTextField(
                    value = discordDraft.displayName,
                    onValueChange = { discordDraft = discordDraft.copy(displayName = it) },
                    label = { Text(stringResource(R.string.shell_discord_display_name), fontSize = 12.sp) },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )

                SettingSwitchRow(
                    title = stringResource(R.string.shell_discord_only_new),
                    subtitle = stringResource(R.string.shell_discord_only_new_details),
                    checked = discordDraft.onlyNewCards,
                    onCheckedChange = { discordDraft = discordDraft.copy(onlyNewCards = it) }
                )

                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                    ExpressiveButton(
                        onClick = {
                            onSaveDiscord(discordDraft)
                            discordFeedback = Pair(true, context.getString(R.string.shell_discord_saved))
                        },
                        modifier = Modifier.weight(1f)
                    ) {
                        Text(stringResource(R.string.shell_save), fontWeight = FontWeight.SemiBold, fontSize = 13.sp)
                    }
                    OutlinedButton(
                        onClick = {
                            onTestDiscord(discordDraft) { ok, msg -> discordFeedback = Pair(ok, msg) }
                        },
                        border = BorderStroke(1.dp, cs.outline),
                        shape = MaterialTheme.shapes.small,
                        modifier = Modifier.weight(1f)
                    ) {
                        Text(stringResource(R.string.shell_discord_test), color = cs.onSurface, fontSize = 13.sp)
                    }
                }

                discordFeedback?.let { (ok, msg) ->
                    Text(
                        text = msg,
                        color = if (ok) semanticEmerald() else cs.error,
                        fontSize = 12.sp
                    )
                }
            }
        }

        item {
            TransferAndBackupCard(
                onScanTransferQr = onScanTransferQr,
                onImportTransferCode = onImportTransferCode,
                onImportJson = onImportJson,
                onExportJson = onExportJson
            )
        }

        item {
            AppUpdatesCard(
                state = state,
                onCheckUpdates = onCheckUpdates,
                onInstallUpdate = onInstallUpdate,
                onOpenUrl = onOpenUrl
            )
        }
    }
}

@Composable
private fun DiagnosticChip(label: String, ok: Boolean, onClick: () -> Unit) {
    val cs = MaterialTheme.colorScheme
    AssistChip(
        onClick = onClick,
        label = {
            Text(
                text = label,
                fontSize = 11.sp,
                color = if (ok) semanticEmerald() else semanticWarning()
            )
        },
        colors = AssistChipDefaults.assistChipColors(containerColor = cs.surfaceContainerHighest)
    )
}

@Composable
private fun SettingSwitchRow(
    title: String,
    subtitle: String,
    checked: Boolean,
    onCheckedChange: (Boolean) -> Unit
) {
    val cs = MaterialTheme.colorScheme
    Row(
        modifier = Modifier.fillMaxWidth(),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        Column(modifier = Modifier.weight(1f)) {
            Text(title, color = cs.onSurface, fontSize = 13.sp, fontWeight = FontWeight.Medium)
            Text(subtitle, color = cs.onSurfaceVariant, fontSize = 11.5.sp, lineHeight = 15.5.sp)
        }
        ExpressiveSwitch(checked = checked, onCheckedChange = onCheckedChange)
    }
}
