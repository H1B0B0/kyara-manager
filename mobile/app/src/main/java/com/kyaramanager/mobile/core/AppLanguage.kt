package com.kyaramanager.mobile.core

import android.app.Activity
import android.app.LocaleManager
import android.content.Context
import android.content.res.Configuration
import android.os.Build
import android.os.LocaleList
import androidx.annotation.StringRes
import com.kyaramanager.mobile.R

enum class AppLanguage(val tag: String, @StringRes val label: Int) {
    SYSTEM("", R.string.shell_language_system),
    FRENCH("fr", R.string.shell_language_french),
    ENGLISH("en", R.string.shell_language_english),
    SPANISH("es", R.string.shell_language_spanish);

    companion object {
        private const val PREFERENCES = "kyara_app_locale"
        private const val LEGACY_TAG = "language_tag"

        private fun fromTag(tag: String?): AppLanguage {
            val language = tag?.substringBefore('-')
            return entries.firstOrNull { it.tag == language } ?: SYSTEM
        }

        fun current(context: Context): AppLanguage {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                val locales = context.getSystemService(LocaleManager::class.java)?.applicationLocales
                return fromTag(locales?.get(0)?.language)
            }
            return fromTag(context.getSharedPreferences(PREFERENCES, Context.MODE_PRIVATE).getString(LEGACY_TAG, null))
        }

        fun apply(activity: Activity, language: AppLanguage) {
            if (current(activity) == language) return
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                activity.getSystemService(LocaleManager::class.java)?.applicationLocales =
                    LocaleList.forLanguageTags(language.tag)
            } else {
                activity.getSharedPreferences(PREFERENCES, Context.MODE_PRIVATE).edit()
                    .putString(LEGACY_TAG, language.tag)
                    .apply()
                activity.recreate()
            }
        }

        /** Retain the selected language across an Android OS upgrade to 13 or later. */
        fun migrateLegacyPreference(context: Context) {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return
            val preferences = context.getSharedPreferences(PREFERENCES, Context.MODE_PRIVATE)
            if (!preferences.contains(LEGACY_TAG)) return
            val manager = context.getSystemService(LocaleManager::class.java) ?: return
            val selected = fromTag(preferences.getString(LEGACY_TAG, null))
            if (manager.applicationLocales.isEmpty && selected != SYSTEM) {
                manager.applicationLocales = LocaleList.forLanguageTags(selected.tag)
            }
            preferences.edit().remove(LEGACY_TAG).apply()
        }

        /** Android 13+ applies the system language override to the app's resources itself. */
        fun localizedContext(context: Context): Context {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) return context
            val language = current(context)
            if (language == SYSTEM) return context
            val configuration = Configuration()
            configuration.setLocales(LocaleList.forLanguageTags(language.tag))
            return context.createConfigurationContext(configuration)
        }
    }
}
