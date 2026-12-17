package com.nmconnect.data

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.random.Random

class PageEdgesTest {
    /** A dark table with a white page from (l, t) to (r, b), some grey "writing" on the page and a little noise. */
    private fun photo(w: Int, h: Int, l: Int, t: Int, r: Int, b: Int, table: Int = 60, paper: Int = 225): IntArray {
        val rnd = Random(7)
        return IntArray(w * h) { i ->
            val x = i % w
            val y = i / w
            val onPage = x in l until r && y in t until b
            val writing = onPage && y % 9 == 0 && x in (l + 6) until (r - 6)
            val base = when { writing -> 90; onPage -> paper; else -> table }
            (base + rnd.nextInt(-12, 13)).coerceIn(0, 255)
        }
    }

    @Test fun findsThePageOnADarkTable() {
        val w = 160; val h = 200
        val box = PageEdges.find(photo(w, h, 30, 25, 130, 180), w, h)
        assertNotNull(box)
        box!!
        assertEquals(30f / w, box[0], 0.03f)
        assertEquals(25f / h, box[1], 0.03f)
        assertEquals(130f / w, box[2], 0.03f)
        assertEquals(180f / h, box[3], 0.03f)
        // The line sits on or just outside the paper, never inside it.
        assertTrue(box[0] <= 30f / w && box[2] >= 130f / w)
    }

    @Test fun pageFillingThePhotoKeepsTheWholePhoto() {
        val w = 160; val h = 200
        assertNull(PageEdges.find(photo(w, h, 0, 0, w, h), w, h))
    }

    @Test fun noClearPageGivesNull() {
        val w = 160; val h = 200
        // A small bright label only.
        assertNull(PageEdges.find(photo(w, h, 70, 90, 90, 110), w, h))
        // Flat grey.
        assertNull(PageEdges.find(IntArray(w * h) { 128 }, w, h))
        assertNull(PageEdges.find(IntArray(4), 2, 2))
    }

    @Test fun greyFromColour() {
        assertEquals(255, PageEdges.grey(intArrayOf(0xFFFFFFFF.toInt()))[0])
        assertEquals(0, PageEdges.grey(intArrayOf(0xFF000000.toInt()))[0])
    }
}
