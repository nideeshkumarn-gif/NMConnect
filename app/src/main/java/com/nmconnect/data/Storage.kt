package com.nmconnect.data

/**
 * Storage meter (schema round 10), the same estimate as web/src/storage.ts.
 * The free Spark plan holds 1 GiB in Firestore; the staff web dashboard keeps a running tally in appMeta/storage
 * and does the archiving. The staff app only shows the meter.
 */
data class StorageTally(
    val fileBytes: Long = 0,
    val fileCount: Long = 0,
    val chunkCount: Long = 0,
    val countedUntil: Long = 0,
    val otherDocs: Long = 0,
    val archiveAfterDays: Int = DEFAULT_ARCHIVE_DAYS,
    val archiveUnopenedAfterDays: Int = DEFAULT_UNOPENED_DAYS,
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
