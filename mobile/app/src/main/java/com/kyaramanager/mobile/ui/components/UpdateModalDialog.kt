package com.kyaramanager.mobile.ui.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.RocketLaunch
import androidx.compose.material.icons.rounded.SystemUpdate
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.kyaramanager.mobile.R
import com.kyaramanager.mobile.core.UpdateInfo
import com.kyaramanager.mobile.ui.theme.ObsidianColors

@Composable
fun UpdateModalDialog(
    info: UpdateInfo,
    downloadProgress: Int?,
    errorMessage: String? = null,
    onInstallClick: () -> Unit,
    onCancelDownload: () -> Unit = {},
    onDismiss: () -> Unit
) {
    val cs = MaterialTheme.colorScheme
    val sizeText = info.apkSizeBytes?.let { bytes ->
        stringResource(R.string.shell_update_size, bytes / (1024f * 1024f))
    }.orEmpty()
    val notes = if (info.releaseNotes.isEmpty()) {
        listOf(
            stringResource(R.string.shell_update_stability),
            stringResource(R.string.shell_update_changes)
        )
    } else {
        info.releaseNotes
    }

    Dialog(
        onDismissRequest = { if (downloadProgress == null) onDismiss() },
        properties = DialogProperties(usePlatformDefaultWidth = false)
    ) {
        LiquidGlassSurface(
            shape = RoundedCornerShape(28.dp),
            tintAlpha = 0.90f,
            borderAccent = cs.primary,
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 20.dp)
        ) {
            Column(
                modifier = Modifier.padding(22.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(14.dp)
            ) {
                Box(
                    modifier = Modifier
                        .size(56.dp)
                        .clip(CircleShape)
                        .background(
                            Brush.linearGradient(
                                listOf(cs.primary, cs.tertiary)
                            )
                        ),
                    contentAlignment = Alignment.Center
                ) {
                    Icon(
                        imageVector = Icons.Rounded.RocketLaunch,
                        contentDescription = null,
                        tint = cs.onPrimary,
                        modifier = Modifier.size(28.dp)
                    )
                }

                Column(
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Text(
                        text = stringResource(R.string.shell_update_available, info.latestVersion),
                        color = cs.onSurface,
                        fontSize = 18.sp,
                        fontWeight = FontWeight.Bold
                    )
                    Surface(
                        color = cs.surfaceContainerHighest.copy(alpha = 0.75f),
                        border = BorderStroke(1.dp, cs.outlineVariant.copy(alpha = 0.6f)),
                        shape = RoundedCornerShape(999.dp)
                    ) {
                        Text(
                            text = stringResource(R.string.shell_update_versions, info.currentVersion, info.latestVersion, sizeText),
                            color = cs.onSurfaceVariant,
                            fontSize = 11.5.sp,
                            fontFamily = FontFamily.Monospace,
                            modifier = Modifier.padding(horizontal = 12.dp, vertical = 4.dp)
                        )
                    }
                }

                Surface(
                    color = cs.surfaceContainerHigh.copy(alpha = 0.72f),
                    border = BorderStroke(1.dp, cs.outlineVariant.copy(alpha = 0.55f)),
                    shape = RoundedCornerShape(18.dp),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(
                        modifier = Modifier.padding(14.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Text(
                            text = stringResource(R.string.shell_update_whats_new),
                            color = cs.primary,
                            fontSize = 12.sp,
                            fontWeight = FontWeight.SemiBold
                        )
                        notes.forEach { bullet ->
                            Row(
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                                verticalAlignment = Alignment.Top
                            ) {
                                Box(
                                    modifier = Modifier
                                        .padding(top = 6.dp)
                                        .size(5.dp)
                                        .clip(CircleShape)
                                        .background(cs.secondary)
                                )
                                Text(
                                    text = bullet,
                                    color = cs.onSurface,
                                    fontSize = 12.5.sp,
                                    lineHeight = 17.sp
                                )
                            }
                        }
                    }
                }

                if (!errorMessage.isNullOrBlank()) {
                    Surface(
                        color = cs.errorContainer.copy(alpha = 0.8f),
                        shape = RoundedCornerShape(14.dp),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Text(
                            text = errorMessage,
                            color = cs.onErrorContainer,
                            fontSize = 12.sp,
                            lineHeight = 16.sp,
                            modifier = Modifier.padding(horizontal = 12.dp, vertical = 9.dp)
                        )
                    }
                }

                if (downloadProgress != null) {
                    Column(
                        modifier = Modifier.fillMaxWidth(),
                        verticalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Text(stringResource(R.string.shell_update_downloading), color = cs.onSurfaceVariant, fontSize = 12.sp)
                            Text(
                                text = stringResource(R.string.shell_update_percent, downloadProgress),
                                color = cs.primary,
                                fontSize = 12.sp,
                                fontWeight = FontWeight.Bold,
                                fontFamily = FontFamily.Monospace
                            )
                        }
                        ExpressiveWavyProgressIndicator(
                            progress = (downloadProgress / 100f).coerceIn(0f, 1f),
                            color = cs.primary,
                            trackColor = cs.outlineVariant.copy(alpha = 0.35f),
                            animateWave = true,
                            modifier = Modifier.fillMaxWidth()
                        )
                        TextButton(
                            onClick = onCancelDownload,
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Text(stringResource(R.string.shell_update_cancel), color = cs.onSurfaceVariant, fontSize = 13.sp)
                        }
                    }
                } else {
                    Column(
                        modifier = Modifier.fillMaxWidth(),
                        verticalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        ExpressiveButton(
                            onClick = onInstallClick,
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(46.dp)
                        ) {
                            Icon(Icons.Rounded.SystemUpdate, contentDescription = null, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.width(8.dp))
                            Text(stringResource(R.string.shell_update_install), fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
                        }
                        TextButton(
                            onClick = onDismiss,
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Text(stringResource(R.string.shell_update_later), color = cs.onSurfaceVariant, fontSize = 13.sp)
                        }
                    }
                }
            }
        }
    }
}
