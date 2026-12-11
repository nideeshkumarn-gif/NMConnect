package com.nmconnect.ui.common

import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalContext
import androidx.core.content.FileProvider
import java.io.File

/** Returns a function that opens the camera; [onPhoto] gets the photo (large photos are shrunk when read). */
@Composable
fun rememberCamera(onPhoto: (Uri) -> Unit): () -> Unit {
    val context = LocalContext.current
    var pending by rememberSaveable { mutableStateOf<String?>(null) }
    val launcher = rememberLauncherForActivityResult(ActivityResultContracts.TakePicture()) { ok ->
        val p = pending
        if (ok && p != null) onPhoto(Uri.parse(p))
        pending = null
    }
    return {
        val dir = File(context.cacheDir, "shared").apply { mkdirs() }
        val file = File(dir, "Photo_${System.currentTimeMillis()}.jpg")
        val uri = FileProvider.getUriForFile(context, context.packageName + ".files", file)
        pending = uri.toString()
        runCatching { launcher.launch(uri) }
    }
}
