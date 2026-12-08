package com.nmconnect.ui.common

import android.content.Context
import android.media.MediaPlayer
import android.media.MediaRecorder
import android.os.Build
import com.nmconnect.data.LocalFile
import java.io.File

/** Records a short voice note as AAC (.m4a): small enough to store inside the database. */
class VoiceRecorder(private val context: Context) {
    companion object { const val MAX_SECONDS = 180 }

    private var recorder: MediaRecorder? = null
    private var file: File? = null
    private var startedAt = 0L

    val isRecording: Boolean get() = recorder != null

    fun start(onLimit: () -> Unit) {
        val out = File(context.cacheDir, "voice_${System.currentTimeMillis()}.m4a")
        @Suppress("DEPRECATION")
        val r = if (Build.VERSION.SDK_INT >= 31) MediaRecorder(context) else MediaRecorder()
        r.setAudioSource(MediaRecorder.AudioSource.MIC)
        r.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4)
        r.setAudioEncoder(MediaRecorder.AudioEncoder.AAC)
        r.setAudioChannels(1)
        r.setAudioSamplingRate(16_000)
        r.setAudioEncodingBitRate(32_000)
        r.setMaxDuration(MAX_SECONDS * 1000)
        r.setOnInfoListener { _, what, _ -> if (what == MediaRecorder.MEDIA_RECORDER_INFO_MAX_DURATION_REACHED) onLimit() }
        r.setOutputFile(out.absolutePath)
        r.prepare()
        r.start()
        recorder = r
        file = out
        startedAt = System.currentTimeMillis()
    }

    /** Stops and returns the note with its length in seconds, or null if it was too short. */
    fun stop(): Pair<LocalFile, Int>? {
        val r = recorder ?: return null
        recorder = null
        val seconds = ((System.currentTimeMillis() - startedAt) / 1000).toInt()
        val ok = runCatching { r.stop() }.isSuccess
        r.release()
        val f = file ?: return null
        file = null
        if (!ok || seconds < 1) { f.delete(); return null }
        val bytes = f.readBytes().also { f.delete() }
        return LocalFile("Voice note.m4a", "audio/mp4", bytes) to seconds
    }

    fun cancel() {
        recorder?.let { runCatching { it.stop() }; it.release() }
        recorder = null
        file?.delete()
        file = null
    }
}

/** Plays one voice note at a time. */
object VoicePlayer {
    private var player: MediaPlayer? = null

    fun play(context: Context, file: LocalFile, onDone: () -> Unit) {
        stop()
        val out = File(context.cacheDir, "play.m4a").apply { writeBytes(file.bytes) }
        player = MediaPlayer().apply {
            setDataSource(out.absolutePath)
            setOnCompletionListener { stop(); onDone() }
            prepare()
            start()
        }
    }

    fun stop() {
        player?.let { runCatching { it.stop() }; it.release() }
        player = null
    }
}
