package com.nmconnect.reminders

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.NetworkType
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import com.nmconnect.MainActivity
import com.nmconnect.NMConnectApp
import com.nmconnect.R
import com.nmconnect.data.Appointment
import com.nmconnect.data.AppointmentStatus
import com.nmconnect.data.Dates
import com.nmconnect.data.Messages
import com.nmconnect.data.Role
import com.nmconnect.data.isHolidayMessage
import com.nmconnect.data.isOpenAgainMessage
import com.nmconnect.data.withoutRemovedHolidays
import kotlinx.coroutines.flow.filterNotNull
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.withTimeoutOrNull
import java.time.temporal.ChronoUnit
import java.util.concurrent.TimeUnit

/**
 * Phone notifications for patients, worked out on the phone itself (the free Firebase plan has no
 * server functions). Every couple of hours, and whenever the app opens, we read the patient's own
 * visits and post:
 *  - 2 days before: please confirm or reschedule
 *  - 1 day before: see you tomorrow
 *  - when a visit is planned, the scan is done, the report is ready, or a visit is cancelled.
 *  - when a holiday is added, or removed again.
 */
object Reminders {
    private const val CHANNEL = "visits"
    private const val WORK = "nmconnect-reminders"

    fun schedule(context: Context) {
        val request = PeriodicWorkRequestBuilder<ReminderWorker>(2, TimeUnit.HOURS)
            .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
            .build()
        WorkManager.getInstance(context).enqueueUniquePeriodicWork(WORK, ExistingPeriodicWorkPolicy.KEEP, request)
    }

    suspend fun check(context: Context) {
        val repo = NMConnectApp.repository
        val user = withTimeoutOrNull(15_000) { repo.currentUser.filterNotNull().first() } ?: return
        val prefs = context.getSharedPreferences("reminders_${user.uid}", Context.MODE_PRIVATE)
        val sent = prefs.getStringSet("sent", emptySet())!!.toMutableSet()
        val firstRun = !prefs.getBoolean("started", false)
        val editor = prefs.edit()

        // New teleconsultation messages from the other side (patients and doctors).
        runCatching { repo.consultsOnce(user) }.getOrNull()?.forEach { c ->
            val key = "consult_${c.id}"
            val seen = prefs.getLong(key, 0L)
            if (c.lastMessageAt > seen) {
                editor.putLong(key, c.lastMessageAt)
                if (!firstRun && c.isOpen && c.lastMessageBy.isNotBlank() && c.lastMessageBy != user.uid) {
                    val title = if (user.role == Role.STAFF) "${c.patientName} sent a message" else "${c.doctorName} replied"
                    post(context, key.hashCode(), title, c.lastMessagePreview.ifBlank { "Tap to read your teleconsultation." })
                }
            }
        }
        if (user.role == Role.STAFF) runCatching { staffNews(context, user, prefs, editor, firstRun) }
        if (user.role == Role.STAFF) runCatching { patientQuestions(context, prefs, editor, firstRun) }
        if (user.role != Role.PATIENT) {
            editor.putBoolean("started", true).apply()
            return
        }
        // A freed scan time offered to this patient (staff side writes it as a notification).
        runCatching {
            val news = withTimeoutOrNull(15_000) { repo.notifications(user).first() }.orEmpty()
            news.filter { !it.read && it.title == Messages.slotOpenedTitle() && System.currentTimeMillis() - it.createdAt < 86_400_000L }
                .forEach { n -> if (sent.add("slot_${n.id}")) post(context, ("slot_" + n.id).hashCode(), n.title, n.body) }
        }
        // A holiday added, or removed ("open after all"): tell the patient once, while the news is recent.
        runCatching {
            val news = withTimeoutOrNull(15_000) { repo.notifications(user).first() }.orEmpty()
            val holidays = withTimeoutOrNull(15_000) { repo.holidays().first() } ?: return@runCatching
            news.withoutRemovedHolidays(holidays)
                .filter { it.isHolidayMessage || it.isOpenAgainMessage }
                .forEach { n ->
                    val recent = System.currentTimeMillis() - n.createdAt < 3 * 86_400_000L
                    if (sent.add("hol_${n.id}") && recent && !firstRun) post(context, ("hol_" + n.id).hashCode(), n.title, n.body)
                }
        }
        // A notice from the department to every patient, or a staff reply to the patient's question.
        runCatching {
            val news = withTimeoutOrNull(15_000) { repo.notifications(user).first() }.orEmpty()
            news.filter { !it.read && (it.link.startsWith("notice/") || it.link.startsWith("enquiry/")) && System.currentTimeMillis() - it.createdAt < 3 * 86_400_000L }
                .forEach { n -> if (sent.add("desk_${n.id}") && !firstRun) post(context, ("desk_" + n.id).hashCode(), n.title, n.body) }
        }
        val appts = runCatching { repo.appointmentsOnce(user) }.getOrNull() ?: run { editor.apply(); return }
        val today = Dates.today()
        for (a in appts) {
            // Status changes since we last looked (not on the very first run, to avoid old news).
            val key = "status_${a.id}"
            val stamp = "${a.status.name}@${a.dateTime}"
            val before = prefs.getString(key, null)
            if (before != stamp) {
                editor.putString(key, stamp)
                if (!firstRun && (before != null || a.status == AppointmentStatus.CONFIRMED)) statusNews(a)?.let { (t, b) -> post(context, a.id.hashCode() * 31 + a.status.ordinal, t, b) }
            }
            if (!a.isActive || !a.isPlanned || a.dateTime < System.currentTimeMillis()) continue
            val days = ChronoUnit.DAYS.between(today, Dates.toLocalDate(a.dateTime))
            if (days == 2L && a.patientConfirmedAt == 0L) {
                val k = "d2_${a.id}_${a.dateTime}"
                if (sent.add(k)) Messages.reminder2Days(a).let { (t, b) -> post(context, k.hashCode(), t, b) }
            }
            if (days == 1L) {
                val k = "d1_${a.id}_${a.dateTime}"
                if (sent.add(k)) Messages.reminder1Day(a).let { (t, b) -> post(context, k.hashCode(), t, b) }
            }
        }
        editor.putStringSet("sent", sent.toList().takeLast(200).toSet()).putBoolean("started", true).apply()
    }

    /**
     * Staff: a colleague tagged you (notes, board posts, comments), or someone put up a new
     * announcement or question on the team board.
     */
    private suspend fun staffNews(
        context: Context, user: com.nmconnect.data.UserProfile,
        prefs: android.content.SharedPreferences, editor: android.content.SharedPreferences.Editor, firstRun: Boolean,
    ) {
        val repo = NMConnectApp.repository
        val tagSeen = prefs.getLong("team_tag_seen", 0L)
        val tags = withTimeoutOrNull(15_000) { repo.notifications(user).first() }.orEmpty()
            .filter { it.userId == user.uid && it.link.isNotBlank() && !it.read && it.createdAt > tagSeen }
        tags.forEach { n -> if (!firstRun) post(context, ("tag_" + n.id).hashCode(), n.title, n.body) }
        val newestTag = tags.maxOfOrNull { it.createdAt } ?: 0L
        editor.putLong("team_tag_seen", maxOf(tagSeen, newestTag, if (firstRun) System.currentTimeMillis() else 0L))

        val postSeen = prefs.getLong("team_post_seen", 0L)
        val posts = withTimeoutOrNull(15_000) { com.nmconnect.data.TeamStore.instance.posts().first() }.orEmpty()
            .filter { it.createdAt > postSeen && it.authorUid != user.uid }
        posts.forEach { p ->
            // Skip if the tag notification above already covered this post.
            if (!firstRun && tags.none { it.link == com.nmconnect.data.TeamStore.postLink(p.id) }) {
                val title = if (p.kind == com.nmconnect.data.PostKind.QUESTION) "${p.authorName} asked the team" else "Announcement from ${p.authorName}"
                post(context, ("post_" + p.id).hashCode(), title, p.text)
            }
        }
        val newestPost = posts.maxOfOrNull { it.createdAt } ?: 0L
        editor.putLong("team_post_seen", maxOf(postSeen, newestPost, if (firstRun) System.currentTimeMillis() else 0L))
    }

    /** Staff: a patient asked the department a question, or wrote again in one (any staff member can answer). */
    private suspend fun patientQuestions(
        context: Context, prefs: android.content.SharedPreferences, editor: android.content.SharedPreferences.Editor, firstRun: Boolean,
    ) {
        val seen = prefs.getLong("desk_seen", 0L)
        val waiting = withTimeoutOrNull(15_000) { com.nmconnect.data.DeskStore.instance.allEnquiries().first() }.orEmpty()
            .filter { it.status == com.nmconnect.data.EnquiryStatus.OPEN && it.lastMessageAt > seen }
        if (!firstRun) waiting.forEach { e ->
            post(context, ("desk_" + e.id).hashCode(), "${e.patientName.ifBlank { "A patient" }} asked a question", e.lastPreview.ifBlank { e.text })
        }
        val newest = waiting.maxOfOrNull { it.lastMessageAt } ?: 0L
        editor.putLong("desk_seen", maxOf(seen, newest, if (firstRun) System.currentTimeMillis() else 0L))
    }

    private fun statusNews(a: Appointment): Pair<String, String>? = when (a.status) {
        AppointmentStatus.CONFIRMED, AppointmentStatus.COMPLETED, AppointmentStatus.REPORT_READY, AppointmentStatus.CANCELLED ->
            Messages.statusMessage(a, a.status)
        else -> null
    }

    private fun post(context: Context, id: Int, title: String, body: String) {
        if (Build.VERSION.SDK_INT >= 33 &&
            ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) return
        val manager = context.getSystemService(NotificationManager::class.java)
        if (manager.getNotificationChannel(CHANNEL) == null) {
            manager.createNotificationChannel(
                NotificationChannel(CHANNEL, "Visits and reports", NotificationManager.IMPORTANCE_DEFAULT).apply {
                    description = "Reminders before your visit, and news about your scans and reports"
                }
            )
        }
        val open = PendingIntent.getActivity(
            context, 0,
            Intent(context, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
        )
        val n = NotificationCompat.Builder(context, CHANNEL)
            .setSmallIcon(R.drawable.ic_launcher_monochrome)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(body))
            .setContentIntent(open)
            .setAutoCancel(true)
            .build()
        runCatching { NotificationManagerCompat.from(context).notify(id, n) }
    }
}

class ReminderWorker(context: Context, params: WorkerParameters) : CoroutineWorker(context, params) {
    override suspend fun doWork(): Result {
        Reminders.check(applicationContext)
        return Result.success()
    }
}
