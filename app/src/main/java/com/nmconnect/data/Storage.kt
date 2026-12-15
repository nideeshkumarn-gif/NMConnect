package com.nmconnect.data

/**
 * Storage meter (schema round 10), the same estimate as web/src/storage.ts.
 * The free Spark plan holds 1 GiB in Firestore. A running tally lives in appMeta/storage; both the staff web
 * dashboard and the staff app (Storage & archive) keep it up to date and archive old report PDFs.
 */
data class StorageTally(
    val fileBytes: Long = 0,
    val fileCount: Long = 0,
    val chunkCount: Long = 0,
    val countedUntil: Long = 0,
    val otherDocs: Long = 0,
    val archiveAfterDays: Int = DEFAULT_ARCHIVE_DAYS,
    val archiveUnopenedAfterDays: Int = DEFAULT_UNOPENED_DAYS,
    val recountedAt: Long = 0,
    val archivedCount: Long = 0,
    val archivedBytes: Long = 0,
) {
    val filesEstimate: Long get() = fileBytes + chunkCount * CHUNK_OVERHEAD + fileCount * RECORD_ESTIMATE
    val otherEstimate: Long get() = otherDocs * RECORD_ESTIMATE
    val usedEstimate: Long get() = filesEstimate + otherEstimate
    val share: Double get() = usedEstimate.toDouble() / FREE_LIMIT_BYTES

    companion object {
        const val FREE_LIMIT_BYTES = 1024L * 1024 * 1024
        const val WARN_AT = 0.7
        const val DANGER_AT = 0.9
        const val CHUNK_OVERHEAD = 3L * 1024
        const val RECORD_ESTIMATE = 2L * 1024
        const val DEFAULT_ARCHIVE_DAYS = 90
        const val DEFAULT_UNOPENED_DAYS = 180
        private const val DAY = 86_400_000L

        fun mb(bytes: Long): String = when {
            bytes >= FREE_LIMIT_BYTES -> "%.2f GB".format(bytes.toDouble() / FREE_LIMIT_BYTES)
            bytes >= 100L * 1024 * 1024 -> "${bytes / (1024 * 1024)} MB"
            else -> "%.1f MB".format(bytes.toDouble() / (1024 * 1024))
        }
    }

    /** Reports whose PDF can be archived now (same rule as the web dashboard). */
    fun archiveReady(reports: List<Report>, now: Long = System.currentTimeMillis()) = reports.filter { r ->
        r.fileUrl.startsWith("fs://") && r.archivedAt == 0L && r.readyAt > 0 &&
            now - r.readyAt >= (if (r.openedAt > 0 || r.collectedAt > 0) archiveAfterDays else archiveUnopenedAfterDays) * DAY
    }
}

/** File names and lists for the archive .zip, the same as the web dashboard's (web/src/storage.ts). */
object ArchiveFiles {
    private val zone get() = java.time.ZoneId.systemDefault()
    private fun at(ms: Long) = java.time.Instant.ofEpochMilli(ms).atZone(zone)
    fun isoDay(ms: Long): String = at(ms).toLocalDate().toString()

    fun name(now: Long = System.currentTimeMillis()): String {
        val t = at(now)
        return "NMConnect-reports-archive-${isoDay(now)}-%02d%02d.zip".format(java.util.Locale.ROOT, t.hour, t.minute)
    }

    /** A file name safe on Windows: letters, digits, spaces, dots, dashes. */
    fun safeName(s: String) = s.replace(Regex("""[^\p{L}\p{M}\p{N} ._-]+"""), " ").replace(Regex("""\s+"""), " ").trim().take(60).ifEmpty { "report" }

    /** e.g. "2026-09-01 Anita Sharma - Whole-body bone scan (rep1).pdf" */
    fun entryName(r: Report, fileName: String): String {
        val ext = (Regex("""\.[A-Za-z0-9]{1,5}$""").find(fileName)?.value ?: ".pdf").lowercase()
        return "${isoDay(r.readyAt)} ${safeName(r.patientName)} - ${safeName(r.title)} (${r.id})$ext"
    }

    val INDEX_HEADER = listOf("File in this archive", "Patient", "Hospital ID", "Mobile", "Scan", "Report ready", "Opened in app",
        "Hard copy collected", "Collected by", "Report ID", "Archived on")

    fun indexRow(entry: String, r: Report, p: Person?, now: Long = System.currentTimeMillis()) = listOf(
        entry, r.patientName, p?.hospitalId.orEmpty(), p?.mobile.orEmpty(), r.title, isoDay(r.readyAt),
        if (r.openedAt > 0) isoDay(r.openedAt) else "No", if (r.collectedAt > 0) isoDay(r.collectedAt) else "No",
        r.collectedBy, r.id, isoDay(now),
    )

    private fun cell(s: String) = if (s.any { it == ',' || it == '"' || it == '\n' || it == '\r' }) "\"" + s.replace("\"", "\"\"") + "\"" else s
    fun csv(rows: List<List<String>>) = "\uFEFF" + rows.joinToString("\r\n") { r -> r.joinToString(",") { cell(it) } } + "\r\n"
}

/** One report PDF that is safely in the archive file and can now leave the app. */
data class ArchivedPdf(val report: Report, val bytes: Long)
