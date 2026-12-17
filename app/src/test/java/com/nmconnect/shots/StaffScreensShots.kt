package com.nmconnect.shots

import android.app.Application
import androidx.compose.ui.test.hasClickAction
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.getOrNull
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
import com.github.takahirom.roborazzi.captureScreenRoboImage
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

/** An ordinary phone screen, for pictures where height matters (the drag calendar panel). */
private const val PHONE = "w360dp-h740dp-xhdpi"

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

    /**
     * Hold a waiting patient's line, drag it onto a day (picture while dragging), let go (picture of the plan dialog).
     * Taken at an ordinary phone height (360 x 740 dp): the calendar panel must show the whole month there.
     */
    @Config(qualifiers = PHONE)
    @Test fun planningDragDrop() {
        open("Planning")
        val today = java.time.LocalDate.now()
        val target = if (today.dayOfMonth < today.lengthOfMonth()) today.lengthOfMonth() else today.dayOfMonth
        val root = rule.onRoot()
        runCatching {
            val from = rule.onAllNodes(hasText("⠿", substring = true) and hasClickAction()).onFirst().fetchSemanticsNode().boundsInRoot.center
            root.performTouchInput { down(from); advanceEventTime(1_000); moveTo(Offset(from.x, from.y + 60f)) }
            rule.waitForIdle() // the calendar panel opens at the bottom
            shot("19a-planning-drag-started")
            // The panel is drawn after the list, so its days come last.
            val day = rule.onAllNodes(hasText("$target") and hasClickAction()).onLast().fetchSemanticsNode().boundsInRoot.center
            root.performTouchInput { moveTo(Offset(day.x, day.y - 30f)); moveTo(day) }
        }
        shot("19-planning-dragging")
        runCatching { root.performTouchInput { up() } }
        shot("20-planning-dropped")
        tryTap("Plan and notify")
        shot("21-planning-undo")
    }

    /** While dragging, resting on › turns the panel to next month. */
    @Config(qualifiers = PHONE)
    @Test fun planningDragNextMonth() {
        open("Planning")
        val root = rule.onRoot()
        runCatching {
            val from = rule.onAllNodes(hasText("⠿", substring = true) and hasClickAction()).onFirst().fetchSemanticsNode().boundsInRoot.center
            root.performTouchInput { down(from); advanceEventTime(1_000); moveTo(Offset(from.x, from.y + 60f)) }
            rule.waitForIdle()
            val next = rule.onAllNodes(androidx.compose.ui.test.hasContentDescription("Next month (rest here)")).onFirst().fetchSemanticsNode().boundsInRoot.center
            rule.mainClock.autoAdvance = false
            root.performTouchInput { moveTo(next) }
            rule.mainClock.advanceTimeBy(800)
            val mid = rule.onAllNodes(hasText("15") and hasClickAction()).onLast().fetchSemanticsNode().boundsInRoot.center
            root.performTouchInput { moveTo(mid) }
            rule.mainClock.advanceTimeBy(100)
        }
        rule.onRoot().captureRoboImage("build/staff-screens/26-planning-drag-next-month.png")
        runCatching { root.performTouchInput { up() } }
        rule.mainClock.autoAdvance = true
    }

    /** A planned patient's line opened under a calendar day: Time, Move day, Unplan, Requisition... each on one line. */
    @Test fun planningRowOpen() {
        open("Planning")
        val booked = SemanticsMatcher("booked day") { n ->
            n.config.getOrNull(SemanticsProperties.Text)?.any { Regex("^[1-9]\\d*/\\d+$").matches(it.text) } == true
        }
        val time = SemanticsMatcher("planned line") { n ->
            n.config.getOrNull(SemanticsProperties.Text)?.any { Regex("^\\d{1,2}:\\d{2}[\\s\\u202f]?[AaPp][Mm]$").matches(it.text) } == true
        }
        runCatching {
            val list = rule.onAllNodes(hasScrollAction()).onFirst()
            list.performScrollToNode(booked and hasClickAction())
            rule.onAllNodes(booked and hasClickAction()).onFirst().performClick(); rule.waitForIdle()
            list.performScrollToNode(time and hasClickAction())
            rule.onAllNodes(time and hasClickAction()).onFirst().performClick(); rule.waitForIdle()
            list.performScrollToNode(hasText("Unplan") and hasClickAction())
        }
        shot("21-planning-row-open")
    }

    /** Every window on screen, dialogs included (onRoot() sees only one). */
    @OptIn(com.github.takahirom.roborazzi.ExperimentalRoborazziApi::class)
    private fun screen(name: String) {
        rule.waitForIdle()
        runCatching { captureScreenRoboImage("build/staff-screens/$name.png") }.onFailure { println("screen $name: $it") }
    }

    /** "Give a date" opens a window with the date (picked or typed), the usual times and "Other time…". */
    @Test fun planningGiveADate() {
        open("Planning")
        runCatching {
            rule.onAllNodes(hasText("⠿", substring = true) and hasClickAction()).onFirst().performClick(); rule.waitForIdle()
            tap("Give a date")
        }
        screen("22-give-a-date")
        runCatching { tap("Date") }
        screen("23-give-a-date-picker")
        runCatching { rule.onAllNodes(hasText("Cancel") and hasClickAction()).onLast().performClick(); rule.waitForIdle() }
        runCatching { tap("Other time…") }
        screen("24-other-time")
    }

    /** A planned patient held in a calendar day's list and dragged onto another day, as on the web (phone height). */
    @Config(qualifiers = PHONE)
    @Test fun planningDragFromDay() {
        open("Planning")
        val booked = SemanticsMatcher("booked day") { n ->
            n.config.getOrNull(SemanticsProperties.Text)?.any { Regex("^[1-9]\\d*/\\d+$").matches(it.text) } == true
        }
        val root = rule.onRoot()
        runCatching {
            val list = rule.onAllNodes(hasScrollAction()).onFirst()
            list.performScrollToNode(booked and hasClickAction())
            rule.onAllNodes(booked and hasClickAction()).onFirst().performClick(); rule.waitForIdle()
            list.performScrollToNode(hasText("Hold a line (⠿) and drag it onto another day", substring = true))
            val from = rule.onAllNodes(hasText("⠿", substring = true) and hasClickAction()).onLast().fetchSemanticsNode().boundsInRoot.center
            root.performTouchInput { down(from); advanceEventTime(1_000); moveTo(Offset(from.x, from.y - 120f)) }
            rule.waitForIdle()
        }
        shot("25-planning-drag-from-day")
        runCatching { root.performTouchInput { up() } }
    }

    @Test fun addPatient() { open("Patients"); tap("+ Add patient"); shot("18-add-patient") }

    /** A waiting scan with no form (e.g. added on the web): "Add requisition" opens its details at the form section. */
    @Test fun addRequisition() {
        open("Planning")
        runCatching {
            val lines = rule.onAllNodes(hasText("⠿", substring = true) and hasClickAction()).fetchSemanticsNodes().size
            for (i in 0 until lines) {
                rule.onAllNodes(hasText("⠿", substring = true) and hasClickAction())[i].performClick(); rule.waitForIdle()
                if (rule.onAllNodes(hasText("Add requisition") and hasClickAction()).fetchSemanticsNodes().isNotEmpty()) break
            }
            tap("Add requisition")
            rule.onAllNodes(hasScrollAction()).onFirst().performScrollToNode(hasText("No requisition form yet."))
        }.onFailure { println("addRequisition: $it") }
        shot("27-add-requisition")
    }
}
