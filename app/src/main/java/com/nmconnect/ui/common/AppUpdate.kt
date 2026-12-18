package com.nmconnect.ui.common

import android.content.Context
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.material3.Button
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.nmconnect.BuildConfig
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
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

    /**
     * Where the newest APK is, from the last check. The phone's browser downloads it and Android installs it from
     * there, so the app itself needs no permission to install apps (Play Protect treats that as risky in apps it
     * doesn't know).
     */
    fun downloadUrl(context: Context): String =
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString("url", null)?.takeIf { it.isNotBlank() }
            ?: if (isStaff) "https://github.com/nideeshkumarn-gif/NMConnect/releases/download/staff-latest/NMConnect-Staff.apk"
            else "https://github.com/nideeshkumarn-gif/NMConnect/releases/latest/download/NMConnect.apk"
}

/** A gentle card on Home when a newer version of the patient app is available. Shown only in release builds. */
@Composable
fun UpdateBanner() {
    if (BuildConfig.DEBUG) return
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var latest by remember { mutableStateOf<Int?>(null) }
    var opening by remember { mutableStateOf(false) }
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
            if (BuildConfig.AUDIENCE == "STAFF") "Tap Update now. When the download finishes, open it and tap Install. You'll stay signed in."
            else "It has small improvements. Tap Update now, and when the download finishes, open it and tap Install. You'll stay signed in."
        )
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Button(enabled = !opening, onClick = {
                opening = true
                scope.launch {
                    // Ask GitHub again first, so the download is the newest release even if one came out minutes ago.
                    AppUpdate.latestBuild(context, fresh = true)?.let { latest = it }
                    openUrl(context, AppUpdate.downloadUrl(context))
                    opening = false
                }
            }) { Text("Update now") }
            if (!opening) TextButton(onClick = { later = true }) { Text("Later") }
        }
    }
}
