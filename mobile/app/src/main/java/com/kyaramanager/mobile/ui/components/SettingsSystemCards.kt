package com.kyaramanager.mobile.ui.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ElevatedCard
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.kyaramanager.mobile.BuildConfig
import com.kyaramanager.mobile.MobileUiState
import com.kyaramanager.mobile.R
import com.kyaramanager.mobile.core.ExtensionMigrationResult
import com.kyaramanager.mobile.core.MobileTransferCodec
import com.kyaramanager.mobile.core.MobileTransferImportResult
import com.kyaramanager.mobile.core.MobileUpdateCoordinator
import com.kyaramanager.mobile.core.UpdateChecker
import com.kyaramanager.mobile.ui.theme.semanticGold

@Composable
fun SettingsSectionCard(title: String, content: @Composable () -> Unit) {
    val cs = MaterialTheme.colorScheme
    ElevatedCard(
        colors = CardDefaults.elevatedCardColors(containerColor = cs.surfaceContainer),
        shape = MaterialTheme.shapes.large,
        elevation = CardDefaults.elevatedCardElevation(defaultElevation = 1.dp),
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Text(title, color = cs.onSurface, fontSize = 15.5.sp, fontWeight = FontWeight.Bold)
            content()
        }
    }
}

@Composable
fun TransferAndBackupCard(
    onScanTransferQr: () -> Unit,
    onImportTransferCode: (String) -> MobileTransferImportResult,
    onImportJson: (String) -> ExtensionMigrationResult,
    onExportJson: () -> String
) {
    val cs = MaterialTheme.colorScheme
    val clipboard = LocalClipboardManager.current
    val context = LocalContext.current
    var importText by remember { mutableStateOf("") }
    var migrationFeedback by remember { mutableStateOf<String?>(null) }

    SettingsSectionCard(title = stringResource(R.string.shell_transfer_title)) {
        Text(
            text = stringResource(R.string.shell_transfer_details),
            color = cs.onSurfaceVariant,
            fontSize = 12.sp
        )
        ExpressiveButton(
            onClick = onScanTransferQr,
            modifier = Modifier.fillMaxWidth()
        ) {
            Text(stringResource(R.string.shell_transfer_scan), fontSize = 13.5.sp, fontWeight = FontWeight.SemiBold)
        }
        OutlinedTextField(
            value = importText,
            onValueChange = { importText = it },
            label = { Text(stringResource(R.string.shell_transfer_paste), fontSize = 12.sp) },
            singleLine = false,
            maxLines = 4,
            modifier = Modifier.fillMaxWidth()
        )
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
            ExpressiveButton(
                onClick = {
                    val trimmed = importText.trim()
                    if (trimmed.startsWith(MobileTransferCodec.PREFIX)) {
                        val res = onImportTransferCode(trimmed)
                        migrationFeedback = when {
                            res.needsMoreChunks -> context.getString(R.string.shell_transfer_chunk, res.chunkIndex, res.chunkTotal)
                            res.ok -> {
                                importText = ""
                                context.getString(R.string.shell_transfer_success, res.accountsImported, res.pinnedCount, res.wishlistCount)
                            }
                            else -> res.error ?: context.getString(R.string.shell_transfer_import_failed)
                        }
                    } else {
                        val res = onImportJson(importText)
                        migrationFeedback = if (res.ok) {
                            importText = ""
                            context.getString(R.string.shell_transfer_import_success, res.pinnedCount, res.wishlistCount)
                        } else {
                            res.error ?: context.getString(R.string.shell_transfer_import_failed)
                        }
                    }
                },
                modifier = Modifier.weight(1f)
            ) {
                Text(stringResource(R.string.shell_transfer_import), fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
            }
            OutlinedButton(
                onClick = {
                    val json = onExportJson()
                    clipboard.setText(AnnotatedString(json))
                    migrationFeedback = context.getString(R.string.shell_transfer_copied)
                },
                border = BorderStroke(1.dp, cs.outline),
                shape = MaterialTheme.shapes.small,
                modifier = Modifier.weight(1f)
            ) {
                Text(stringResource(R.string.shell_transfer_export), color = cs.onSurface, fontSize = 13.sp)
            }
        }
        migrationFeedback?.let {
            Text(it, color = cs.onSurfaceVariant, fontSize = 12.sp)
        }
    }
}

@Composable
fun AppUpdatesCard(
    state: MobileUiState,
    onCheckUpdates: () -> Unit,
    onInstallUpdate: () -> Unit,
    onOpenUrl: (String) -> Unit
) {
    val cs = MaterialTheme.colorScheme
    val context = LocalContext.current
    val selfUpdateAllowed = MobileUpdateCoordinator.isSelfUpdateAllowed(context)
    SettingsSectionCard(title = stringResource(R.string.shell_updates)) {
        Text(
            text = stringResource(R.string.shell_app_version, BuildConfig.VERSION_NAME),
            color = cs.onSurface,
            fontWeight = FontWeight.SemiBold,
            fontSize = 13.5.sp
        )
        if (!selfUpdateAllowed) {
            Text(
                text = stringResource(R.string.shell_update_play_managed),
                color = cs.onSurfaceVariant,
                fontSize = 12.sp
            )
            return@SettingsSectionCard
        }
        val upd = state.updateInfo
        val progress = state.downloadProgress
        if (upd?.hasUpdate == true) {
            Text(
                text = stringResource(R.string.shell_update_available, upd.latestVersion),
                color = semanticGold(),
                fontSize = 12.5.sp,
                fontWeight = FontWeight.SemiBold
            )
            if (progress != null) {
                ExpressiveWavyProgressIndicator(
                    progress = (progress / 100f).coerceIn(0f, 1f),
                    color = cs.primary,
                    trackColor = cs.outlineVariant.copy(alpha = 0.35f),
                    animateWave = true,
                    modifier = Modifier.fillMaxWidth()
                )
                Text(
                    text = stringResource(R.string.shell_update_download_progress, progress),
                    color = cs.onSurfaceVariant,
                    fontSize = 12.sp
                )
            } else {
                ExpressiveButton(
                    onClick = onInstallUpdate,
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text(stringResource(R.string.shell_update_install_version, upd.latestVersion), fontWeight = FontWeight.SemiBold)
                }
                OutlinedButton(
                    onClick = { onOpenUrl(upd.downloadUrl ?: UpdateChecker.RELEASES_PAGE_URL) },
                    border = BorderStroke(1.dp, cs.outline),
                    shape = MaterialTheme.shapes.small,
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text(stringResource(R.string.shell_update_open_release), color = cs.onSurfaceVariant, fontSize = 12.sp)
                }
            }
        } else {
            OutlinedButton(
                onClick = onCheckUpdates,
                border = BorderStroke(1.dp, cs.outline),
                shape = MaterialTheme.shapes.small,
                modifier = Modifier.fillMaxWidth()
            ) {
                Text(stringResource(R.string.shell_update_check), color = cs.onSurface)
            }
        }
    }
}
