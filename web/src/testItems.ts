/**
 * Admin only: removing items made while testing the apps (round 23): notices to patients, patients' questions,
 * team board posts, teleconsultations, follow-up questions and messages sent to every patient.
 *
 * Each delete asks first, takes the item's replies, comments, messages, files and notifications with it, and writes
 * a DELETE_ITEM line in the access log. Kept free of Firebase so it can be unit tested; Staff.deleteTestItem in
 * backend.ts does the reads and writes. Same rules as data/TestItems.kt in the Android app.
 */
import type { Row } from "./backend";
import { stamp } from "./auditLog";

export type TestKind = "notice" | "enquiry" | "post" | "consult" | "followUp" | "broadcast";

/** In the order the Admin's page shows them. */
export const TEST_KINDS: TestKind[] = ["notice", "broadcast", "enquiry", "consult", "followUp", "post"];

export const KIND_TITLE: Record<TestKind, string> = {
  notice: "Notices to patients",
  broadcast: "Messages to all patients",
  enquiry: "Patient questions",
  consult: "Teleconsultations",
  followUp: "Follow-up questions",
  post: "Team board posts and announcements",
};
export const KIND_ONE: Record<TestKind, string> = {
  notice: "Notice to patients", broadcast: "Message to all patients", enquiry: "Patient question", consult: "Teleconsultation",
  followUp: "Follow-up question", post: "Team board post",
};
/** What else goes with the item, for the confirm box. */
export const KIND_TAKES: Record<TestKind, string> = {
  notice: "It disappears for every patient, with its notifications.",
  broadcast: "It disappears from every patient's messages.",
  enquiry: "Its messages and the patient's reply notifications go too.",
  consult: "Its messages, voice notes and files go too, for the patient and the doctor.",
  followUp: "The patient's replies go too.",
  post: "Its comments and the tag notifications go too.",
};

/** One line in the Admin's list. */
export interface TestItem { kind: TestKind; id: string; title: string; who: string; at: number }

const s = (v: unknown) => (typeof v === "string" ? v : "");
const n = (v: unknown) => (typeof v === "number" ? v : 0);
const short = (t: string) => { const x = t.trim().replace(/\s+/g, " "); return x.length > 80 ? x.slice(0, 77) + "…" : x; };

/** Turns stored rows into list lines, newest first. */
export function toTestItems(kind: TestKind, rows: Row[]): TestItem[] {
  const item = (r: Row): TestItem | null => {
    switch (kind) {
      case "notice": return { kind, id: r.id, title: short(s(r.title)), who: s(r.authorName), at: n(r.createdAt) };
      // Notices to everyone are kept with their own notice, so they are listed there.
      case "broadcast": return s(r.userId) === "" && !s(r.link).startsWith("notice/") ? { kind, id: r.id, title: short(s(r.title) || s(r.body)), who: "", at: n(r.createdAt) } : null;
      case "enquiry": return { kind, id: r.id, title: short(s(r.text) || s(r.lastPreview)), who: s(r.patientName), at: n(r.createdAt) };
      case "consult": return { kind, id: r.id, title: `${s(r.patientName)} with ${s(r.doctorName) || "a doctor"}`, who: s(r.status) === "CLOSED" ? "Closed" : "Open", at: n(r.createdAt) };
      case "followUp": return { kind, id: r.id, title: short(s(r.message)), who: s(r.patientName), at: n(r.createdAt) };
      case "post": return { kind, id: r.id, title: short(s(r.text)), who: [s(r.kind) === "QUESTION" ? "Question" : "Announcement", s(r.authorName)].filter(Boolean).join(" by "), at: n(r.createdAt) };
    }
  };
  return rows.map(item).filter((x): x is TestItem => x !== null).sort((a, b) => b.at - a.at);
}

const plural = (k: number, one: string, many = one + "s") => `${k} ${k === 1 ? one : many}`;

/** One line for the access log: what went, with what came with it. */
export function testAuditDetail(item: TestItem, took: { messages?: number; files?: number; notifications?: number }) {
  const extra = [
    took.messages ? plural(took.messages, item.kind === "post" ? "comment" : item.kind === "followUp" ? "reply" : "message", item.kind === "followUp" ? "replies" : undefined) : "",
    took.files ? plural(took.files, "file") : "",
    took.notifications ? plural(took.notifications, "notification") : "",
  ].filter(Boolean);
  const about = [item.who, item.at ? stamp(item.at) : ""].filter(Boolean).join(", ");
  return `${KIND_ONE[item.kind]} "${item.title}"${about ? ` (${about})` : ""} deleted as a test item${extra.length ? `, with ${extra.join(", ")}` : ""}`;
}

/** Where an item's notifications point, so they can be found and removed with it ("" = none). */
export function notificationLink(kind: TestKind, id: string) {
  return kind === "notice" ? `notice/${id}` : kind === "enquiry" ? `enquiry/${id}` : kind === "post" ? `post/${id}` : "";
}
/** The collection an item lives in, and its sub-collection of messages ("" = none). */
export const STORE: Record<TestKind, { col: "patientNotices" | "notifications" | "enquiries" | "teamPosts" | "consults" | "followUpRequests"; sub: string }> = {
  notice: { col: "patientNotices", sub: "" },
  broadcast: { col: "notifications", sub: "" },
  enquiry: { col: "enquiries", sub: "messages" },
  consult: { col: "consults", sub: "messages" },
  followUp: { col: "followUpRequests", sub: "replies" },
  post: { col: "teamPosts", sub: "comments" },
};
