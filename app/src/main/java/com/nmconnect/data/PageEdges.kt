package com.nmconnect.data

/**
 * Finds where a sheet of paper lies in a photo, so the crop lines can start at the page's edges.
 *
 * Works on a small grey picture ([lum], one 0..255 value per pixel, [w] x [h], row by row). The page is usually the
 * largest bright area: the picture is split into bright and dark with Otsu's method, thin bright links to a light
 * table are cut by one step of erosion, and the bounding box of the largest bright patch is the page.
 * Returns left, top, right, bottom as fractions 0..1, or null when no clear page is found (then the whole photo,
 * less a thin border, is a better start).
 */
object PageEdges {
    /** Around this many pixels across is plenty to find a page; the caller shrinks the photo first. */
    const val WORK_SIZE = 160

    fun find(lum: IntArray, w: Int, h: Int): FloatArray? {
        if (w < 8 || h < 8 || lum.size < w * h) return null
        val t = otsu(lum, w * h)
        var bright = BooleanArray(w * h) { lum[it] > t }
        bright = erode(bright, w, h)
        val (count, box) = largestPatch(bright, w, h) ?: return null
        // Too small to be the page (a label, a window): no clear page.
        if (count < w * h * 0.12) return null
        // Grow back the pixel lost to erosion, plus one more so the line sits just outside the paper.
        val left = (box[0] - 2).coerceAtLeast(0)
        val top = (box[1] - 2).coerceAtLeast(0)
        val right = (box[2] + 3).coerceAtMost(w)
        val bottom = (box[3] + 3).coerceAtMost(h)
        val out = floatArrayOf(left.toFloat() / w, top.toFloat() / h, right.toFloat() / w, bottom.toFloat() / h)
        // A patch that covers nearly everything means the page fills the photo (or the table is as light as the
        // paper): keep the whole photo with a thin border.
        if (out[2] - out[0] > 0.97f && out[3] - out[1] > 0.97f) return null
        if (out[2] - out[0] < 0.2f || out[3] - out[1] < 0.2f) return null
        return out
    }

    /** Shrinks ARGB pixels ([argb], [w] x [h]) to grey values, one per pixel. */
    fun grey(argb: IntArray): IntArray = IntArray(argb.size) {
        val c = argb[it]
        (((c shr 16) and 0xFF) * 299 + ((c shr 8) and 0xFF) * 587 + (c and 0xFF) * 114) / 1000
    }

    internal fun otsu(lum: IntArray, n: Int): Int {
        val hist = IntArray(256)
        for (i in 0 until n) hist[lum[i].coerceIn(0, 255)]++
        var sum = 0.0
        for (i in 0..255) sum += i.toDouble() * hist[i]
        var sumB = 0.0
        var wB = 0
        var best = 0.0
        var threshold = 127
        for (i in 0..255) {
            wB += hist[i]
            if (wB == 0) continue
            val wF = n - wB
            if (wF == 0) break
            sumB += i.toDouble() * hist[i]
            val mB = sumB / wB
            val mF = (sum - sumB) / wF
            val between = wB.toDouble() * wF * (mB - mF) * (mB - mF)
            if (between > best) { best = between; threshold = i }
        }
        return threshold
    }

    private fun erode(m: BooleanArray, w: Int, h: Int): BooleanArray = BooleanArray(m.size) { i ->
        val x = i % w
        val y = i / w
        m[i] && (x == 0 || m[i - 1]) && (x == w - 1 || m[i + 1]) && (y == 0 || m[i - w]) && (y == h - 1 || m[i + w])
    }

    /** Pixel count and bounding box (left, top, right exclusive, bottom exclusive) of the largest 4-connected patch. */
    private fun largestPatch(m: BooleanArray, w: Int, h: Int): Pair<Int, IntArray>? {
        val seen = BooleanArray(m.size)
        val stack = IntArray(m.size)
        var bestCount = 0
        var bestBox: IntArray? = null
        for (start in m.indices) {
            if (!m[start] || seen[start]) continue
            var sp = 0
            stack[sp++] = start
            seen[start] = true
            var count = 0
            var l = w; var t = h; var r = 0; var b = 0
            while (sp > 0) {
                val i = stack[--sp]
                count++
                val x = i % w
                val y = i / w
                if (x < l) l = x
                if (x + 1 > r) r = x + 1
                if (y < t) t = y
                if (y + 1 > b) b = y + 1
                if (x > 0 && m[i - 1] && !seen[i - 1]) { seen[i - 1] = true; stack[sp++] = i - 1 }
                if (x < w - 1 && m[i + 1] && !seen[i + 1]) { seen[i + 1] = true; stack[sp++] = i + 1 }
                if (y > 0 && m[i - w] && !seen[i - w]) { seen[i - w] = true; stack[sp++] = i - w }
                if (y < h - 1 && m[i + w] && !seen[i + w]) { seen[i + w] = true; stack[sp++] = i + w }
            }
            if (count > bestCount) { bestCount = count; bestBox = intArrayOf(l, t, r, b) }
        }
        return bestBox?.let { bestCount to it }
    }
}
