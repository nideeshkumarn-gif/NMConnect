import type { Report } from "./model";

/**
 * Storage meter and report archiving (schema round 10).
 *
 * On the free Spark plan Firestore holds at most 1 GiB, and report PDFs (files/{id} + chunks) are what fill it.
 * A running tally lives in appMeta/storage so the meter costs one read, not one per file:
 *  - new files are added by a staff dashboard when it opens (only files created after `countedUntil` are read),
 *  - archived files are taken off at once,
 *  - "Recount" reads every file record once and fixes any drift.
 */
export const FREE_LIMIT_BYTES = 1024 ** 3;
export const WARN_AT = 0.7;
export const DANGER_AT = 0.9;
/** Rough Firestore overhead: per chunk document (name + index entries) and per ordinary record. */
export const CHUNK_OVERHEAD = 3 * 1024;
export const RECORD_ESTIMATE = 2 * 1024;
export const DEFAULT_ARCHIVE_DAYS = 90;
export const DEFAULT_UNOPENED_DAYS = 180;
const DAY = 86_400_000;

export interface StorageTally {
  fileBytes: number;
  fileCount: number;
  chunkCount: number;
  /** Newest file createdAt already in the tally. */
  countedUntil: number;
  /** Records outside files, from the last recount (counts only, estimated size). */
  otherDocs: number;
  recountedAt: number;
  updatedAt: number;
  archiveAfterDays: number;
  archiveUnopenedAfterDays: number;
  archivedCount: number;
  archivedBytes: number;
  lastArchiveAt: number;
  lastArchiveName: string;
}

const num = (v: unknown, d = 0) => (typeof v === "number" && Number.isFinite(v) ? v : d);
const str = (v: unknown) => (typeof v === "string" ? v : "");

export function toTally(r: Record<string, unknown> | null | undefined): StorageTally {
  const x = r ?? {};
  return {
    fileBytes: Math.max(0, num(x.fileBytes)), fileCount: Math.max(0, num(x.fileCount)), chunkCount: Math.max(0, num(x.chunkCount)),
    countedUntil: num(x.countedUntil), otherDocs: num(x.otherDocs), recountedAt: num(x.recountedAt), updatedAt: num(x.updatedAt),
    archiveAfterDays: num(x.archiveAfterDays) || DEFAULT_ARCHIVE_DAYS,
    archiveUnopenedAfterDays: num(x.archiveUnopenedAfterDays) || DEFAULT_UNOPENED_DAYS,
    archivedCount: num(x.archivedCount), archivedBytes: num(x.archivedBytes), lastArchiveAt: num(x.lastArchiveAt), lastArchiveName: str(x.lastArchiveName),
  };
}

/** Estimated bytes used in Firestore. */
export function estimateUsed(t: StorageTally) {
  const files = t.fileBytes + t.chunkCount * CHUNK_OVERHEAD + t.fileCount * RECORD_ESTIMATE;
  const other = t.otherDocs * RECORD_ESTIMATE;
  return { files, other, total: files + other, share: (files + other) / FREE_LIMIT_BYTES };
}

export type Level = "ok" | "warn" | "danger";
export const levelOf = (share: number): Level => (share >= DANGER_AT ? "danger" : share >= WARN_AT ? "warn" : "ok");

export function mb(bytes: number) {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
  if (bytes >= 100 * 1024 ** 2) return `${Math.round(bytes / 1024 ** 2)} MB`;
  return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
}

export interface FileMeta { id: string; size: number; chunkCount: number; createdAt: number }

/** Sum of files to add to the tally, and the new `countedUntil`. */
export function addUp(files: FileMeta[], countedUntil: number) {
  let bytes = 0, chunks = 0, until = countedUntil;
  for (const f of files) {
    bytes += f.size; chunks += f.chunkCount; until = Math.max(until, f.createdAt);
  }
  return { bytes, chunks, count: files.length, until };
}

/** Archive-ready age in days for one report: shorter if the patient opened it or collected the hard copy. */
export const seenByPatient = (r: Report) => r.openedAt > 0 || r.collectedAt > 0;

/** Reports whose PDF can be archived now, oldest first. */
export function archiveCandidates(reports: Report[], t: Pick<StorageTally, "archiveAfterDays" | "archiveUnopenedAfterDays">, now = Date.now()) {
  return reports
    .filter((r) => r.fileUrl.startsWith("fs://") && !r.archivedAt && r.readyAt > 0)
    .filter((r) => now - r.readyAt >= (seenByPatient(r) ? t.archiveAfterDays : t.archiveUnopenedAfterDays) * DAY)
    .sort((a, b) => a.readyAt - b.readyAt);
}

/** Archived reports the patient has asked to have back in the app. */
export const askedAgain = (reports: Report[]) =>
  reports.filter((r) => r.archivedAt > 0 && !r.fileUrl && r.reRequestedAt > 0).sort((a, b) => a.reRequestedAt - b.reRequestedAt);

// ---------- Archive file: a plain .zip (no compression; PDFs don't shrink much) with an index.csv ----------

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

export function crc32(b: Uint8Array) {
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) c = CRC_TABLE[(c ^ b[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Builds a zip (method "stored") readable by Windows Explorer and every unzip tool. */
export function makeZip(entries: { name: string; bytes: Uint8Array; date?: Date }[]): Uint8Array {
  const enc = new TextEncoder();
  const locals: Uint8Array[] = [];
  const centrals: Uint8Array[] = [];
  let offset = 0;
  for (const e of entries) {
    const name = enc.encode(e.name);
    const d = e.date ?? new Date();
    const time = (d.getHours() << 11) | (d.getMinutes() << 5) | Math.floor(d.getSeconds() / 2);
    const date = ((Math.max(1980, d.getFullYear()) - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    const crc = crc32(e.bytes);
    const size = e.bytes.length;
    const local = new Uint8Array(30 + name.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true); lv.setUint16(4, 20, true); lv.setUint16(6, 0x0800, true); // UTF-8 names
    lv.setUint16(8, 0, true); lv.setUint16(10, time, true); lv.setUint16(12, date, true);
    lv.setUint32(14, crc, true); lv.setUint32(18, size, true); lv.setUint32(22, size, true);
    lv.setUint16(26, name.length, true); lv.setUint16(28, 0, true);
    local.set(name, 30);
    const central = new Uint8Array(46 + name.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true); cv.setUint16(4, 20, true); cv.setUint16(6, 20, true); cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true); cv.setUint16(12, time, true); cv.setUint16(14, date, true);
    cv.setUint32(16, crc, true); cv.setUint32(20, size, true); cv.setUint32(24, size, true);
    cv.setUint16(28, name.length, true); cv.setUint32(42, offset, true);
    central.set(name, 46);
    locals.push(local, e.bytes);
    centrals.push(central);
    offset += local.length + size;
  }
  const cdSize = centrals.reduce((n, c) => n + c.length, 0);
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true); ev.setUint16(8, entries.length, true); ev.setUint16(10, entries.length, true);
  ev.setUint32(12, cdSize, true); ev.setUint32(16, offset, true);
  const out = new Uint8Array(offset + cdSize + 22);
  let p = 0;
  for (const part of [...locals, ...centrals, end]) { out.set(part, p); p += part.length; }
  return out;
}

const csvCell = (v: string | number) => {
  const s = String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
export const csv = (rows: (string | number)[][]) => "﻿" + rows.map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";

/** A file name safe on Windows: letters, digits, spaces, dots, dashes. */
export const safeName = (s: string) => s.replace(/[^\p{L}\p{N} ._-]+/gu, " ").replace(/\s+/g, " ").trim().slice(0, 60) || "report";

const pad = (n: number) => String(n).padStart(2, "0");
export const isoDay = (ms: number) => { const d = new Date(ms); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
export const archiveName = (now = Date.now()) => { const d = new Date(now); return `NMConnect-reports-archive-${isoDay(now)}-${pad(d.getHours())}${pad(d.getMinutes())}.zip`; };

/** Name inside the zip for one report, e.g. "2026-09-01 Anita Sharma - Whole-body bone scan (rep1).pdf". */
export function entryName(r: Report, patientName: string, fileName: string) {
  const ext = (fileName.match(/\.[A-Za-z0-9]{1,5}$/)?.[0] ?? ".pdf").toLowerCase();
  return `${isoDay(r.readyAt)} ${safeName(patientName)} - ${safeName(r.title)} (${r.id})${ext}`;
}
