package com.kyaramanager.mobile.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.kyaramanager.mobile.BuildConfig
import com.kyaramanager.mobile.MobileUiState
import com.kyaramanager.mobile.core.DiscordConfig
import com.kyaramanager.mobile.core.ExtensionMigrationResult
import com.kyaramanager.mobile.core.MobilePrefs
import com.kyaramanager.mobile.core.MobileTransferCodec
import com.kyaramanager.mobile.core.MobileTransferImportResult
import com.kyaramanager.mobile.core.UpdateChecker
import com.kyaramanager.mobile.ui.theme.ObsidianColors

@Composable
fun SettingsScreen(
    state: MobileUiState,
    onUpdatePrefs: ((MobilePrefs) -> MobilePrefs) -> Unit,
    onRequestBatteryExemption: () -> Unit,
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
    val clipboard = LocalClipboardManager.current
    var discordDraft by remember(state.discordConfig) { mutableStateOf(state.discordConfig) }
    var discordFeedback by remember { mutableStateOf<Pair<Boolean, String>?>(null) }
    var importText by remember { mutableStateOf("") }
    var migrationFeedback by remember { mutableStateOf<String?>(null) }

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .background(ObsidianColors.Background),
        contentPadding = PaddingValues(14.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            SettingsCard(title = "Arrière-plan & Batterie") {
                SettingSwitchRow(
                    title = "Service persistant en arrière-plan",
                    subtitle = "Garde le pilote actif même quand l'écran est verrouillé.",
                    checked = state.prefs.backgroundServiceEnabled,
                    onCheckedChange = { v -> onUpdatePrefs { it.copy(backgroundServiceEnabled = v) } }
                )
                SettingSwitchRow(
                    title = "Mode Éco batterie (recommandé)",
                    subtitle = "Espace les cycles (120s+) et coupe les mini-jeux en veille.",
                    checked = state.prefs.batteryEcoMode,
                    onCheckedChange = { v -> onUpdatePrefs { it.copy(batteryEcoMode = v) } }
                )
                SettingSwitchRow(
                    title = "Court maintien processeur par cycle",
                    subtitle = "Court WakeLock pendant la requête (inactif en mode Éco).",
                    checked = state.prefs.keepWakeLock,
                    onCheckedChange = { v -> onUpdatePrefs { it.copy(keepWakeLock = v) } }
                )
                SettingSwitchRow(
                    title = "Notifications locales drops rares",
                    subtitle = "Alerte Android directe uniquement pour les Mythiques et Légendaires (désactivable ici).",
                    checked = state.prefs.localDropAlerts,
                    onCheckedChange = { v -> onUpdatePrefs { it.copy(localDropAlerts = v) } }
                )
                SettingSwitchRow(
                    title = "Notifications de ventes & achats",
                    subtitle = "Alerte à chaque vente, achat auto ou échange (désactivé par défaut pour éviter le spam).",
                    checked = state.prefs.localMarketAlerts,
                    onCheckedChange = { v -> onUpdatePrefs { it.copy(localMarketAlerts = v) } }
                )

                val optOk = state.ignoringBatteryOptimizations
                OutlinedButton(
                    onClick = onRequestBatteryExemption,
                    border = BorderStroke(1.dp, if (optOk) ObsidianColors.Emerald else ObsidianColors.Warning),
                    shape = RoundedCornerShape(9.dp),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text(
                        text = if (optOk) "Optimisation batterie : Désactivée (optimal)" else "Autoriser le fonctionnement sans restriction batterie",
                        color = if (optOk) ObsidianColors.Emerald else ObsidianColors.Warning,
                        fontSize = 12.sp,
                        fontWeight = FontWeight.SemiBold
                    )
                }
            }
        }

        item {
            SettingsCard(title = "Partage Discord #drop") {
                SettingSwitchRow(
                    title = "Activer les annonces Discord",
                    subtitle = "Envoie automatiquement vos drops rares configurés.",
                    checked = discordDraft.enabled,
                    onCheckedChange = { v -> discordDraft = discordDraft.copy(enabled = v) }
                )

                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    FilterChip(
                        selected = discordDraft.mode == "webhook",
                        onClick = { discordDraft = discordDraft.copy(mode = "webhook") },
                        label = { Text("Webhook perso", fontSize = 12.sp) },
                        colors = FilterChipDefaults.filterChipColors(
                            selectedContainerColor = ObsidianColors.VermilionSoft,
                            selectedLabelColor = ObsidianColors.TextPrimary
                        )
                    )
                    FilterChip(
                        selected = discordDraft.mode == "relay",
                        onClick = { discordDraft = discordDraft.copy(mode = "relay") },
                        label = { Text("Relais #drop", fontSize = 12.sp) },
                        colors = FilterChipDefaults.filterChipColors(
                            selectedContainerColor = ObsidianColors.VermilionSoft,
                            selectedLabelColor = ObsidianColors.TextPrimary
                        )
                    )
                }

                ObsidianTextField(
                    value = if (discordDraft.mode == "relay") discordDraft.relayUrl else discordDraft.webhookUrl,
                    onValueChange = { txt ->
                        discordDraft = if (discordDraft.mode == "relay") discordDraft.copy(relayUrl = txt)
                        else discordDraft.copy(webhookUrl = txt)
                    },
                    label = if (discordDraft.mode == "relay") "URL du relais communautaire" else "URL du Webhook Discord"
                )

                if (discordDraft.mode == "relay") {
                    ObsidianTextField(
                        value = discordDraft.relayMemberKey,
                        onValueChange = { discordDraft = discordDraft.copy(relayMemberKey = it) },
                        label = "Clé membre du relais (optionnelle)"
                    )
                }

                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    listOf("M" to "Mythique", "L" to "Légend.", "E" to "Épique", "R" to "Rare").forEach { (code, lbl) ->
                        val active = discordDraft.rarities.contains(code)
                        FilterChip(
                            selected = active,
                            onClick = {
                                val next = if (active) discordDraft.rarities - code else discordDraft.rarities + code
                                discordDraft = discordDraft.copy(rarities = next)
                            },
                            label = { Text(lbl, fontSize = 11.sp) },
                            colors = FilterChipDefaults.filterChipColors(
                                selectedContainerColor = ObsidianColors.VermilionSoft,
                                selectedLabelColor = ObsidianColors.TextPrimary
                            )
                        )
                    }
                }

                ObsidianTextField(
                    value = discordDraft.displayName,
                    onValueChange = { discordDraft = discordDraft.copy(displayName = it) },
                    label = "Pseudo affiché (optionnel)"
                )

                SettingSwitchRow(
                    title = "Uniquement les nouvelles cartes",
                    subtitle = "Ignore les doublons déjà possédés.",
                    checked = discordDraft.onlyNewCards,
                    onCheckedChange = { discordDraft = discordDraft.copy(onlyNewCards = it) }
                )

                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                    Button(
                        onClick = {
                            onSaveDiscord(discordDraft)
                            discordFeedback = Pair(true, "Configuration Discord enregistrée.")
                        },
                        colors = ButtonDefaults.buttonColors(containerColor = ObsidianColors.Vermilion),
                        shape = RoundedCornerShape(9.dp),
                        modifier = Modifier.weight(1f)
                    ) {
                        Text("Enregistrer", fontWeight = FontWeight.SemiBold, fontSize = 13.sp)
                    }
                    OutlinedButton(
                        onClick = {
                            onTestDiscord(discordDraft) { ok, msg -> discordFeedback = Pair(ok, msg) }
                        },
                        border = BorderStroke(1.dp, ObsidianColors.BorderStrong),
                        shape = RoundedCornerShape(9.dp),
                        modifier = Modifier.weight(1f)
                    ) {
                        Text("Tester Discord", color = ObsidianColors.TextPrimary, fontSize = 13.sp)
                    }
                }

                discordFeedback?.let { (ok, msg) ->
                    Text(
                        text = msg,
                        color = if (ok) ObsidianColors.Emerald else ObsidianColors.Mythic,
                        fontSize = 12.sp
                    )
                }
            }
        }

        item {
            SettingsCard(title = "Transfert PC ↔ Mobile (QR & JSON)") {
                Text(
                    text = "Scanne le QR code affiché dans Kyara Desktop (Préférences → Transfert vers Mobile) pour récupérer tous tes comptes, réglages, favoris, envies et Discord.",
                    color = ObsidianColors.TextSecondary,
                    fontSize = 12.sp
                )
                Button(
                    onClick = onScanTransferQr,
                    colors = ButtonDefaults.buttonColors(containerColor = ObsidianColors.Vermilion),
                    shape = RoundedCornerShape(9.dp),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text("Scanner un QR code (depuis PC)", fontSize = 13.5.sp, fontWeight = FontWeight.SemiBold)
                }
                ObsidianTextField(
                    value = importText,
                    onValueChange = { importText = it },
                    label = "Ou colle un code KM-SYNC1 / JSON",
                    singleLine = false
                )
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                    Button(
                        onClick = {
                            val trimmed = importText.trim()
                            if (trimmed.startsWith(MobileTransferCodec.PREFIX)) {
                                val res = onImportTransferCode(trimmed)
                                migrationFeedback = when {
                                    res.needsMoreChunks -> "QR ${res.chunkIndex}/${res.chunkTotal} enregistré."
                                    res.ok -> {
                                        importText = ""
                                        "Transfert réussi : ${res.accountsImported} compte(s), ${res.pinnedCount} favoris, ${res.wishlistCount} envies."
                                    }
                                    else -> res.error ?: "Import impossible."
                                }
                            } else {
                                val res = onImportJson(importText)
                                migrationFeedback = if (res.ok) {
                                    importText = ""
                                    "Import réussi (${res.pinnedCount} épinglées, ${res.wishlistCount} envies)."
                                } else {
                                    res.error ?: "Import impossible."
                                }
                            }
                        },
                        colors = ButtonDefaults.buttonColors(containerColor = ObsidianColors.Vermilion),
                        shape = RoundedCornerShape(9.dp),
                        modifier = Modifier.weight(1f)
                    ) {
                        Text("Importer", fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                    }
                    OutlinedButton(
                        onClick = {
                            val json = onExportJson()
                            clipboard.setText(AnnotatedString(json))
                            migrationFeedback = "Configuration copiée dans le presse-papier."
                        },
                        border = BorderStroke(1.dp, ObsidianColors.BorderStrong),
                        shape = RoundedCornerShape(9.dp),
                        modifier = Modifier.weight(1f)
                    ) {
                        Text("Exporter", color = ObsidianColors.TextPrimary, fontSize = 13.sp)
                    }
                }
                migrationFeedback?.let {
                    Text(it, color = ObsidianColors.TextSecondary, fontSize = 12.sp)
                }
            }
        }

        item {
            SettingsCard(title = "Application & Mises à jour") {
                Text(
                    text = "Kyara Manager Mobile v${BuildConfig.VERSION_NAME}",
                    color = ObsidianColors.TextPrimary,
                    fontWeight = FontWeight.SemiBold,
                    fontSize = 13.5.sp
                )
                val upd = state.updateInfo
                val progress = state.downloadProgress
                if (upd?.hasUpdate == true) {
                    Text(
                        text = "Mise à jour disponible : v${upd.latestVersion}",
                        color = ObsidianColors.Gold,
                        fontSize = 12.5.sp,
                        fontWeight = FontWeight.SemiBold
                    )
                    if (progress != null) {
                        LinearProgressIndicator(
                            progress = { (progress / 100f).coerceIn(0f, 1f) },
                            color = ObsidianColors.Vermilion,
                            trackColor = ObsidianColors.SurfaceElevated,
                            modifier = Modifier.fillMaxWidth()
                        )
                        Text(
                            text = "Téléchargement de l'APK : $progress %",
                            color = ObsidianColors.TextSecondary,
                            fontSize = 12.sp
                        )
                    } else {
                        Button(
                            onClick = onInstallUpdate,
                            colors = ButtonDefaults.buttonColors(containerColor = ObsidianColors.Vermilion),
                            shape = RoundedCornerShape(9.dp),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Text("Télécharger & Installer v${upd.latestVersion}", fontWeight = FontWeight.SemiBold)
                        }
                        OutlinedButton(
                            onClick = { onOpenUrl(upd.downloadUrl ?: UpdateChecker.RELEASES_PAGE_URL) },
                            border = BorderStroke(1.dp, ObsidianColors.BorderStrong),
                            shape = RoundedCornerShape(9.dp),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Text("Ouvrir la page GitHub Release", color = ObsidianColors.TextSecondary, fontSize = 12.sp)
                        }
                    }
                } else {
                    OutlinedButton(
                        onClick = onCheckUpdates,
                        border = BorderStroke(1.dp, ObsidianColors.BorderStrong),
                        shape = RoundedCornerShape(9.dp),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Text("Vérifier les mises à jour", color = ObsidianColors.TextPrimary)
                    }
                }
            }
        }
    }
}

@Composable
private fun SettingsCard(title: String, content: @Composable () -> Unit) {
    Surface(
        color = ObsidianColors.Surface,
        border = BorderStroke(1.dp, ObsidianColors.Border),
        shape = RoundedCornerShape(14.dp),
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Text(title, color = ObsidianColors.TextPrimary, fontSize = 15.sp, fontWeight = FontWeight.Bold)
            content()
        }
    }
}

@Composable
private fun SettingSwitchRow(
    title: String,
    subtitle: String,
    checked: Boolean,
    onCheckedChange: (Boolean) -> Unit
) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        Column(modifier = Modifier.weight(1f)) {
            Text(title, color = ObsidianColors.TextPrimary, fontSize = 13.sp, fontWeight = FontWeight.Medium)
            Text(subtitle, color = ObsidianColors.TextMuted, fontSize = 11.5.sp, lineHeight = 15.sp)
        }
        Switch(
            checked = checked,
            onCheckedChange = onCheckedChange,
            colors = SwitchDefaults.colors(
                checkedThumbColor = ObsidianColors.TextPrimary,
                checkedTrackColor = ObsidianColors.Vermilion,
                uncheckedThumbColor = ObsidianColors.TextMuted,
                uncheckedTrackColor = ObsidianColors.SurfaceElevated
            )
        )
    }
}

@Composable
private fun ObsidianTextField(
    value: String,
    onValueChange: (String) -> Unit,
    label: String,
    singleLine: Boolean = true
) {
    OutlinedTextField(
        value = value,
        onValueChange = onValueChange,
        label = { Text(label, fontSize = 12.sp) },
        singleLine = singleLine,
        maxLines = if (singleLine) 1 else 4,
        colors = OutlinedTextFieldDefaults.colors(
            focusedBorderColor = ObsidianColors.Vermilion,
            unfocusedBorderColor = ObsidianColors.Border,
            focusedTextColor = ObsidianColors.TextPrimary,
            unfocusedTextColor = ObsidianColors.TextPrimary,
            focusedLabelColor = ObsidianColors.Vermilion,
            unfocusedLabelColor = ObsidianColors.TextMuted
        ),
        modifier = Modifier.fillMaxWidth()
    )
}
