import type { LocalFile } from "../model";

export const MAX_VOICE_SEC = 180;

/** Records a voice note. On iPhone this is audio/mp4 (AAC), the same format as the Android app. */
export class VoiceRecorder {
  private rec: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private started = 0;
  private stream: MediaStream | null = null;

  async start(onAutoStop: () => void) {
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const mime = ["audio/mp4", "audio/aac", "audio/webm;codecs=opus", "audio/webm"].find((m) => MediaRecorder.isTypeSupported?.(m)) ?? "";
    this.rec = new MediaRecorder(this.stream, { ...(mime ? { mimeType: mime } : {}), audioBitsPerSecond: 32000 });
    this.chunks = [];
    this.rec.ondataavailable = (e) => e.data.size && this.chunks.push(e.data);
    this.rec.start(1000);
    this.started = Date.now();
    setTimeout(() => this.rec?.state === "recording" && onAutoStop(), MAX_VOICE_SEC * 1000);
  }

  stop(): Promise<{ file: LocalFile; sec: number } | null> {
    const rec = this.rec;
    if (!rec) return Promise.resolve(null);
    return new Promise((resolve) => {
      rec.onstop = async () => {
        this.release();
        const type = (rec.mimeType || "audio/mp4").split(";")[0];
        const blob = new Blob(this.chunks, { type });
        const sec = Math.max(1, Math.round((Date.now() - this.started) / 1000));
        const mp4 = type === "audio/mp4" || type === "audio/aac";
        resolve({ file: { name: mp4 ? "voice.m4a" : "voice.webm", mime: mp4 ? "audio/mp4" : type, bytes: new Uint8Array(await blob.arrayBuffer()) }, sec });
      };
      rec.stop();
    });
  }

  cancel() {
    if (this.rec && this.rec.state !== "inactive") { this.rec.onstop = null; this.rec.stop(); }
    this.release();
  }

  private release() {
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.rec = null;
  }
}

export const mmss = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
