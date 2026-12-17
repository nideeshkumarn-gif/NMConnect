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
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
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

    /**
     * Where the page lies in the photo (fractions 0..1), for placing the crop lines; the whole photo less a thin
     * border when no clear page is found.
     */
    fun findPage(bmp: Bitmap): Rect {
        val whole = Rect(0.02f, 0.02f, 0.98f, 0.98f)
        return runCatching {
            val scale = com.nmconnect.data.PageEdges.WORK_SIZE.toFloat() / maxOf(bmp.width, bmp.height)
            val w = (bmp.width * scale).toInt().coerceAtLeast(8)
            val h = (bmp.height * scale).toInt().coerceAtLeast(8)
            val small = Bitmap.createScaledBitmap(bmp, w, h, true)
            val px = IntArray(w * h)
            small.getPixels(px, 0, w, 0, 0, w, h)
            if (small !== bmp) small.recycle()
            com.nmconnect.data.PageEdges.find(com.nmconnect.data.PageEdges.grey(px), w, h)
                ?.let { Rect(it[0], it[1], it[2], it[3]) } ?: whole
        }.getOrDefault(whole)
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
            crop = withContext(Dispatchers.Default) { Pictures.findPage(b) }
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
                Text("The lines are placed on the page's edges. Drag a corner or a side to adjust.", color = Color(0xFFBBBBBB), style = MaterialTheme.typography.bodySmall)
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
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    TextButton(onClick = {
                        bitmap?.let { b -> scope.launch { crop = withContext(Dispatchers.Default) { Pictures.findPage(b) } } }
                    }, enabled = bitmap != null) { Text("Find the page") }
                    TextButton(onClick = { crop = Rect(0f, 0f, 1f, 1f) }, enabled = bitmap != null) { Text("Whole photo") }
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

/** Which part of the crop box a finger holds. */
private enum class Grip { TOP_LEFT, TOP, TOP_RIGHT, RIGHT, BOTTOM_RIGHT, BOTTOM, BOTTOM_LEFT, LEFT, MOVE }

/** The crop box after [grip] moved by [dx], [dy] (fractions) from where it was at the start of the drag. */
private fun dragged(start: Rect, grip: Grip, dx: Float, dy: Float): Rect {
    val min = 0.08f
    var l = start.left; var t = start.top; var r = start.right; var b = start.bottom
    if (grip == Grip.MOVE) {
        val mx = dx.coerceIn(-l, 1f - r)
        val my = dy.coerceIn(-t, 1f - b)
        return start.translate(mx, my)
    }
    if (grip == Grip.TOP_LEFT || grip == Grip.LEFT || grip == Grip.BOTTOM_LEFT) l = (l + dx).coerceIn(0f, r - min)
    if (grip == Grip.TOP_RIGHT || grip == Grip.RIGHT || grip == Grip.BOTTOM_RIGHT) r = (r + dx).coerceIn(l + min, 1f)
    if (grip == Grip.TOP_LEFT || grip == Grip.TOP || grip == Grip.TOP_RIGHT) t = (t + dy).coerceIn(0f, b - min)
    if (grip == Grip.BOTTOM_LEFT || grip == Grip.BOTTOM || grip == Grip.BOTTOM_RIGHT) b = (b + dy).coerceIn(t + min, 1f)
    return Rect(l, t, r, b)
}

/**
 * The photo with the crop box over it. The box follows the finger exactly: it moves from the first touch (no dead
 * zone), each move is worked out from where the drag started (so it never drifts), and only the drawing is redone
 * while dragging, not the whole screen. Corners, the middle of each side, and the inside (to move the box) can be held.
 */
@Composable
private fun CropArea(bmp: Bitmap, matrix: FloatArray?, crop: Rect, onCrop: (Rect) -> Unit) {
    val image = remember(bmp) { bmp.asImageBitmap() }
    val reach = with(LocalDensity.current) { 32.dp.toPx() }
    // The box while a finger is on it; given back to the screen when the finger lifts.
    val box = remember { mutableStateOf(crop) }
    var dragging by remember { mutableStateOf(false) }
    // Rotate, Find the page and Whole photo change the box from outside.
    LaunchedEffect(crop) { if (!dragging) box.value = crop }
    val report by rememberUpdatedState(onCrop)
    BoxWithConstraints(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
        val ratio = bmp.width.toFloat() / bmp.height
        val boxRatio = constraints.maxWidth.toFloat() / constraints.maxHeight
        val (w, h) = if (ratio > boxRatio) maxWidth to maxWidth / ratio else maxHeight * ratio to maxHeight
        Box(Modifier.size(w, h)) {
            Image(
                image, null, Modifier.fillMaxSize(), contentScale = ContentScale.FillBounds,
                colorFilter = matrix?.let { ColorFilter.colorMatrix(androidx.compose.ui.graphics.ColorMatrix(it)) },
            )
            ComposeCanvas(
                Modifier.fillMaxSize().pointerInput(bmp) {
                    awaitEachGesture {
                        val down = awaitFirstDown(requireUnconsumed = false)
                        val start = box.value
                        val sw = size.width.toFloat()
                        val sh = size.height.toFloat()
                        val p = down.position
                        val l = start.left * sw; val t = start.top * sh; val r = start.right * sw; val b = start.bottom * sh
                        val points = listOf(
                            Grip.TOP_LEFT to Offset(l, t), Grip.TOP to Offset((l + r) / 2, t), Grip.TOP_RIGHT to Offset(r, t),
                            Grip.RIGHT to Offset(r, (t + b) / 2), Grip.BOTTOM_RIGHT to Offset(r, b), Grip.BOTTOM to Offset((l + r) / 2, b),
                            Grip.BOTTOM_LEFT to Offset(l, b), Grip.LEFT to Offset(l, (t + b) / 2),
                        )
                        val nearest = points.minBy { (it.second - p).getDistance() }
                        val grip = when {
                            (nearest.second - p).getDistance() < reach * 1.6f -> nearest.first
                            // Near a side but away from its middle: that side.
                            p.y in t..b && kotlin.math.abs(p.x - l) < reach -> Grip.LEFT
                            p.y in t..b && kotlin.math.abs(p.x - r) < reach -> Grip.RIGHT
                            p.x in l..r && kotlin.math.abs(p.y - t) < reach -> Grip.TOP
                            p.x in l..r && kotlin.math.abs(p.y - b) < reach -> Grip.BOTTOM
                            p.x in l..r && p.y in t..b -> Grip.MOVE
                            else -> nearest.first
                        }
                        down.consume()
                        dragging = true
                        try {
                            while (true) {
                                val event = awaitPointerEvent()
                                val change = event.changes.firstOrNull { it.id == down.id } ?: break
                                if (!change.pressed) break
                                val d = change.position - p
                                box.value = dragged(start, grip, d.x / sw, d.y / sh)
                                change.consume()
                            }
                        } finally {
                            dragging = false
                            report(box.value)
                        }
                    }
                },
            ) {
                val c = box.value
                val r = Rect(c.left * size.width, c.top * size.height, c.right * size.width, c.bottom * size.height)
                val shade = Color.Black.copy(alpha = 0.55f)
                drawRect(shade, Offset.Zero, Size(size.width, r.top))
                drawRect(shade, Offset(0f, r.bottom), Size(size.width, size.height - r.bottom))
                drawRect(shade, Offset(0f, r.top), Size(r.left, r.height))
                drawRect(shade, Offset(r.right, r.top), Size(size.width - r.right, r.height))
                if (dragging) {
                    // Thirds, to help line up the writing while adjusting.
                    val faint = Color.White.copy(alpha = 0.35f)
                    for (i in 1..2) {
                        val x = r.left + r.width * i / 3
                        val y = r.top + r.height * i / 3
                        drawLine(faint, Offset(x, r.top), Offset(x, r.bottom), 1.dp.toPx())
                        drawLine(faint, Offset(r.left, y), Offset(r.right, y), 1.dp.toPx())
                    }
                }
                drawRect(Color.White, r.topLeft, r.size, style = Stroke(2.dp.toPx()))
                // Corner brackets and side bars, large enough to see under a finger.
                val arm = minOf(22.dp.toPx(), r.width / 3, r.height / 3)
                val thick = 4.dp.toPx()
                val accent = Color(0xFF7FD1FF)
                fun bracket(corner: Offset, sx: Float, sy: Float) {
                    drawLine(accent, corner, Offset(corner.x + sx * arm, corner.y), thick, cap = androidx.compose.ui.graphics.StrokeCap.Round)
                    drawLine(accent, corner, Offset(corner.x, corner.y + sy * arm), thick, cap = androidx.compose.ui.graphics.StrokeCap.Round)
                }
                bracket(r.topLeft, 1f, 1f)
                bracket(r.topRight, -1f, 1f)
                bracket(r.bottomRight, -1f, -1f)
                bracket(r.bottomLeft, 1f, -1f)
                val bar = minOf(18.dp.toPx(), r.width / 4, r.height / 4)
                val cx = r.center.x
                val cy = r.center.y
                val cap = androidx.compose.ui.graphics.StrokeCap.Round
                drawLine(accent, Offset(cx - bar, r.top), Offset(cx + bar, r.top), thick, cap = cap)
                drawLine(accent, Offset(cx - bar, r.bottom), Offset(cx + bar, r.bottom), thick, cap = cap)
                drawLine(accent, Offset(r.left, cy - bar), Offset(r.left, cy + bar), thick, cap = cap)
                drawLine(accent, Offset(r.right, cy - bar), Offset(r.right, cy + bar), thick, cap = cap)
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
