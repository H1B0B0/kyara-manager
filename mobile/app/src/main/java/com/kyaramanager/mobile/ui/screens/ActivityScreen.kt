package com.kyaramanager.mobile.ui.screens

import com.kyaramanager.mobile.R
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.SizeTransform
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideOutHorizontally
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.itemsIndexed
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ElevatedCard
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import com.kyaramanager.mobile.MobileUiState
import com.kyaramanager.mobile.core.JournalEntry
import com.kyaramanager.mobile.core.MobileAutoTradeConfig
import com.kyaramanager.mobile.core.PullEntry
import com.kyaramanager.mobile.ui.components.ExpressiveMorphingSegmentedRow
import com.kyaramanager.mobile.ui.components.FloatingCardPreviewOverlay
import com.kyaramanager.mobile.ui.components.KyaraFullBleedCard
import com.kyaramanager.mobile.ui.theme.ObsidianColors
import com.kyaramanager.mobile.ui.theme.rarityAccentColor
import java.text.DateFormat
import java.util.Date
import java.util.Locale

@Composable
fun ActivityScreen(
    state: MobileUiState,
    onSelectSection: (Int) -> Unit,
    onUpdateAutoTradeConfig: ((MobileAutoTradeConfig) -> MobileAutoTradeConfig) -> Unit,
    onRunAutoTrades: () -> Unit
) {
    val cs = MaterialTheme.colorScheme
    val haptics = LocalHapticFeedback.current
    val sectionIndex = state.activitySection.coerceIn(0, 2) // 0 = Trophées, 1 = Échanges, 2 = Journal
    var rarityFilter by remember { mutableStateOf("ALL") }
    var journalFilter by remember { mutableStateOf("ALL") }
    var journalAccountId by remember { mutableStateOf("ALL") }
    var previewIndex by remember { mutableStateOf<Int?>(null) }

    val filteredPulls = remember(state.pulls, rarityFilter) {
        if (rarityFilter == "ALL") state.pulls
        else state.pulls.filter { it.rarity.equals(rarityFilter, ignoreCase = true) }
    }

    val filteredJournal = remember(state.journal, journalFilter, journalAccountId) {
        state.journal.filter { entry ->
            val matchesAcc = journalAccountId == "ALL" || entry.accountId == journalAccountId
            val kindLow = entry.kind.lowercase(Locale.ROOT)
            val matchesCat = when (journalFilter) {
                "DROPS" -> kindLow in setOf("drop", "open", "booster", "advent") ||
                    matchesJournalKeywords(entry, "drop", "tirage", "pull", "tirada", "mythique", "mythic", "mítica", "légendaire", "legendary", "legendaria", "avent", "advent", "adviento", "noël", "cadeau")
                "MARKET" -> kindLow in setOf("sell", "sold", "buy", "recycle", "market", "trade") ||
                    matchesJournalKeywords(entry, "vente", "vendu", "sold", "sell", "venta", "listed", "achat", "bought", "purchas", "compr", "marché", "market", "mercado", "recycl", "recicl")
                "ALERTS" -> kindLow in setOf("error", "warn", "alert") ||
                    matchesJournalKeywords(entry, "erreur", "429", "bloqué", "block", "bloque", "choix", "error", "warn", "expir", "fallo", "échec", "failed")
                else -> true
            }
            matchesAcc && matchesCat
        }
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
    ) {
        Column(modifier = Modifier.fillMaxSize()) {
            // Open-canvas header directly over Aurora (no heavy opaque top banner!)
            val headerTitle = when (sectionIndex) {
                1 -> stringResource(R.string.screen_trades)
                0 -> stringResource(R.string.screen_trophies)
                else -> stringResource(R.string.screen_journal)
            }
            val headerBadge = when (sectionIndex) {
                1 -> stringResource(R.string.screen_activity_cards_transferred, state.autoTradeStatus.cardsTransferredTotal)
                0 -> pluralStringResource(R.plurals.screen_activity_rare_cards, state.pulls.size, state.pulls.size)
                else -> pluralStringResource(R.plurals.screen_activity_log_count, state.journal.size, state.journal.size)
            }
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(start = 16.dp, end = 16.dp, top = 12.dp, bottom = 6.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Text(
                        text = headerTitle,
                        color = cs.onBackground,
                        fontSize = 24.sp,
                        fontWeight = FontWeight.ExtraBold,
                        letterSpacing = (-0.5).sp
                    )
                    Surface(
                        color = cs.tertiaryContainer.copy(alpha = 0.72f),
                        shape = RoundedCornerShape(999.dp)
                    ) {
                        Text(
                            text = headerBadge,
                            color = cs.tertiary,
                            fontSize = 12.sp,
                            fontWeight = FontWeight.SemiBold,
                            modifier = Modifier.padding(horizontal = 11.dp, vertical = 5.dp)
                        )
                    }
                }

                ExpressiveMorphingSegmentedRow(
                    items = listOf(
                        1 to stringResource(R.string.screen_trades),
                        0 to stringResource(R.string.screen_trophies),
                        2 to stringResource(R.string.screen_journal)
                    ),
                    selected = sectionIndex,
                    onSelect = { idx ->
                        onSelectSection(idx)
                    }
                )
            }

            AnimatedContent(
                targetState = sectionIndex,
                modifier = Modifier
                    .weight(1f)
                    .fillMaxWidth(),
                transitionSpec = {
                    val order: (Int) -> Int = { s ->
                        when (s) {
                            1 -> 0
                            0 -> 1
                            else -> 2
                        }
                    }
                    val forward = order(targetState) >= order(initialState)
                    (slideInHorizontally(animationSpec = tween(260)) { w -> if (forward) w / 10 else -w / 10 } +
                        fadeIn(tween(190)))
                        .togetherWith(
                            slideOutHorizontally(animationSpec = tween(180)) { w -> if (forward) -w / 14 else w / 14 } +
                                fadeOut(tween(120))
                        )
                        .using(SizeTransform(clip = false))
                },
                label = "activitySectionTransition"
            ) { activeSection ->
            if (activeSection == 0) {
                Column(modifier = Modifier.fillMaxSize()) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .horizontalScroll(rememberScrollState())
                        .padding(horizontal = 14.dp, vertical = 6.dp),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    listOf("ALL" to stringResource(R.string.screen_all_rarities), "M" to stringResource(R.string.screen_rarity_mythics), "L" to stringResource(R.string.screen_rarity_legendaries), "E" to stringResource(R.string.screen_rarity_epics)).forEach { (code, label) ->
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
                    EmptyActivityMessage(stringResource(R.string.screen_no_rare_drops_yet))
                } else {
                    LazyVerticalGrid(
                        columns = GridCells.Fixed(2),
                        contentPadding = PaddingValues(start = 14.dp, end = 14.dp, top = 8.dp, bottom = 124.dp),
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp),
                        modifier = Modifier.fillMaxSize()
                    ) {
                        itemsIndexed(filteredPulls, key = { idx, p -> "${idx}_${p.characterId}_${p.pulledAt}" }) { idx, pull ->
                            PullGridCard(pull = pull, onClick = { previewIndex = idx })
                        }
                    }
                }
                }
            } else if (activeSection == 1) {
                TradesPanelContent(
                    state = state,
                    onUpdateAutoTradeConfig = onUpdateAutoTradeConfig,
                    onRunAutoTrades = onRunAutoTrades
                )
            } else {
                Column(modifier = Modifier.fillMaxSize()) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .horizontalScroll(rememberScrollState())
                            .padding(horizontal = 14.dp, vertical = 6.dp),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        listOf(
                            "ALL" to stringResource(R.string.screen_all_activity),
                            "DROPS" to stringResource(R.string.screen_journal_drops_advent),
                            "MARKET" to stringResource(R.string.screen_market),
                            "ALERTS" to stringResource(R.string.screen_alerts)
                        ).forEach { (code, label) ->
                            FilterChip(
                                selected = journalFilter == code,
                                onClick = { journalFilter = code },
                                label = { Text(label, fontSize = 11.5.sp) },
                                colors = FilterChipDefaults.filterChipColors(
                                    selectedContainerColor = cs.secondaryContainer,
                                    selectedLabelColor = cs.onSecondaryContainer
                                )
                            )
                        }
                    }

                    if (state.snapshots.size > 1) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .horizontalScroll(rememberScrollState())
                                .padding(horizontal = 14.dp, vertical = 2.dp),
                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            FilterChip(
                                selected = journalAccountId == "ALL",
                                onClick = { journalAccountId = "ALL" },
                                label = { Text(stringResource(R.string.screen_all_accounts_short), fontSize = 11.sp) }
                            )
                            state.snapshots.forEach { snap ->
                                FilterChip(
                                    selected = journalAccountId == snap.account.id,
                                    onClick = { journalAccountId = snap.account.id },
                                    label = { Text(snap.account.name, fontSize = 11.sp) }
                                )
                            }
                        }
                    }

                    if (filteredJournal.isEmpty()) {
                        EmptyActivityMessage(
                            if (state.journal.isEmpty()) stringResource(R.string.screen_no_journal_events)
                            else stringResource(R.string.screen_no_journal_events_for_filter)
                        )
                    } else {
                        val locale = LocalConfiguration.current.locales[0]
                        val fmt = remember(locale) { DateFormat.getTimeInstance(DateFormat.SHORT, locale) }
                        LazyColumn(
                            contentPadding = PaddingValues(start = 14.dp, end = 14.dp, top = 14.dp, bottom = 124.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp),
                            modifier = Modifier.fillMaxSize()
                        ) {
                            items(filteredJournal, key = { it.id }) { entry ->
                                val (accentColor, badgeLabel) = classifyJournalVisual(entry)
                                Surface(
                                    color = cs.surfaceContainer,
                                    border = BorderStroke(1.dp, accentColor.copy(alpha = 0.28f)),
                                    shape = MaterialTheme.shapes.small,
                                    modifier = Modifier.fillMaxWidth()
                                ) {
                                    Row(
                                        modifier = Modifier.padding(11.dp),
                                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                                        verticalAlignment = Alignment.Top
                                    ) {
                                        Box(
                                            modifier = Modifier
                                                .padding(top = 4.dp)
                                                .size(7.dp)
                                                .clip(CircleShape)
                                                .background(accentColor)
                                        )
                                        Text(
                                            text = if (entry.at > 0) fmt.format(Date(entry.at)) else "--:--",
                                            color = cs.onSurfaceVariant,
                                            fontFamily = FontFamily.Monospace,
                                            fontSize = 11.sp
                                        )
                                        Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                                            Row(
                                                horizontalArrangement = Arrangement.spacedBy(6.dp),
                                                verticalAlignment = Alignment.CenterVertically
                                            ) {
                                                Surface(
                                                    color = accentColor.copy(alpha = 0.14f),
                                                    shape = RoundedCornerShape(6.dp)
                                                ) {
                                                    Text(
                                                        text = badgeLabel,
                                                        color = accentColor,
                                                        fontSize = 9.5.sp,
                                                        fontWeight = FontWeight.Bold,
                                                        modifier = Modifier.padding(horizontal = 6.dp, vertical = 1.dp)
                                                    )
                                                }
                                                Text(entry.accountName, color = cs.onSurfaceVariant, fontSize = 10.5.sp)
                                            }
                                            Text(entry.text, color = cs.onSurface, fontSize = 12.5.sp)
                                            if (entry.detail.isNotBlank()) {
                                                Text(entry.detail, color = cs.onSurfaceVariant, fontSize = 11.sp)
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
            }
        }

        val activeIdx = previewIndex
        if (activeIdx != null && activeIdx in filteredPulls.indices) {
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
    KyaraFullBleedCard(
        pull = pull,
        compact = true,
        modifier = Modifier.fillMaxWidth(),
        onClick = onClick
    )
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

private fun matchesJournalKeywords(entry: JournalEntry, vararg needles: String): Boolean {
    val hay = "${entry.kind} ${entry.text} ${entry.detail}".lowercase(Locale.ROOT)
    return needles.any { hay.contains(it) }
}

@Composable
private fun classifyJournalVisual(entry: JournalEntry): Pair<androidx.compose.ui.graphics.Color, String> {
    val kindLow = entry.kind.lowercase(Locale.ROOT)
    return when {
        kindLow in setOf("error", "warn", "alert") ||
            matchesJournalKeywords(entry, "erreur", "429", "bloqué", "block", "bloque", "choix", "error", "warn", "expir", "fallo", "échec", "failed") ->
            ObsidianColors.Warning to stringResource(R.string.screen_journal_badge_alert)
        kindLow == "advent" ||
            matchesJournalKeywords(entry, "avent", "advent", "adviento", "noël", "cadeau") ->
            ObsidianColors.Emerald to stringResource(R.string.screen_journal_badge_advent)
        kindLow in setOf("drop", "open", "booster") ||
            matchesJournalKeywords(entry, "drop", "tirage", "pull", "tirada", "mythique", "mythic", "mítica", "légendaire", "legendary", "legendaria") ->
            ObsidianColors.Gold to stringResource(R.string.screen_journal_badge_drop)
        kindLow in setOf("sell", "sold", "buy", "recycle", "market", "trade") ||
            matchesJournalKeywords(entry, "vente", "vendu", "sold", "sell", "venta", "listed", "achat", "bought", "purchas", "compr", "marché", "market", "mercado", "recycl", "recicl") ->
            ObsidianColors.Rare to stringResource(R.string.screen_market)
        else ->
            ObsidianColors.Vermilion to stringResource(R.string.screen_journal_badge_pilot)
    }
}
