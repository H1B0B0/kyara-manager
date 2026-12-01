package com.kyaramanager.mobile.ui.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.BatteryAlert
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.kyaramanager.mobile.ui.theme.ObsidianColors

@Composable
fun MultiAccountWarningDialog(
    defaultAccountName: String,
    multiProfileSupported: Boolean,
    onDismiss: () -> Unit,
    onConfirm: (String) -> Unit
) {
    var name by remember { mutableStateOf(defaultAccountName) }

    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = ObsidianColors.Surface,
        shape = RoundedCornerShape(14.dp),
        titleContentColor = ObsidianColors.TextPrimary,
        textContentColor = ObsidianColors.TextSecondary,
        title = {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Icon(
                    imageVector = Icons.Rounded.BatteryAlert,
                    contentDescription = null,
                    tint = ObsidianColors.Warning,
                    modifier = Modifier.size(22.dp)
                )
                Text(
                    text = "Activer le multicompte",
                    fontSize = 17.sp,
                    fontWeight = FontWeight.Bold,
                    color = ObsidianColors.TextPrimary
                )
            }
        },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Surface(
                    color = ObsidianColors.WarningSoft,
                    border = BorderStroke(1.dp, ObsidianColors.Warning.copy(alpha = 0.45f)),
                    shape = RoundedCornerShape(10.dp),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text(
                            text = "Pour le multicompte, ça risque de consommer plus de batterie.",
                            color = ObsidianColors.TextPrimary,
                            fontSize = 13.5.sp,
                            fontWeight = FontWeight.SemiBold
                        )
                        Text(
                            text = "Chaque compte supplémentaire maintient sa propre session Kyara active en arrière-plan. Avec 1 seul compte, la consommation reste minimale.",
                            color = ObsidianColors.TextSecondary,
                            fontSize = 12.sp,
                            lineHeight = 17.sp
                        )
                    }
                }

                if (!multiProfileSupported) {
                    Surface(
                        color = ObsidianColors.Mythic.copy(alpha = 0.14f),
                        border = BorderStroke(1.dp, ObsidianColors.Mythic.copy(alpha = 0.4f)),
                        shape = RoundedCornerShape(10.dp),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Text(
                            text = "Votre version d'Android System WebView ne prend pas encore en charge l'isolation multi-profils. Mettez à jour « Android System WebView » sur le Play Store pour séparer totalement les cookies de plusieurs comptes.",
                            color = ObsidianColors.TextPrimary,
                            fontSize = 12.sp,
                            lineHeight = 17.sp,
                            modifier = Modifier.padding(12.dp)
                        )
                    }
                }

                OutlinedTextField(
                    value = name,
                    onValueChange = { name = it },
                    label = { Text("Nom du compte") },
                    singleLine = true,
                    colors = OutlinedTextFieldDefaults.colors(
                        focusedBorderColor = ObsidianColors.Vermilion,
                        unfocusedBorderColor = ObsidianColors.Border,
                        focusedTextColor = ObsidianColors.TextPrimary,
                        unfocusedTextColor = ObsidianColors.TextPrimary,
                        focusedLabelColor = ObsidianColors.Vermilion,
                        unfocusedLabelColor = ObsidianColors.TextMuted
                    ),
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(ObsidianColors.Background, RoundedCornerShape(8.dp))
                )
            }
        },
        confirmButton = {
            Button(
                onClick = { onConfirm(name.trim().ifBlank { defaultAccountName }) },
                enabled = multiProfileSupported,
                colors = ButtonDefaults.buttonColors(
                    containerColor = ObsidianColors.Vermilion,
                    contentColor = ObsidianColors.TextPrimary,
                    disabledContainerColor = ObsidianColors.SurfacePressed,
                    disabledContentColor = ObsidianColors.TextMuted
                ),
                shape = RoundedCornerShape(9.dp)
            ) {
                Text("Créer ce compte", fontWeight = FontWeight.SemiBold)
            }
        },
        dismissButton = {
            OutlinedButton(
                onClick = onDismiss,
                border = BorderStroke(1.dp, ObsidianColors.Border),
                shape = RoundedCornerShape(9.dp)
            ) {
                Text("Annuler", color = ObsidianColors.TextSecondary)
            }
        }
    )
}
