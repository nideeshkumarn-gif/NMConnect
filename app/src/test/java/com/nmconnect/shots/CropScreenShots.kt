package com.nmconnect.shots

import android.net.Uri
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onRoot
import com.github.takahirom.roborazzi.captureRoboImage
import com.nmconnect.ui.common.EditRequest
import com.nmconnect.ui.common.ImageEditorHost
import com.nmconnect.ui.common.ImageEditorState
import com.nmconnect.ui.common.NMTheme
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

/** The Crop and adjust screen on an ordinary-height phone: Cancel and Done must sit clear of the bottom edge. */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(application = ShotApp::class, sdk = [32], qualifiers = "w360dp-h780dp-xhdpi")
class CropScreenShots {
    @get:Rule val rule = createComposeRule()

    @Test fun cropAndAdjust() {
        ImageEditorState.request = EditRequest(Uri.parse("content://missing/picture.jpg"), {}, {})
        rule.setContent { NMTheme { ImageEditorHost() } }
        rule.waitForIdle()
        rule.onRoot().captureRoboImage("build/staff-screens/21-crop-and-adjust.png")
        ImageEditorState.request = null
    }
}
