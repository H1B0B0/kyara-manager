package com.kyaramanager.mobile.ui.components

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.ArrowDropDown
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.kyaramanager.mobile.R
import com.kyaramanager.mobile.core.BoosterSelection
import com.kyaramanager.mobile.core.BoosterWait

@Composable
internal fun BoosterPicker(
    selection: BoosterSelection,
    onSelect: (String?) -> Unit,
    onSync: () -> Unit
) {
    val cs = MaterialTheme.colorScheme
    var choosing by remember { mutableStateOf(false) }
    val wait = selection.strictWait
    val choices = selection.packs.filter { it.id.isNotBlank() }.distinctBy { it.id }
    val target = selection.targetName
    ExpressiveMorphingSegmentedRow(
        items = listOf(
            false to stringResource(R.string.screen_mode_auto),
            true to stringResource(R.string.booster_specific)
        ),
        selected = selection.custom,
        onSelect = { custom ->
            onSelect(if (custom) "" else null)
            choosing = custom && choices.isNotEmpty()
        }
    )
    if (!selection.custom) {
        Text(
            text = if (target == null) stringResource(R.string.booster_auto_hint)
                else stringResource(R.string.booster_auto_recommendation, target),
            color = cs.onSurfaceVariant, fontSize = 12.sp, lineHeight = 16.sp
        )
        return
    }

    Surface(
        modifier = Modifier.fillMaxWidth(),
        onClick = { choosing = true },
        enabled = choices.isNotEmpty(),
        shape = MaterialTheme.shapes.medium,
        color = cs.surfaceContainerHigh
    ) {
        Row(
            modifier = Modifier.heightIn(min = 48.dp).padding(horizontal = 12.dp, vertical = 8.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                text = target ?: stringResource(R.string.booster_choose),
                color = cs.onSurface, fontSize = 13.sp, fontWeight = FontWeight.SemiBold,
                modifier = Modifier.weight(1f)
            )
            if (choices.isNotEmpty()) Icon(Icons.Rounded.ArrowDropDown, contentDescription = null)
        }
    }
    Text(
        text = stringResource(R.string.booster_strict_hint),
        color = cs.onSurfaceVariant, fontSize = 12.sp, lineHeight = 16.sp
    )
    if (wait != null) {
        Text(
            text = stringResource(wait.messageId),
            color = cs.primary, fontSize = 12.sp, lineHeight = 16.sp, fontWeight = FontWeight.Medium
        )
    }
    if (choices.isEmpty() || wait in listOf(BoosterWait.STALE, BoosterWait.MISSING, BoosterWait.UNKNOWN)) {
        TextButton(onClick = onSync) { Text(stringResource(R.string.screen_sync)) }
    }

    if (choosing && choices.isNotEmpty()) {
        AlertDialog(
            onDismissRequest = { choosing = false },
            containerColor = cs.surfaceContainerHigh,
            title = { Text(stringResource(R.string.booster_choose), fontSize = 17.sp, fontWeight = FontWeight.Bold) },
            text = {
                Column(
                    Modifier.fillMaxWidth().heightIn(max = 360.dp)
                        .verticalScroll(rememberScrollState()).selectableGroup()
                ) {
                    choices.forEach { pack ->
                        val selected = pack.id == selection.packId
                        Row(
                            modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp)
                                .selectable(selected, role = Role.RadioButton) {
                                    onSelect(pack.id)
                                    choosing = false
                                }
                                .padding(vertical = 8.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(12.dp)
                        ) {
                            RadioButton(selected = selected, onClick = null)
                            Column(Modifier.weight(1f)) {
                                Text(selection.displayName(pack), color = cs.onSurface, fontSize = 14.sp)
                                pack.waiting?.let {
                                    Text(stringResource(it.messageId), color = cs.onSurfaceVariant, fontSize = 12.sp, lineHeight = 16.sp)
                                }
                            }
                        }
                    }
                }
            },
            confirmButton = {
                TextButton(onClick = { choosing = false }) { Text(stringResource(R.string.screen_cancel)) }
            }
        )
    }
}
