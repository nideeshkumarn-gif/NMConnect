package com.nmconnect.ui.common

import android.app.DownloadManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.Button
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.core.content.FileProvider
import com.nmconnect.BuildConfig
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.File
import java.net.HttpURLConnection
import java.net.URL

/**
 * Free, serverless update check for the patient app: asks GitHub for the newest release
 * (made by publish.yml, tagged v0.2.<build number>) and compares it with this build.
 */
object AppUpdate {
    private const val LATEST_API = "https://api.github.com/repos/nideeshkumarn-gif/NMConnect/releases/latest"
    const val APK_URL = "https://github.com/nideeshkumarn-gif/NMConnect/releases/latest/download/NMConnect.apk"
    private const val PREFS = "app_update"
    private const val CHECK_EVERY_MS = 6 * 60 * 60 * 1000L

    /** The newest published build number, or null if unknown. Checks GitHub at most every 6 hours. */
    suspend fun latestBuild(context: Context): Int? = withContext(Dispatchers.IO) {
        val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val cached = prefs.getInt("latest", 0)
        if (System.currentTimeMillis() - prefs.getLong("checkedAt", 0L) < CHECK_EVERY_MS) return@withContext cached.takeIf { it > 0 }
        runCatching {
            val conn = (URL(LATEST_API).openConnection() as HttpURLConnection).apply {
                connectTimeout = 8000; readTimeout = 8000
                setRequestProperty("Accept", "application/vnd.github+json")
                setRequestProperty("User-Agent", "NMConnect-app")
            }
            val body = conn.inputStream.bufferedReader().use { it.readText() }
            conn.disconnect()
            val tag = Regex("\"tag_name\"\\s*:\\s*\"v?[0-9]+\\.[0-9]+\\.([0-9]+)\"").find(body)?.groupValues?.get(1)?.toIntOrNull()
            if (tag != null) prefs.edit().putInt("latest", tag).putLong("checkedAt", System.currentTimeMillis()).apply()
            tag
        }.getOrNull() ?: cached.takeIf { it > 0 }
    }

    /** Downloads the new APK into the app's own folder; returns the file when done. */
    suspend fun download(context: Context, onProgress: (Float) -> Unit): File? = withContext(Dispatchers.IO) {
        val dir = File(context.getExternalFilesDir(null), "updates").apply { mkdirs() }
        val file = File(dir, "NMConnect.apk")
        file.delete()
        val dm = context.getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager
        val id = dm.enqueue(
            DownloadManager.Request(Uri.parse(APK_URL))
                .setTitle("NMConnect update")
                .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE)
                .setDestinationUri(Uri.fromFile(file))
        )
        while (true) {
            delay(700)
            dm.query(DownloadManager.Query().setFilterById(id))?.use { c ->
                if (!c.moveToFirst()) return@withContext null
                val status = c.getInt(c.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS))
                val done = c.getLong(c.getColumnIndexOrThrow(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR))
                val total = c.getLong(c.getColumnIndexOrThrow(DownloadManager.COLUMN_TOTAL_SIZE_BYTES))
                if (total > 0) withContext(Dispatchers.Main) { onProgress(done.toFloat() / total) }
                when (status) {
                    DownloadManager.STATUS_SUCCESSFUL -> return@withContext file
                    DownloadManager.STATUS_FAILED -> return@withContext null
                }
            } ?: return@withContext null
        }
        null
    }

    /** Opens Android's installer for the downloaded APK (Android asks once to allow installs from NMConnect). */
    fun install(context: Context, file: File) {
        val uri = FileProvider.getUriForFile(context, context.packageName + ".files", file)
        val intent = Intent(Intent.ACTION_VIEW).setDataAndType(uri, "application/vnd.android.package-archive")
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
        context.startActivity(intent)
    }
}

/** A gentle card on Home when a newer version of the patient app is available. Shown only in release builds. */
@Composable
fun UpdateBanner() {
    if (BuildConfig.DEBUG || BuildConfig.AUDIENCE == "STAFF") return
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var latest by remember { mutableStateOf<Int?>(null) }
    var progress by remember { mutableStateOf<Float?>(null) }
    var failed by remember { mutableStateOf(false) }
    var later by remember { mutableStateOf(false) }
    LaunchedEffect(Unit) { latest = AppUpdate.latestBuild(context) }
    val newer = latest?.let { it > BuildConfig.VERSION_CODE } == true
    if (!newer || later) return
    InfoCard(highlight = true) {
        Text("A new version of NMConnect is ready", fontWeight = FontWeight.SemiBold)
        Muted(
            when {
                failed -> "The download didn't finish. Please check your internet and try again."
                progress != null -> "Downloading… When it's done, tap Install. You'll stay signed in."
                else -> "It has small improvements and takes about a minute. You'll stay signed in."
            }
        )
        progress?.let { LinearProgressIndicator(progress = { it }, modifier = Modifier.fillMaxWidth()) }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Button(enabled = progress == null, onClick = {
                failed = false
                progress = 0f
                scope.launch {
                    val file = runCatching { AppUpdate.download(context) { progress = it } }.getOrNull()
                    progress = null
                    if (file != null) runCatching { AppUpdate.install(context, file) }.onFailure { openUrl(context, AppUpdate.APK_URL) }
                    else failed = true
                }
            }) { Text(if (progress != null) "Downloading…" else "Update now") }
            if (progress == null) TextButton(onClick = { later = true }) { Text("Later") }
        }
    }
}
