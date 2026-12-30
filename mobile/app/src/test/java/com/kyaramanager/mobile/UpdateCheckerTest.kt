package com.kyaramanager.mobile

import com.kyaramanager.mobile.core.UpdateChecker
import com.kyaramanager.mobile.core.UpdateHttpClient
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class UpdateCheckerTest {
    @Test
    fun distinguishesAFailedCheckFromBeingUpToDate() {
        val checker = UpdateChecker("1.3.4", object : UpdateHttpClient {
            override fun get(url: String) = 503 to ""
        })
        val failed = checker.checkForUpdate()
        assertTrue(failed.checkFailed)
        assertFalse(failed.hasUpdate)
        assertEquals("1.3.4", failed.currentVersion)
    }

    @Test
    fun usesTheBundledExtensionVersionForBothWebViews() {
        val shim = com.kyaramanager.mobile.webview.ChromeShimScript
        val version = shim.manifestVersion("""{"version":"2.8.29"}""")
        assertEquals("2.8.29", version)
        assertEquals("0.0.0", shim.manifestVersion("invalid"))
        for (role in listOf("cockpit", "kyara")) {
            val bootstrap = shim.buildShimBootstrap("test", role, version)
            assertTrue(bootstrap.contains("version: \"2.8.29\""))
        }
    }

    @Test
    fun ignoresStaleApksAndUnrelatedReleaseChannels() {
        val checker = UpdateChecker("1.3.4")
        fun release(tag: String, vararg names: String): String {
            val assets = names.joinToString(",") { name ->
                """{"name":"$name","browser_download_url":"https://github.com/H1B0B0/kyara-manager/releases/download/$tag/$name"}"""
            }
            return """{"name":"Kyara Manager Mobile v1.3.5","tag_name":"$tag","assets":[$assets]}"""
        }
        val stale = "Kyara-Manager-Mobile-1.3.4.apk"
        val fresh = "Kyara-Manager-Mobile-1.3.5.apk"
        assertFalse(checker.parseReleaseJson(release("mobile-latest", stale)).hasUpdate)
        assertFalse(checker.parseReleaseJson(release("desktop-v1.3.5", fresh)).hasUpdate)
        assertFalse(checker.parseReleaseJson(release("mobile-latest", "app-direct-debug.apk")).hasUpdate)
        val result = checker.parseReleaseJson(release("mobile-latest", stale, fresh))
        assertTrue(result.hasUpdate)
        assertTrue(result.downloadUrl!!.endsWith(fresh))
        assertEquals("1.3.5", result.latestVersion)
    }

    @Test
    fun detectsNewerReleaseVersionAndApkAssetUrl() {
        val fakeHttp = object : UpdateHttpClient {
            override fun get(url: String): Pair<Int, String> = Pair(
                200,
                """
                {
                  "name": "Kyara Manager Mobile v1.2.0",
                  "tag_name": "mobile-latest",
                  "body": "## Nouveautés\n- Échanges auto inter-comptes natifs\n- Bouclier doublons & historique détaillé\n- Thème Material 3 Expressive + Aurora",
                  "html_url": "https://github.com/H1B0B0/kyara-manager/releases/tag/mobile-latest",
                  "assets": [
                    {
                      "name": "Kyara-Manager-Mobile-1.2.0.apk",
                      "size": 15482880,
                      "browser_download_url": "https://github.com/H1B0B0/kyara-manager/releases/download/mobile-latest/Kyara-Manager-Mobile-1.2.0.apk"
                    }
                  ]
                }
                """.trimIndent()
            )
        }

        val checker = UpdateChecker("1.0.0", fakeHttp)
        val info = checker.checkForUpdate()
        assertTrue(info.hasUpdate)
        assertEquals("1.2.0", info.latestVersion)
        assertEquals(15482880L, info.apkSizeBytes)
        assertTrue(info.releaseNotes.any { it.contains("Échanges auto inter-comptes") })
        assertTrue(info.downloadUrl!!.endsWith(".apk"))

        val upToDate = UpdateChecker("1.2.0", fakeHttp).checkForUpdate()
        assertFalse(upToDate.hasUpdate)
        assertFalse(upToDate.checkFailed)
        assertEquals(0, UpdateChecker.compareSemver("1.2.0", "1.2.0"))
        assertTrue(UpdateChecker.compareSemver("1.3.0", "1.2.9") > 0)
    }

    @Test
    fun rejectsReleaseWithoutApkAssetAndPreservesSizeWhenAssetNameOmitsVersion() {
        val noApkHttp = object : UpdateHttpClient {
            override fun get(url: String): Pair<Int, String> = Pair(
                200,
                """
                {
                  "name": "Kyara Manager Mobile v9.9.9",
                  "html_url": "https://github.com/H1B0B0/kyara-manager/releases/tag/mobile-latest",
                  "assets": []
                }
                """.trimIndent()
            )
        }
        val missingApk = UpdateChecker("1.0.0", noApkHttp).checkForUpdate()
        assertFalse(missingApk.hasUpdate)
        assertEquals(null, missingApk.downloadUrl)

        val unversionedAssetHttp = object : UpdateHttpClient {
            override fun get(url: String): Pair<Int, String> = Pair(
                200,
                """
                {
                  "name": "Kyara Manager Mobile v1.5.0",
                  "html_url": "https://github.com/H1B0B0/kyara-manager/releases/tag/mobile-latest",
                  "assets": [
                    {
                      "name": "kyara-mobile.apk",
                      "size": 12345678,
                      "browser_download_url": "https://github.com/H1B0B0/kyara-manager/releases/download/mobile-latest/kyara-mobile.apk"
                    }
                  ]
                }
                """.trimIndent()
            )
        }
        val sizedInfo = UpdateChecker("1.0.0", unversionedAssetHttp).checkForUpdate()
        assertTrue(sizedInfo.hasUpdate)
        assertEquals("1.5.0", sizedInfo.latestVersion)
        assertEquals(12345678L, sizedInfo.apkSizeBytes)
        assertEquals("https://github.com/H1B0B0/kyara-manager/releases/download/mobile-latest/kyara-mobile.apk", sizedInfo.downloadUrl)
    }
}
