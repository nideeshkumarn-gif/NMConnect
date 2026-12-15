package com.nmconnect.ui.common

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.ColorMatrixColorFilter
import android.graphics.Matrix
import android.graphics.Paint
import android.media.ExifInterface
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Canvas as ComposeCanvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.dp
import androidx.compose.foundation.layout.asPaddingValues
import androidx.compose.foundation.layout.safeDrawing
import androidx.core.content.FileProvider
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.File

/** Picture helpers: load upright, auto-enhance for readability, crop, save. */
object Pictures {
    private const val MAX_SIDE = 2400

    /** Loads a photo the right way up, scaled to at most [MAX_SIDE] pixels. */
    fun load(context: Context, uri: Uri): Bitmap? = runCatching {
        val resolver = context.contentResolver
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        resolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, bounds) }
        var sample = 1
        while (maxOf(bounds.outWidth, bounds.outHeight) / sample > MAX_SIDE) sample *= 2
        val bmp = resolver.openInputStream(uri)?.use {
            BitmapFactory.decodeStream(it, null, BitmapFactory.Options().apply { inSampleSize = sample })
        } ?: return null
        val degrees = runCatching {
            resolver.openInputStream(uri)?.use {
                when (ExifInterface(it).getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL)) {
                    ExifInterface.ORIENTATION_ROTATE_90 -> 90
                    ExifInterface.ORIENTATION_ROTATE_180 -> 180
                    ExifInterface.ORIENTATION_ROTATE_270 -> 270
                    else -> 0
                }
            } ?: 0
        }.getOrDefault(0)
        rotate(bmp, degrees)
    }.getOrNull()

    fun rotate(bmp: Bitmap, degrees: Int): Bitmap =
        if (degrees % 360 == 0) bmp
        else Bitmap.createBitmap(bmp, 0, 0, bmp.width, bmp.height, Matrix().apply { postRotate(degrees.toFloat()) }, true)

    /**
     * Auto levels: finds the darkest and brightest 1% of the picture and stretches the
     * range in between, so faint paper and pale ink become clear. Returns a 4x5 colour matrix.
     */
    fun autoLevels(bmp: Bitmap): FloatArray {
        val step = maxOf(1, maxOf(bmp.width, bmp.height) / 400)
        val hist = IntArray(256)
        var n = 0
        var y = 0
        while (y < bmp.height) {
            var x = 0
            while (x < bmp.width) {
                val c = bmp.getPixel(x, y)
                val l = (((c shr 16) and 0xFF) * 299 + ((c shr 8) and 0xFF) * 587 + (c and 0xFF) * 114) / 1000
                hist[l]++; n++
                x += step
            }
            y += step
        }
        fun pct(p: Double): Int {
            val target = (n * p).toInt()
            var acc = 0
            for (i in 0..255) { acc += hist[i]; if (acc >= target) return i }
            return 255
        }
        val lo = pct(0.01)
        val hi = pct(0.99)
        val range = (hi - lo).coerceAtLeast(40)
        // Stretch, with a little extra contrast; never more than 2.5x so photos stay natural.
        val scale = (255f / range * 1.08f).coerceIn(1f, 2.5f)
        val t = 127.5f - (lo + range / 2f) * scale
        return floatArrayOf(
            scale, 0f, 0f, 0f, t,
            0f, scale, 0f, 0f, t,
            0f, 0f, scale, 0f, t,
            0f, 0f, 0f, 1f, 0f,
        )
    }

    /** Crops [bmp] to [crop] (fractions 0..1), applies [matrix] if given, saves a JPEG and returns a shareable Uri. */
    fun save(context: Context, bmp: Bitmap, crop: Rect, matrix: FloatArray?): Uri {
        val left = (crop.left * bmp.width).toInt().coerceIn(0, bmp.width - 1)
        val top = (crop.top * bmp.height).toInt().coerceIn(0, bmp.height - 1)
        val w = ((crop.right - crop.left) * bmp.width).toInt().coerceIn(1, bmp.width - left)
        val h = ((crop.bottom - crop.top) * bmp.height).toInt().coerceIn(1, bmp.height - top)
        val out = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
        val paint = Paint(Paint.FILTER_BITMAP_FLAG)
        if (matrix != null) paint.colorFilter = ColorMatrixColorFilter(android.graphics.ColorMatrix(matrix))
        Canvas(out).drawBitmap(bmp, android.graphics.Rect(left, top, left + w, top + h), android.graphics.Rect(0, 0, w, h), paint)
        val dir = File(context.cacheDir, "shared").apply { mkdirs() }
        val file = File(dir, "Photo_${System.currentTimeMillis()}.jpg")
        file.outputStream().use { out.compress(Bitmap.CompressFormat.JPEG, 85, it) }
        return FileProvider.getUriForFile(context, context.packageName + ".files", file)
    }
}

/** Extra room between Cancel/Done and the phone's navigation buttons, on top of the bar itself. */
private val BottomRoom = 24.dp

/** One photo waiting in the editor: what to call when the person presses Done or Cancel. */
class EditRequest(val uri: Uri, val onDone: (Uri) -> Unit, val onCancel: () -> Unit)

/** The photo open in the editor, if any. Shown by [ImageEditorHost] over the whole app. */
object ImageEditorState {
    var request by mutableStateOf<EditRequest?>(null)
}

/**
 * Full-screen editor shown after a photo is taken or picked: drag the corners to crop,
 * rotate, and "Enhance" (on by default) to make the writing easier to read.
 *
 * It is drawn by [ImageEditorHost] in the app's own window, not in a pop-up window: on some phones
 * (Samsung with the 3-button bar) a full-screen pop-up sits below the status bar and runs off the
 * bottom of the screen, so Cancel and Done were cut off by the navigation buttons.
 */
@Composable
fun ImageEditor(uri: Uri, onDone: (Uri) -> Unit, onCancel: () -> Unit) {
    val done by rememberUpdatedState(onDone)
    val cancel by rememberUpdatedState(onCancel)
    DisposableEffect(uri) {
        val r = EditRequest(uri, { done(it) }, { cancel() })
        ImageEditorState.request = r
        onDispose { if (ImageEditorState.request === r) ImageEditorState.request = null }
    }
}

/** Put once at the top of the app, above everything else: shows the editor when a photo is open. */
@Composable
fun ImageEditorHost() {
    val r = ImageEditorState.request ?: return
    androidx.compose.runtime.key(r) { EditorScreen(r.uri, r.onDone, r.onCancel) }
}

@Composable
private fun EditorScreen(uri: Uri, onDone: (Uri) -> Unit, onCancel: () -> Unit) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var bitmap by remember(uri) { mutableStateOf<Bitmap?>(null) }
    var failed by remember(uri) { mutableStateOf(false) }
    var levels by remember(uri) { mutableStateOf<FloatArray?>(null) }
    var enhance by remember { mutableStateOf(true) }
    var crop by remember(uri) { mutableStateOf(Rect(0.04f, 0.04f, 0.96f, 0.96f)) }
    var saving by remember { mutableStateOf(false) }

    LaunchedEffect(uri) {
        val b = withContext(Dispatchers.Default) { Pictures.load(context, uri) }
        if (b == null) failed = true
        else {
            bitmap = b
            levels = withContext(Dispatchers.Default) { Pictures.autoLevels(b) }
        }
    }

    androidx.activity.compose.BackHandler(onBack = onCancel)
    // A Surface keeps taps and scrolling from reaching the screen underneath.
    Surface(Modifier.fillMaxSize(), color = Color(0xFF151515)) {
            // Keep the buttons well clear of the phone's navigation buttons (3-button bar or gesture line)
            // and the title clear of the status bar and camera cut-out, with a little extra room below.
            val bars = androidx.compose.foundation.layout.WindowInsets.safeDrawing.asPaddingValues()
            Column(
                Modifier.fillMaxSize()
                    .padding(top = bars.calculateTopPadding(), bottom = bars.calculateBottomPadding() + BottomRoom)
                    .padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                Text("Crop and adjust", color = Color.White, style = MaterialTheme.typography.titleLarge)
                Text("Drag the corners around the page.", color = Color(0xFFBBBBBB), style = MaterialTheme.typography.bodySmall)
                Box(Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.Center) {
                    val b = bitmap
                    when {
                        failed -> Text("Sorry, we couldn't open this picture.", color = Color.White)
                        b == null -> CircularProgressIndicator()
                        else -> CropArea(b, if (enhance) levels else null, crop) { crop = it }
                    }
                }
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Switch(checked = enhance, onCheckedChange = { enhance = it })
                    Text("Enhance for reading", color = Color.White, modifier = Modifier.weight(1f))
                    TextButton(onClick = {
                        bitmap?.let { b ->
                            bitmap = Pictures.rotate(b, 90)
                            crop = Rect(1f - crop.bottom, crop.left, 1f - crop.top, crop.right)
                        }
                    }, enabled = bitmap != null) { Text("Rotate ↻") }
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedButton(onClick = onCancel, modifier = Modifier.weight(1f)) { Text("Cancel") }
                    if (failed) {
                        Button(onClick = { onDone(uri) }, modifier = Modifier.weight(1f)) { Text("Use as is") }
                    } else Button(
                        enabled = bitmap != null && !saving,
                        modifier = Modifier.weight(1f),
                        onClick = {
                            val b = bitmap ?: return@Button
                            saving = true
                            scope.launch {
                                val out = withContext(Dispatchers.Default) {
                                    runCatching { Pictures.save(context, b, crop, if (enhance) levels else null) }.getOrNull()
                                }
                                saving = false
                                onDone(out ?: uri)
                            }
                        },
                    ) { Text(if (saving) "Saving…" else "Done") }
                }
            }
    }
}

@Composable
private fun CropArea(bmp: Bitmap, matrix: FloatArray?, crop: Rect, onCrop: (Rect) -> Unit) {
    val image = remember(bmp) { bmp.asImageBitmap() }
    val handle = with(LocalDensity.current) { 36.dp.toPx() }
    BoxWithConstraints(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
        val ratio = bmp.width.toFloat() / bmp.height
        val boxRatio = constraints.maxWidth.toFloat() / constraints.maxHeight
        val (w, h) = if (ratio > boxRatio) maxWidth to maxWidth / ratio else maxHeight * ratio to maxHeight
        val latest = androidx.compose.runtime.rememberUpdatedState(crop)
        Box(Modifier.size(w, h)) {
            Image(
                image, null, Modifier.fillMaxSize(), contentScale = ContentScale.FillBounds,
                colorFilter = matrix?.let { ColorFilter.colorMatrix(androidx.compose.ui.graphics.ColorMatrix(it)) },
            )
            ComposeCanvas(
                Modifier.fillMaxSize().pointerInput(bmp) {
                    var mode = -1 // 0..3 corners (tl, tr, br, bl), 4 = move
                    detectDragGestures(
                        onDragStart = { p ->
                            val r = latest.value
                            val corners = listOf(
                                Offset(r.left * size.width, r.top * size.height),
                                Offset(r.right * size.width, r.top * size.height),
                                Offset(r.right * size.width, r.bottom * size.height),
                                Offset(r.left * size.width, r.bottom * size.height),
                            )
                            val nearest = corners.indices.minBy { (corners[it] - p).getDistance() }
                            mode = when {
                                (corners[nearest] - p).getDistance() < handle * 1.5f -> nearest
                                p.x / size.width in r.left..r.right && p.y / size.height in r.top..r.bottom -> 4
                                else -> nearest
                            }
                        },
                    ) { change, drag ->
                        change.consume()
                        val dx = drag.x / size.width
                        val dy = drag.y / size.height
                        val r = latest.value
                        val min = 0.08f
                        val next = when (mode) {
                            0 -> r.copy(left = (r.left + dx).coerceIn(0f, r.right - min), top = (r.top + dy).coerceIn(0f, r.bottom - min))
                            1 -> r.copy(right = (r.right + dx).coerceIn(r.left + min, 1f), top = (r.top + dy).coerceIn(0f, r.bottom - min))
                            2 -> r.copy(right = (r.right + dx).coerceIn(r.left + min, 1f), bottom = (r.bottom + dy).coerceIn(r.top + min, 1f))
                            3 -> r.copy(left = (r.left + dx).coerceIn(0f, r.right - min), bottom = (r.bottom + dy).coerceIn(r.top + min, 1f))
                            else -> {
                                val mx = dx.coerceIn(-r.left, 1f - r.right)
                                val my = dy.coerceIn(-r.top, 1f - r.bottom)
                                r.translate(mx, my)
                            }
                        }
                        onCrop(next)
                    }
                },
            ) {
                val c = latest.value
                val r = Rect(c.left * size.width, c.top * size.height, c.right * size.width, c.bottom * size.height)
                val shade = Color.Black.copy(alpha = 0.55f)
                drawRect(shade, Offset.Zero, Size(size.width, r.top))
                drawRect(shade, Offset(0f, r.bottom), Size(size.width, size.height - r.bottom))
                drawRect(shade, Offset(0f, r.top), Size(r.left, r.height))
                drawRect(shade, Offset(r.right, r.top), Size(size.width - r.right, r.height))
                drawRect(Color.White, r.topLeft, r.size, style = Stroke(2.dp.toPx()))
                listOf(r.topLeft, r.topRight, r.bottomRight, r.bottomLeft).forEach {
                    drawCircle(Color.White, radius = 9.dp.toPx(), center = it)
                }
            }
        }
    }
}

/**
 * Camera / Gallery / PDF buttons. Photos go through the crop-and-enhance editor first.
 * [onFile] receives the final file. Set [pdf] false where only pictures make sense.
 */
@Composable
fun AttachButtons(enabled: Boolean, pdf: Boolean = true, anyFile: Boolean = false, onFile: (Uri) -> Unit) {
    val context = LocalContext.current
    var editing by remember { mutableStateOf<Uri?>(null) }
    val gallery = rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { if (it != null) editing = it }
    val document = rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { uri ->
        if (uri == null) return@rememberLauncherForActivityResult
        val mime = context.contentResolver.getType(uri).orEmpty()
        if (mime.startsWith("image/")) editing = uri else onFile(uri)
    }
    val camera = rememberCamera { editing = it }
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        Button(onClick = camera, enabled = enabled) { Text(tr("Camera")) }
        OutlinedButton(onClick = { gallery.launch("image/*") }, enabled = enabled) { Text(tr("Gallery")) }
        if (pdf || anyFile) OutlinedButton(onClick = { document.launch(if (anyFile) "*/*" else "application/pdf") }, enabled = enabled) {
            Text(if (anyFile) "File" else "PDF")
        }
    }
    editing?.let { u -> ImageEditor(u, onDone = { editing = null; onFile(it) }, onCancel = { editing = null }) }
}

/** For screens with their own buttons: returns an `edit(uri)` function that shows the editor, then calls [onFile]. */
@Composable
fun rememberImageEditor(onFile: (Uri) -> Unit): (Uri) -> Unit {
    var editing by remember { mutableStateOf<Uri?>(null) }
    editing?.let { u -> ImageEditor(u, onDone = { editing = null; onFile(it) }, onCancel = { editing = null }) }
    return { editing = it }
}
