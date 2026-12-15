package com.nmconnect.shots

import android.app.Application
import androidx.compose.ui.test.hasClickAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onFirst
import androidx.compose.ui.test.onLast
import androidx.compose.ui.test.performTouchInput
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollToNode
import androidx.compose.ui.test.hasScrollAction
import com.github.takahirom.roborazzi.captureRoboImage
import com.nmconnect.NMConnectApp
import com.nmconnect.data.DemoRepository
import com.nmconnect.ui.AppViewModel
import com.nmconnect.ui.common.NMTheme
import com.nmconnect.ui.staff.StaffApp
import kotlinx.coroutines.runBlocking
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

/** Starts only what the staff screens need, with the demo data (no Firebase, no background work). */
class ShotApp : Application() {
    override fun onCreate() {
        super.onCreate()
        com.nmconnect.ui.common.ThemeSettings.init(this)
        com.nmconnect.ui.common.PrivacySettings.init(this)
        com.nmconnect.ui.common.SecuritySettings.init(this)
        NMConnectApp.repository = DemoRepository()
    }
}

/**
 * Pictures of the staff app screens on a 360 dp wide phone, so the layout can be checked without a phone.
 * Not part of the normal unit tests: CI runs it in its own job and uploads app/build/staff-screens/ as an artifact.
 */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(application = ShotApp::class, sdk = [32], qualifiers = "w360dp-h1500dp-xhdpi")
class StaffScreensShots {
    @get:Rule val rule = createComposeRule()

    @Before fun signIn() {
        runBlocking { NMConnectApp.repository.signIn("staff@demo", "demo") }
        rule.setContent { NMTheme { StaffApp(AppViewModel()) } }
        rule.waitForIdle()
    }

    private fun shot(name: String) {
        rule.waitForIdle()
        rule.onRoot().captureRoboImage("build/staff-screens/$name.png")
    }

    private fun tap(text: String) {
        rule.onAllNodes(hasText(text, substring = false) and hasClickAction(), useUnmergedTree = false).onFirst().performClick()
        rule.waitForIdle()
    }

    /** Taps a tab or tile by its label (tabs and tiles merge their text into the clickable node). */
    private fun open(label: String) {
        rule.onAllNodes(hasText(label) and hasClickAction()).onFirst().performClick()
        rule.waitForIdle()
    }

    private fun tryTap(text: String) = runCatching { rule.onAllNodes(hasText(text, substring = true) and hasClickAction()).onFirst().performClick(); rule.waitForIdle() }

    @Test fun home() = shot("01-home")

    @Test fun dayList() { open("Day list"); shot("02-day-list") }

    @Test fun dayListKeyOpen() {
        open("Day list")
        tryTap("Key to symbols")
        shot("03-day-list-key-open")
    }

    @Test fun requests() { open("Requests"); shot("04-requests") }

    @Test fun requestsLower() {
        open("Requests")
        runCatching { rule.onAllNodes(hasScrollAction()).onFirst().performScrollToNode(hasText("OPD requests", substring = true)) }
        shot("05-requests-opd-and-changes")
    }

    @Test fun patients() { open("Patients"); shot("06-patients") }

    @Test fun planning() { open("Planning"); shot("07-planning") }

    @Test fun planningSuggestions() {
        open("Planning")
        runCatching { rule.onAllNodes(hasScrollAction()).onFirst().performScrollToNode(hasText("Suggested FDG dates", substring = true)) }
        shot("08-planning-fdg-suggestions")
    }

    @Test fun reports() { open("Reports"); shot("09-reports") }

    @Test fun followUps() { open("Follow-ups"); tryTap("Open"); shot("10-follow-ups") }

    @Test fun teleconsult() { open("Teleconsult"); shot("11-teleconsult") }

    @Test fun therapy() { open("Therapy"); shot("12-therapy") }

    @Test fun manage() { open("Manage"); shot("13-manage") }

    @Test fun teamBoard() { open("Team board"); shot("14-team-board") }

    @Test fun staffRoles() { open("Manage"); runCatching { rule.onAllNodes(hasScrollAction()).onFirst().performScrollToNode(hasText("Staff & roles")) }; tap("Staff & roles"); shot("15-staff-and-roles") }

    @Test fun statistics() { open("Statistics"); tryTap("This year"); shot("16-statistics") }

    @Test fun storage() { open("Manage"); runCatching { rule.onAllNodes(hasScrollAction()).onFirst().performScrollToNode(hasText("Storage & archive")) }; open("Storage & archive"); shot("17-storage") }

    /** Hold a waiting patient's line, drag it onto a day (picture while dragging), let go (picture of the plan dialog). */
    @Test fun planningDragDrop() {
        open("Planning")
        val today = java.time.LocalDate.now()
        val target = if (today.dayOfMonth < today.lengthOfMonth()) today.lengthOfMonth() else today.dayOfMonth
        runCatching {
            val line = rule.onAllNodes(hasText("⠿", substring = true) and hasClickAction()).onFirst()
            val from = line.fetchSemanticsNode().boundsInRoot
            val day = rule.onAllNodes(hasText("$target") and hasClickAction()).onLast().fetchSemanticsNode().boundsInRoot.center
            line.performTouchInput {
                down(center)
                advanceEventTime(1_000)
                moveTo(Offset(center.x, center.y + 40f))
                moveTo(day - from.topLeft)
            }
        }
        shot("19-planning-dragging")
        runCatching { rule.onAllNodes(hasText("⠿", substring = true) and hasClickAction()).onFirst().performTouchInput { up() } }
        shot("20-planning-dropped")
    }

    @Test fun addPatient() { open("Patients"); tap("+ Add patient"); shot("18-add-patient") }
}
