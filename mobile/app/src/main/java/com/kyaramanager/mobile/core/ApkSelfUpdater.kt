package com.kyaramanager.mobile.core

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.content.FileProvider
import com.kyaramanager.mobile.R
import okhttp3.OkHttpClient
import okhttp3.Request
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.util.concurrent.TimeUnit
import kotlin.coroutines.cancellation.CancellationException

class ApkSelfUpdater(
    private val context: Context,
    private val client: OkHttpClient = OkHttpClient.Builder()
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(45, TimeUnit.SECONDS)
        .followRedirects(true)
        .followSslRedirects(true)
        .build()
) {
    sealed class InstallOutcome {
        data object LaunchedInstaller : InstallOutcome()
        data object NeedsUnknownSourcesPermission : InstallOutcome()
        data class Failed(val reason: String) : InstallOutcome()
    }

    private fun localized(): Context = AppLanguage.localizedContext(context)

    @Suppress("DEPRECATION")
    private fun matchesRelease(file: File, expectedVersion: String, expectedBytes: Long?): Boolean {
        if (!isZipApk(file) || (expectedBytes != null && file.length() != expectedBytes)) return false
        val info = context.packageManager.getPackageArchiveInfo(file.absolutePath, 0) ?: return false
        return info.packageName == context.packageName && info.versionName == expectedVersion
    }

    fun findCachedApk(expectedVersion: String, expectedBytes: Long?): File? {
        val file = File(File(context.cacheDir, "updates"), "kyara-update.apk")
        return file.takeIf { matchesRelease(it, expectedVersion, expectedBytes) }
    }

    fun downloadApk(
        url: String,
        expectedVersion: String,
        expectedBytes: Long? = null,
        isCancelled: () -> Boolean = { false },
        onProgress: (Int) -> Unit
    ): Result<File> = runCatching {
        val strings = localized()
        if (!url.startsWith("https://", ignoreCase = true) || !url.substringBefore('?').endsWith(".apk", ignoreCase = true)) {
            throw IllegalStateException(strings.getString(R.string.shell_update_invalid_package))
        }
        val updatesDir = File(context.cacheDir, "updates").apply { mkdirs() }
        val tmpFile = File(updatesDir, "kyara-update.tmp.apk")
        val targetFile = File(updatesDir, "kyara-update.apk")

        val request = Request.Builder()
            .url(url)
            .header("Accept", "application/vnd.android.package-archive, application/octet-stream, */*")
            .header("User-Agent", "KyaraManagerMobile")
            .build()

        client.newCall(request).execute().use { resp ->
            if (!resp.isSuccessful) {
                throw IllegalStateException(strings.getString(R.string.shell_update_http_failed, resp.code))
            }
            val contentType = resp.header("Content-Type")?.lowercase().orEmpty()
            if (contentType.startsWith("text/html")) {
                throw IllegalStateException(strings.getString(R.string.shell_update_invalid_package))
            }
            val body = resp.body ?: throw IllegalStateException(strings.getString(R.string.shell_update_empty_body))
            val total = body.contentLength().takeIf { it > 0L } ?: expectedBytes ?: -1L

            body.byteStream().use { input ->
                FileOutputStream(tmpFile).use { output ->
                    val buffer = ByteArray(16 * 1024)
                    var downloaded = 0L
                    var lastPct = -1
                    while (true) {
                        if (isCancelled()) throw CancellationException("Cancelled")
                        val read = input.read(buffer)
                        if (read <= 0) break
                        output.write(buffer, 0, read)
                        downloaded += read
                        if (total > 0L) {
                            val pct = ((downloaded * 100L) / total).toInt().coerceIn(0, 99)
                            if (pct != lastPct) {
                                lastPct = pct
                                onProgress(pct)
                            }
                        }
                    }
                    output.flush()
                }
            }
        }

        if (!matchesRelease(tmpFile, expectedVersion, expectedBytes)) {
            tmpFile.delete()
            throw IllegalStateException(strings.getString(R.string.shell_update_invalid_package))
        }

        if (targetFile.exists()) targetFile.delete()
        if (!tmpFile.renameTo(targetFile)) {
            tmpFile.copyTo(targetFile, overwrite = true)
            tmpFile.delete()
        }
        onProgress(100)
        targetFile
    }

    fun triggerInstall(apkFile: File): InstallOutcome {
        val strings = localized()
        if (!apkFile.exists() || apkFile.length() == 0L || !isZipApk(apkFile)) {
            return InstallOutcome.Failed(strings.getString(R.string.shell_update_apk_missing))
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !context.packageManager.canRequestPackageInstalls()) {
            val permIntent = Intent(
                Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                Uri.parse("package:${context.packageName}")
            ).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            runCatching { context.startActivity(permIntent) }
            return InstallOutcome.NeedsUnknownSourcesPermission
        }

        val apkUri = FileProvider.getUriForFile(
            context,
            "${context.packageName}.fileprovider",
            apkFile
        )
        val installIntent = Intent(Intent.ACTION_VIEW).apply {
            setDataAndType(apkUri, "application/vnd.android.package-archive")
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        return runCatching {
            context.startActivity(installIntent)
            InstallOutcome.LaunchedInstaller
        }.getOrElse { err ->
            InstallOutcome.Failed(err.message ?: strings.getString(R.string.shell_update_installer_failed))
        }
    }

    private fun isZipApk(file: File): Boolean = runCatching {
        if (file.length() < 4L) return@runCatching false
        FileInputStream(file).use { input ->
            val hdr = ByteArray(2)
            input.read(hdr) == 2 && hdr[0] == 'P'.code.toByte() && hdr[1] == 'K'.code.toByte()
        }
    }.getOrDefault(false)
}
