import type { Collection, Row } from "./backend";

/*
 * Notices to patients and patients' general questions (round 21). Same data as the Android apps (data/PatientDesk.kt).
 *
 * patientNotices/{id}: { title, text, createdAt, authorUid, authorName, endedAt (0 = still showing), endedBy, notificationId }
 *   Posting one also sends every patient a notification (userId "", link "notice/<id>"). Ending it removes that
 *   notification and can send an update ("FDG scans are working again").
 * enquiries/{id}: { patientId (app account), personId, patientName, mobile, topic, text, status, createdAt,
 *   lastMessageAt, lastFromStaff, lastPreview, lastByName, closedBy }
 * enquiries/{id}/messages/{id}: { fromUid, fromStaff, fromName, text, createdAt }
 *   status OPEN = waiting for the department, ANSWERED = staff wrote last, CLOSED = finished.
 */

export const NOTICE_TITLE_MAX = 120;
export const TEXT_MAX = 2000;

export interface PatientNotice {
  id: string; title: string; text: string; createdAt: number; authorUid: string; authorName: string;
  endedAt: number; endedBy: string; notificationId: string;
}
export type EnquiryStatus = "OPEN" | "ANSWERED" | "CLOSED";
export interface Enquiry {
  id: string; patientId: string; personId: string; patientName: string; mobile: string; topic: string; text: string;
  status: EnquiryStatus; createdAt: number; lastMessageAt: number; lastFromStaff: boolean; lastPreview: string; lastByName: string; closedBy: string;
}
export interface EnquiryMessage { id: string; fromUid: string; fromStaff: boolean; fromName: string; text: string; createdAt: number }

/** Topics a patient can pick (optional); they only help staff see what the question is about. */
export const ENQUIRY_TOPICS = ["Scan availability", "Preparing for a scan", "Reports", "Appointments", "Something else"] as const;

const s = (v: unknown) => (typeof v === "string" ? v : "");
const n = (v: unknown) => (typeof v === "number" ? v : 0);

export const toNotice = (r: Row): PatientNotice => ({
  id: r.id, title: s(r.title), text: s(r.text), createdAt: n(r.createdAt), authorUid: s(r.authorUid), authorName: s(r.authorName),
  endedAt: n(r.endedAt), endedBy: s(r.endedBy), notificationId: s(r.notificationId),
});
export const toEnquiry = (r: Row): Enquiry => ({
  id: r.id, patientId: s(r.patientId), personId: s(r.personId), patientName: s(r.patientName), mobile: s(r.mobile), topic: s(r.topic),
  text: s(r.text), status: r.status === "ANSWERED" || r.status === "CLOSED" ? r.status : "OPEN", createdAt: n(r.createdAt),
  lastMessageAt: n(r.lastMessageAt), lastFromStaff: r.lastFromStaff === true, lastPreview: s(r.lastPreview), lastByName: s(r.lastByName), closedBy: s(r.closedBy),
});
export const toEnquiryMessage = (r: Row): EnquiryMessage => ({
  id: r.id, fromUid: s(r.fromUid), fromStaff: r.fromStaff === true, fromName: s(r.fromName), text: s(r.text), createdAt: n(r.createdAt),
});

/** Notices patients see now (not ended), newest first. */
export const liveNotices = (all: PatientNotice[]) => all.filter((x) => !x.endedAt).sort((a, b) => b.createdAt - a.createdAt);
/** Questions that wait for the department, oldest waiting first; then answered; then closed. */
export const sortForStaff = (all: Enquiry[]) => {
  const rank = (e: Enquiry) => (e.status === "OPEN" ? 0 : e.status === "ANSWERED" ? 1 : 2);
  return [...all].sort((a, b) => rank(a) - rank(b) || (a.status === "OPEN" ? a.lastMessageAt - b.lastMessageAt : b.lastMessageAt - a.lastMessageAt));
};
export const waitingForStaff = (all: Enquiry[]) => all.filter((e) => e.status === "OPEN").length;
/** One line for lists and notifications. */
export const preview = (t: string) => { const x = t.trim().replace(/\s+/g, " "); return x.length > 120 ? x.slice(0, 117) + "…" : x; };
/** Plain words for the patient. */
export const patientStatus = (e: Enquiry) => (e.status === "CLOSED" ? "Closed" : e.status === "ANSWERED" ? "Answered" : "Waiting for the department");

export const noticeLink = (id: string) => `notice/${id}`;
export const enquiryLink = (id: string) => `enquiry/${id}`;

/** The storage calls these actions need: both the staff and the patient drivers have them. */
export interface DeskStore {
  add(col: Collection, data: Record<string, unknown>): Promise<string>;
  set(col: Collection, id: string | null, data: Record<string, unknown>): Promise<string>;
  update(col: Collection, id: string, patch: Record<string, unknown>): Promise<void>;
  addSub(col: Collection, id: string, sub: string, data: Record<string, unknown>): Promise<string>;
}
export interface StaffDeskStore extends DeskStore { remove(col: Collection, id: string): Promise<void> }

const clean = (t: string, max: number) => t.trim().slice(0, max);
const who = (u: { uid: string; name: string; email?: string }) => u.name || (u.email ?? "").split("@")[0] || "Department";

export const Desk = {
  /** Staff: shows a notice to every patient and sends them a notification. */
  async postNotice(d: StaffDeskStore, me: { uid: string; name: string; email?: string }, title: string, text: string) {
    const t = clean(title, NOTICE_TITLE_MAX), body = clean(text, TEXT_MAX);
    if (!t) throw new Error("Please write a short title for the notice.");
    const now = Date.now();
    const id = await d.add("patientNotices", { title: t, text: body, createdAt: now, authorUid: me.uid, authorName: who(me), endedAt: 0, endedBy: "", notificationId: "" });
    const nid = await d.add("notifications", { userId: "", title: t, body: preview(body || t), createdAt: now, read: false, link: noticeLink(id) });
    await d.update("patientNotices", id, { notificationId: nid });
    return id;
  },

  /** Staff: stops showing a notice. With `update`, every patient is told (e.g. "FDG PET-CT scans have restarted"). */
  async endNotice(d: StaffDeskStore, me: { uid: string; name: string; email?: string }, notice: PatientNotice, update: string) {
    await d.update("patientNotices", notice.id, { endedAt: Date.now(), endedBy: who(me) });
    if (notice.notificationId) await d.remove("notifications", notice.notificationId).catch(() => undefined);
    const msg = clean(update, TEXT_MAX);
    if (msg) await d.add("notifications", { userId: "", title: `Update: ${notice.title}`, body: msg, createdAt: Date.now(), read: false, link: noticeLink(notice.id) });
  },

  /** Staff: removes a notice and its notification (e.g. posted by mistake). */
  async deleteNotice(d: StaffDeskStore, notice: PatientNotice) {
    if (notice.notificationId) await d.remove("notifications", notice.notificationId).catch(() => undefined);
    await d.remove("patientNotices", notice.id);
  },

  /** Patient: asks the department a question. Returns its id. */
  async ask(d: DeskStore, me: { uid: string; name: string }, who: { personId: string; name: string; mobile: string }, topic: string, text: string) {
    const body = clean(text, TEXT_MAX);
    if (!body) throw new Error("Please type your question.");
    const now = Date.now();
    const name = who.name || me.name;
    const id = await d.set("enquiries", null, {
      patientId: me.uid, personId: who.personId, patientName: name, mobile: who.mobile, topic: clean(topic, 60), text: body,
      status: "OPEN", createdAt: now, lastMessageAt: now, lastFromStaff: false, lastPreview: preview(body), lastByName: name, closedBy: "",
    });
    await d.addSub("enquiries", id, "messages", { fromUid: me.uid, fromStaff: false, fromName: name, text: body, createdAt: now });
    return id;
  },

  /** Patient: writes again in their own question (it goes back to waiting for the department). */
  async patientWrite(d: DeskStore, me: { uid: string; name: string }, e: Enquiry, text: string) {
    const body = clean(text, TEXT_MAX);
    if (!body) return;
    const now = Date.now();
    const name = e.patientName || me.name;
    await d.addSub("enquiries", e.id, "messages", { fromUid: me.uid, fromStaff: false, fromName: name, text: body, createdAt: now });
    await d.update("enquiries", e.id, { status: "OPEN", lastMessageAt: now, lastFromStaff: false, lastPreview: preview(body), lastByName: name });
  },

  /** Any staff member answers. The patient gets a notification. */
  async staffReply(d: StaffDeskStore, me: { uid: string; name: string; email?: string }, e: Enquiry, text: string) {
    const body = clean(text, TEXT_MAX);
    if (!body) return;
    const now = Date.now();
    const name = who(me);
    await d.addSub("enquiries", e.id, "messages", { fromUid: me.uid, fromStaff: true, fromName: name, text: body, createdAt: now });
    await d.update("enquiries", e.id, { status: "ANSWERED", lastMessageAt: now, lastFromStaff: true, lastPreview: preview(body), lastByName: name });
    if (e.patientId) {
      await d.add("notifications", { userId: e.patientId, title: "Reply to your question", body: preview(body), createdAt: now, read: false, link: enquiryLink(e.id) });
    }
  },

  /** Either side closes the question (staff when nothing more is needed; the patient when they have their answer). */
  async close(d: DeskStore, byName: string, e: Enquiry) {
    await d.update("enquiries", e.id, { status: "CLOSED", closedBy: byName });
  },

  /** Staff: opens a closed question again. */
  async reopen(d: StaffDeskStore, e: Enquiry) {
    await d.update("enquiries", e.id, { status: e.lastFromStaff ? "ANSWERED" : "OPEN", closedBy: "" });
  },
};
