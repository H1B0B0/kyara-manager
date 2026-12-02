package com.kyaramanager.mobile.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.itemsIndexed
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ElevatedCard
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import com.kyaramanager.mobile.MobileUiState
import com.kyaramanager.mobile.core.PullEntry
import com.kyaramanager.mobile.ui.components.FloatingCardPreviewOverlay
import com.kyaramanager.mobile.ui.theme.ObsidianColors
import com.kyaramanager.mobile.ui.theme.rarityAccentColor
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ActivityScreen(state: MobileUiState) {
    val cs = MaterialTheme.colorScheme
    var sectionIndex by remember { mutableIntStateOf(0) } // 0 = Trophées, 1 = Journal
    var rarityFilter by remember { mutableStateOf("ALL") }
    var previewIndex by remember { mutableStateOf<Int?>(null) }

    val filteredPulls = remember(state.pulls, rarityFilter) {
        if (rarityFilter == "ALL") state.pulls
        else state.pulls.filter { it.rarity.equals(rarityFilter, ignoreCase = true) }
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(cs.background)
    ) {
        Column(modifier = Modifier.fillMaxSize()) {
            Surface(color = cs.surfaceContainer, modifier = Modifier.fillMaxWidth()) {
                SingleChoiceSegmentedButtonRow(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 14.dp, vertical = 10.dp)
                ) {
                    listOf("Trophées (${state.pulls.size})", "Journal (${state.journal.size})").forEachIndexed { idx, title ->
                        SegmentedButton(
                            selected = sectionIndex == idx,
                            onClick = { sectionIndex = idx },
                            shape = SegmentedButtonDefaults.itemShape(index = idx, count = 2)
                        ) {
                            Text(title, fontSize = 12.5.sp, fontWeight = FontWeight.SemiBold)
                        }
                    }
                }
            }

            if (sectionIndex == 0) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .horizontalScroll(rememberScrollState())
                        .padding(horizontal = 14.dp, vertical = 6.dp),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    listOf("ALL" to "Toutes", "M" to "Mythiques", "L" to "Légendaires", "E" to "Épiques").forEach { (code, label) ->
                        FilterChip(
                            selected = rarityFilter == code,
                            onClick = { rarityFilter = code },
                            label = { Text(label, fontSize = 11.5.sp) },
                            colors = FilterChipDefaults.filterChipColors(
                                selectedContainerColor = cs.secondaryContainer,
                                selectedLabelColor = cs.onSecondaryContainer
                            )
                        )
                    }
                }

                if (filteredPulls.isEmpty()) {
                    EmptyActivityMessage("Aucun drop enregistré pour le moment. Les cartes Mythiques et Légendaires apparaîtront ici automatiquement.")
                } else {
                    LazyVerticalGrid(
                        columns = GridCells.Fixed(2),
                        contentPadding = PaddingValues(horizontal = 14.dp, vertical = 8.dp),
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp),
                        modifier = Modifier.fillMaxSize()
                    ) {
                        itemsIndexed(filteredPulls, key = { idx, p -> "${idx}_${p.characterId}_${p.pulledAt}" }) { idx, pull ->
                            PullGridCard(pull = pull, onClick = { previewIndex = idx })
                        }
                    }
                }
            } else {
                if (state.journal.isEmpty()) {
                    EmptyActivityMessage("Aucune action enregistrée dans le journal pour l'instant.")
                } else {
                    val fmt = remember { SimpleDateFormat("HH:mm", Locale.FRANCE) }
                    LazyColumn(
                        contentPadding = PaddingValues(14.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp),
                        modifier = Modifier.fillMaxSize()
                    ) {
                        items(state.journal, key = { it.id }) { entry ->
                            Surface(
                                color = cs.surfaceContainer,
                                border = BorderStroke(1.dp, cs.outlineVariant.copy(alpha = 0.6f)),
                                shape = MaterialTheme.shapes.small,
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Row(
                                    modifier = Modifier.padding(11.dp),
                                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                                    verticalAlignment = Alignment.Top
                                ) {
                                    Text(
                                        text = if (entry.at > 0) fmt.format(Date(entry.at)) else "--:--",
                                        color = cs.onSurfaceVariant,
                                        fontFamily = FontFamily.Monospace,
                                        fontSize = 11.sp
                                    )
                                    Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                        Text(entry.text, color = cs.onSurface, fontSize = 12.5.sp)
                                        Text(entry.accountName, color = cs.onSurfaceVariant, fontSize = 10.5.sp)
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }

        val activeIdx = previewIndex
        if (activeIdx != null && filteredPulls.isNotEmpty()) {
            FloatingCardPreviewOverlay(
                pulls = filteredPulls,
                initialIndex = activeIdx,
                onDismiss = { previewIndex = null }
            )
        }
    }
}

@Composable
private fun PullGridCard(pull: PullEntry, onClick: () -> Unit) {
    val cs = MaterialTheme.colorScheme
    val accent = rarityAccentColor(pull.rarity)
    ElevatedCard(
        colors = CardDefaults.elevatedCardColors(containerColor = cs.surfaceContainer),
        shape = MaterialTheme.shapes.medium,
        modifier = Modifier
            .fillMaxWidth()
            .clip(MaterialTheme.shapes.medium)
            .clickable(onClick = onClick)
    ) {
        Surface(
            color = androidx.compose.ui.graphics.Color.Transparent,
            border = BorderStroke(1.dp, accent.copy(alpha = 0.42f)),
            shape = MaterialTheme.shapes.medium,
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(modifier = Modifier.padding(8.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .aspectRatio(0.75f)
                        .clip(RoundedCornerShape(10.dp))
                        .background(cs.surfaceContainerHighest),
                    contentAlignment = Alignment.Center
                ) {
                    if (!pull.image.isNullOrBlank()) {
                        AsyncImage(
                            model = pull.image,
                            contentDescription = pull.name,
                            contentScale = ContentScale.Crop,
                            modifier = Modifier.fillMaxSize()
                        )
                    } else {
                        Text(pull.rarity, color = accent, fontWeight = FontWeight.Black, fontSize = 24.sp)
                    }

                    Surface(
                        color = ObsidianColors.Background.copy(alpha = 0.85f),
                        border = BorderStroke(1.dp, accent),
                        shape = RoundedCornerShape(7.dp),
                        modifier = Modifier
                            .align(Alignment.TopStart)
                            .padding(6.dp)
                    ) {
                        Text(
                            text = pull.rarity,
                            color = accent,
                            fontSize = 10.sp,
                            fontWeight = FontWeight.Bold,
                            modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp)
                        )
                    }
                }

                Text(
                    text = pull.name,
                    color = cs.onSurface,
                    fontSize = 12.5.sp,
                    fontWeight = FontWeight.SemiBold,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
                val sub = if (pull.medianPrice > 0) "${pull.medianPrice} ◆" else pull.packName
                Text(
                    text = sub,
                    color = cs.onSurfaceVariant,
                    fontSize = 11.sp,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }
        }
    }
}

@Composable
private fun EmptyActivityMessage(text: String) {
    val cs = MaterialTheme.colorScheme
    Box(
        modifier = Modifier
            .fillMaxSize()
            .padding(28.dp),
        contentAlignment = Alignment.Center
    ) {
        Text(text, color = cs.onSurfaceVariant, fontSize = 13.sp, lineHeight = 19.sp)
    }
}
