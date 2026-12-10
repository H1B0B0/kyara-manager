package com.kyaramanager.mobile.ui.components

import android.os.Build
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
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
import androidx.compose.material.icons.rounded.AutoAwesome
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.Palette
import androidx.compose.material3.ColorScheme
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.dynamicDarkColorScheme
import androidx.compose.material3.dynamicLightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.kyaramanager.mobile.R
import com.kyaramanager.mobile.ui.theme.ObsidianColors

/**
 * First-launch Material 3 Expressive theme onboarding modal (Android 12+).
 * Material You is OFF by default so Kyara Expressive leads, while letting users opt into Material You cleanly.
 */
@Composable
fun ThemeOnboardingDialog(
    lightTheme: Boolean,
    onConfirm: (useDynamicColor: Boolean) -> Unit
) {
    val cs = MaterialTheme.colorScheme
    val context = LocalContext.current
    val haptics = LocalHapticFeedback.current
    var selectedDynamic by remember { mutableStateOf(false) }

    val dynamicPreviewScheme: ColorScheme? = remember(context, lightTheme) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            if (lightTheme) dynamicLightColorScheme(context) else dynamicDarkColorScheme(context)
        } else {
            null
        }
    }

    val kyaraSwatches = remember {
        listOf(
            ObsidianColors.Vermilion,
            ObsidianColors.Gold,
            ObsidianColors.Emerald,
            ObsidianColors.SurfaceElevated
        )
    }
    val materialYouSwatches = remember(dynamicPreviewScheme, cs) {
        val scheme = dynamicPreviewScheme ?: cs
        listOf(
            scheme.primary,
            scheme.secondary,
            scheme.tertiary,
            scheme.surfaceContainerHigh
        )
    }

    Dialog(
        onDismissRequest = { onConfirm(false) },
        properties = DialogProperties(usePlatformDefaultWidth = false)
    ) {
        Surface(
            color = cs.surfaceContainer,
            border = BorderStroke(1.dp, cs.outlineVariant),
            shape = RoundedCornerShape(30.dp),
            shadowElevation = 24.dp,
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 20.dp)
        ) {
            Column(
                modifier = Modifier.padding(22.dp),
                verticalArrangement = Arrangement.spacedBy(16.dp)
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(14.dp)
                ) {
                    ExpressiveMorphingIconBadge(
                        morphed = selectedDynamic,
                        from = ExpressivePolygon.Cookie8,
                        to = ExpressivePolygon.Clover4,
                        containerColor = if (selectedDynamic) cs.secondaryContainer else cs.primaryContainer,
                        contentColor = if (selectedDynamic) cs.secondary else cs.primary,
                        size = 46.dp
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.Palette,
                            contentDescription = null,
                            tint = if (selectedDynamic) cs.secondary else cs.primary,
                            modifier = Modifier.size(22.dp)
                        )
                    }
                    Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
                        Text(
                            text = stringResource(R.string.shell_theme_choose),
                            color = cs.onSurface,
                            fontSize = 18.sp,
                            fontWeight = FontWeight.ExtraBold
                        )
                        Text(
                            text = stringResource(R.string.shell_theme_choose_intro),
                            color = cs.onSurfaceVariant,
                            fontSize = 12.5.sp,
                            lineHeight = 17.sp
                        )
                    }
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    ThemeOptionCard(
                        title = stringResource(R.string.shell_theme_expressive),
                        badge = stringResource(R.string.shell_theme_recommended),
                        subtitle = stringResource(R.string.shell_theme_palette),
                        swatches = kyaraSwatches,
                        selected = !selectedDynamic,
                        onClick = {
                            if (selectedDynamic) {
                                haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                                selectedDynamic = false
                            }
                        },
                        modifier = Modifier.weight(1f)
                    )
                    ThemeOptionCard(
                        title = stringResource(R.string.shell_theme_material),
                        badge = stringResource(R.string.shell_theme_system),
                        subtitle = stringResource(R.string.shell_theme_system_palette),
                        swatches = materialYouSwatches,
                        selected = selectedDynamic,
                        onClick = {
                            if (!selectedDynamic) {
                                haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                                selectedDynamic = true
                            }
                        },
                        modifier = Modifier.weight(1f)
                    )
                }

                Column(
                    modifier = Modifier.fillMaxWidth(),
                    verticalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    ExpressiveButton(
                        onClick = { onConfirm(selectedDynamic) },
                        contentPadding = PaddingValues(horizontal = 18.dp, vertical = 12.dp),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Icon(Icons.Rounded.AutoAwesome, contentDescription = null, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(7.dp))
                        Text(
                            text = if (selectedDynamic) stringResource(R.string.shell_theme_use_material) else stringResource(R.string.shell_theme_use_kyara),
                            fontSize = 13.5.sp,
                            fontWeight = FontWeight.Bold
                        )
                    }
                    TextButton(
                        onClick = { onConfirm(false) },
                        modifier = Modifier.align(Alignment.CenterHorizontally)
                    ) {
                        Text(
                            text = stringResource(R.string.shell_theme_keep_kyara),
                            color = cs.onSurfaceVariant,
                            fontSize = 12.5.sp,
                            fontWeight = FontWeight.Medium
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun ThemeOptionCard(
    title: String,
    badge: String,
    subtitle: String,
    swatches: List<Color>,
    selected: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    val cs = MaterialTheme.colorScheme
    val corner by animateDpAsState(
        targetValue = if (selected) 16.dp else 24.dp,
        animationSpec = ExpressiveMotion.spatialDp,
        label = "themeCardCorner"
    )
    val bgColor by animateColorAsState(
        targetValue = if (selected) cs.primaryContainer.copy(alpha = 0.55f) else cs.surfaceContainerHigh,
        animationSpec = tween(180),
        label = "themeCardBg"
    )
    val borderColor by animateColorAsState(
        targetValue = if (selected) cs.primary else cs.outlineVariant,
        animationSpec = tween(180),
        label = "themeCardBorder"
    )

    Surface(
        color = bgColor,
        border = BorderStroke(if (selected) 1.5.dp else 1.dp, borderColor),
        shape = RoundedCornerShape(corner),
        modifier = modifier
            .clip(RoundedCornerShape(corner))
            .clickable(onClick = onClick)
    ) {
        Column(
            modifier = Modifier.padding(12.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Surface(
                    color = if (selected) cs.primary else cs.surfaceContainerHighest,
                    shape = RoundedCornerShape(999.dp)
                ) {
                    Text(
                        text = badge,
                        color = if (selected) cs.onPrimary else cs.onSurfaceVariant,
                        fontSize = 10.sp,
                        fontWeight = FontWeight.Bold,
                        modifier = Modifier.padding(horizontal = 7.dp, vertical = 2.dp)
                    )
                }
                if (selected) {
                    Icon(
                        imageVector = Icons.Rounded.CheckCircle,
                        contentDescription = null,
                        tint = cs.primary,
                        modifier = Modifier.size(16.dp)
                    )
                }
            }

            // Palette dot strip
            Row(horizontalArrangement = Arrangement.spacedBy(5.dp)) {
                swatches.forEach { swatch ->
                    Box(
                        modifier = Modifier
                            .size(18.dp)
                            .clip(CircleShape)
                            .background(swatch)
                            .border(1.dp, cs.outlineVariant, CircleShape)
                    )
                }
            }

            Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(
                    text = title,
                    color = cs.onSurface,
                    fontSize = 13.sp,
                    fontWeight = FontWeight.Bold,
                    maxLines = 1
                )
                Text(
                    text = subtitle,
                    color = cs.onSurfaceVariant,
                    fontSize = 11.sp,
                    lineHeight = 14.sp,
                    minLines = 2,
                    maxLines = 2
                )
            }
        }
    }
}
