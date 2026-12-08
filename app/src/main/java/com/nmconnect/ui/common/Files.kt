package com.nmconnect.ui.common

import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import androidx.core.content.FileProvider
import com.nmconnect.data.LocalFile
import java.io.ByteArrayOutputStream
import java.io.File

object Files {
    const val MAX_BYTES = 5 * 1024 * 1024
    private const val SHRINK_ABOVE = 1_000_000
    private const val MAX_SIDE = 2000

    /** Reads a picked file. Large photos are shrunk to a clear but small JPEG. Call off the main thread. */
    fun read(context: Context, uri: Uri): Result<LocalFile> = runCatching {
        val resolver = context.contentResolver
        var name = displayName(context, uri)
        var mime = resolver.getType(uri) ?: "application/octet-stream"
        var bytes = resolver.openInputStream(uri)!!.use { it.readBytes() }
        if (mime.startsWith("image/") && bytes.size > SHRINK_ABOVE) {
            shrink(bytes)?.let {
                bytes = it
                mime = "image/jpeg"
                name = name.substringBeforeLast('.') + ".jpg"
            }
        }
        require(bytes.size <= MAX_BYTES) {
            "That file is larger than 5 MB. Please send a smaller copy, or a photo of each page."
        }
        LocalFile(name, mime, bytes)
    }

    private fun shrink(bytes: ByteArray): ByteArray? {
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeByteArray(bytes, 0, bytes.size, bounds)
        var sample = 1
        while (maxOf(bounds.outWidth, bounds.outHeight) / sample > MAX_SIDE) sample *= 2
        val bitmap = BitmapFactory.decodeByteArray(bytes, 0, bytes.size, BitmapFactory.Options().apply { inSampleSize = sample })
            ?: return null
        return ByteArrayOutputStream().also { bitmap.compress(Bitmap.CompressFormat.JPEG, 80, it) }.toByteArray()
    }

    /** Saves the file to the app's cache and opens it in the phone's PDF / image viewer. */
    fun open(context: Context, file: LocalFile) {
        val dir = File(context.cacheDir, "shared").apply { mkdirs() }
        val out = File(dir, file.name.replace("/", "_").ifBlank { "file" })
        out.writeBytes(file.bytes)
        val uri = FileProvider.getUriForFile(context, context.packageName + ".files", out)
        val view = Intent(Intent.ACTION_VIEW).setDataAndType(uri, file.mime)
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        context.startActivity(Intent.createChooser(view, file.name).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }
}
