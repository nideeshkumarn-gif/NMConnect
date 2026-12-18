package com.nmconnect.ui.common

import android.app.DownloadManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Button
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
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
 * Free, serverless update check: asks GitHub for the newest release made by publish.yml and
 * compares its build number with this build.
 * - Patient app: the latest release, tagged v0.2.<build>, asset NMConnect.apk.
 * - Staff app: the newest pre-release tagged staff-v0.2.<build>, asset NMConnect-Staff.apk
 *   (a pre-release never becomes "latest", so the patient QR link is unaffected).
 */
object AppUpdate {
    private const val REPO_API = "https://api.github.com/repos/nideeshkumarn-gif/NMConnect/releases"
    private val isStaff get() = BuildConfig.AUDIENCE == "STAFF"

    /** What the app calls itself on the More / Manage page, e.g. "NMConnect version 0.2.48". */
    fun versionLabel(): String = (if (isStaff) "NMConnect Staff" else "NMConnect") + " version " + BuildConfig.VERSION_NAME
    val APK_URL: String
        get() = if (isStaff) "https://github.com/nideeshkumarn-gif/NMConnect/releases" else
            "https://github.com/nideeshkumarn-gif/NMConnect/releases/latest/download/NMConnect.apk"
    private const val PREFS = "app_update"
    // Short, so a new release shows within minutes of opening the app (GitHub allows 60 checks an hour per phone).
    private const val CHECK_EVERY_MS = 10 * 60 * 1000L

    private fun get(url: String): String {
        val conn = (URL(url).openConnection() as HttpURLConnection).apply {
            connectTimeout = 8000; readTimeout = 8000
            setRequestProperty("Accept", "application/vnd.github+json")
            setRequestProperty("User-Agent", "NMConnect-app")
        }
        return try { conn.inputStream.bufferedReader().use { it.readText() } } finally { conn.disconnect() }
    }

    /**
     * The newest published build number, or null if unknown. Checks GitHub at most every 10 minutes, unless [fresh]:
     * Update now asks afresh, so a release that came out since the last check is the one that gets downloaded.
     */
    suspend fun latestBuild(context: Context, fresh: Boolean = false): Int? = withContext(Dispatchers.IO) {
        val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val cached = prefs.getInt("latest", 0)
        if (!fresh && System.currentTimeMillis() - prefs.getLong("checkedAt", 0L) < CHECK_EVERY_MS) return@withContext cached.takeIf { it > 0 }
        runCatching {
            val prefix = if (isStaff) "staff-v" else "v"
            val asset = if (isStaff) "NMConnect-Staff.apk" else "NMConnect.apk"
            val releases = if (isStaff) org.json.JSONArray(get("$REPO_API?per_page=30"))
            else org.json.JSONArray().put(org.json.JSONObject(get("$REPO_API/latest")))
            var best = 0
            var url = ""
            for (i in 0 until releases.length()) {
                val r = releases.getJSONObject(i)
                val tag = r.optString("tag_name")
                if (!tag.startsWith(prefix)) continue
                val n = tag.substringAfterLast('.').toIntOrNull() ?: continue
                if (n <= best) continue
                val assets = r.optJSONArray("assets") ?: continue
                for (j in 0 until assets.length()) {
                    val a = assets.getJSONObject(j)
                    if (a.optString("name") == asset) { best = n; url = a.optString("browser_download_url") }
                }
            }
            if (best > 0) prefs.edit().putInt("latest", best).putString("url", url).putLong("checkedAt", System.currentTimeMillis()).apply()
            best.takeIf { it > 0 }
        }.getOrNull() ?: cached.takeIf { it > 0 }
    }

    private fun apkUrl(context: Context): String =
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString("url", null)?.takeIf { it.isNotBlank() }
            ?: "https://github.com/nideeshkumarn-gif/NMConnect/releases/latest/download/NMConnect.apk"

    /** Downloads the new APK into the app's own folder; returns the file when done. */
    suspend fun download(context: Context, onProgress: (Float) -> Unit): File? = withContext(Dispatchers.IO) {
        val dir = File(context.getExternalFilesDir(null), "updates").apply { mkdirs() }
        val file = File(dir, "NMConnect.apk")
        file.delete()
        val dm = context.getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager
        val id = dm.enqueue(
            DownloadManager.Request(Uri.parse(apkUrl(context)))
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
    if (BuildConfig.DEBUG) return
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var latest by remember { mutableStateOf<Int?>(null) }
    var progress by remember { mutableStateOf<Float?>(null) }
    var failed by remember { mutableStateOf(false) }
    var later by remember { mutableStateOf(false) }
    // Check when Home opens and every time the app comes back to the screen (not just once per launch).
    androidx.lifecycle.compose.LifecycleResumeEffect(Unit) {
        val job = scope.launch { latest = AppUpdate.latestBuild(context) }
        onPauseOrDispose { job.cancel() }
    }
    val newer = latest?.let { it > BuildConfig.VERSION_CODE } == true
    if (!newer || later) return
    InfoCard(highlight = true) {
        Text("A new version of NMConnect is ready", fontWeight = FontWeight.SemiBold)
        Muted(
            when {
                failed -> "The download didn't finish. Please check your internet and try again."
                progress != null -> "Downloading… When it's done, tap Install. You'll stay signed in."
                else -> if (BuildConfig.AUDIENCE == "STAFF") "Tap Update now to install it. You'll stay signed in." else "It has small improvements and takes about a minute. You'll stay signed in."
            }
        )
        progress?.let { LinearProgressIndicator(progress = { it }, modifier = Modifier.fillMaxWidth()) }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Button(enabled = progress == null, onClick = {
                failed = false
                progress = 0f
                scope.launch {
                    // Ask GitHub again first, so the download is the newest release even if one came out minutes ago.
                    AppUpdate.latestBuild(context, fresh = true)?.let { latest = it }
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

/** The installed version, shown quietly at the foot of the patient More page and the staff Manage page. */
@Composable
fun AppVersionLine() {
    Text(
        AppUpdate.versionLabel(),
        style = MaterialTheme.typography.bodySmall,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        textAlign = TextAlign.Center,
        modifier = Modifier.fillMaxWidth().padding(vertical = 12.dp),
    )
}
