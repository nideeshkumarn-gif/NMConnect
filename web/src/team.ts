import { useEffect, useState } from "react";
import type { Driver, Row } from "./backend";
import { useApp } from "./data";
import type { Appointment, UserProfile } from "./model";
import { Dates, isUnplanned, serviceLabel } from "./model";
import { staffRoleLabel } from "./staffRoles";

/*
 * Staff teamwork, same data as the Android staff app (app/.../data/Team.kt):
 * staffNotes (notes on an appointment), teamPosts (+ comments) for the team board.
 * Schema: /mnt/project-files/schema/firestore-schema-round7.md
 */

/** staffRole: job title key (staffRoles.ts), "" if not set. */
export interface StaffMember { uid: string; name: string; staffRole: string }
export interface StaffNote {
  id: string; appointmentId: string; personId: string; patientName: string; about: string;
  text: string; authorUid: string; authorName: string; mentions: string[]; createdAt: number;
}
export type PostKind = "ANNOUNCEMENT" | "QUESTION";
export const KIND_LABEL: Record<PostKind, string> = { ANNOUNCEMENT: "Announcement", QUESTION: "Question" };
export interface TeamPost {
  id: string; kind: PostKind; text: string; authorUid: string; authorName: string; mentions: string[];
  createdAt: number; lastActivityAt: number; commentCount: number; answered: boolean;
}
export interface TeamComment { id: string; text: string; authorUid: string; authorName: string; mentions: string[]; createdAt: number }

const s = (v: unknown) => (typeof v === "string" ? v : "");
const n = (v: unknown) => (typeof v === "number" ? v : 0);
const strs = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);

const toNote = (r: Row): StaffNote => ({
  id: r.id, appointmentId: s(r.appointmentId), personId: s(r.personId), patientName: s(r.patientName), about: s(r.about),
  text: s(r.text), authorUid: s(r.authorUid), authorName: s(r.authorName), mentions: strs(r.mentions), createdAt: n(r.createdAt),
});
const toPost = (r: Row): TeamPost => ({
  id: r.id, kind: s(r.kind) === "QUESTION" ? "QUESTION" : "ANNOUNCEMENT", text: s(r.text), authorUid: s(r.authorUid),
  authorName: s(r.authorName), mentions: strs(r.mentions), createdAt: n(r.createdAt), lastActivityAt: n(r.lastActivityAt),
  commentCount: n(r.commentCount), answered: r.answered === true,
});
const toComment = (r: Row): TeamComment => ({
  id: r.id, text: s(r.text), authorUid: s(r.authorUid), authorName: s(r.authorName), mentions: strs(r.mentions), createdAt: n(r.createdAt),
});

export const activity = (p: TeamPost) => Math.max(p.lastActivityAt, p.createdAt);

function useLive<T>(subscribe: (driver: Driver, cb: (rows: Row[]) => void, err: (e: Error) => void) => () => void, map: (r: Row) => T, deps: unknown[]) {
  const { driver } = useApp();
  const [rows, setRows] = useState<T[]>([]);
  useEffect(() => subscribe(driver, (r) => setRows(r.map(map)), () => setRows([])), [driver, ...deps]); // eslint-disable-line react-hooks/exhaustive-deps
  return [...rows];
}

export const useStaffList = () =>
  useLive((d, cb, e) => d.listenStaff(cb, e), (r): StaffMember => ({ uid: s(r.uid) || r.id, name: s(r.name) || s(r.email).split("@")[0], staffRole: s(r.staffRole) }), [])
    .sort((a, b) => a.name.localeCompare(b.name));
/** A colleague's job title from the live staff list ("" if unknown), so older notes show it too. */
export const titleOf = (staff: StaffMember[], uid: string) => staffRoleLabel(staff.find((m) => m.uid === uid)?.staffRole);

export const useNotes = () => useLive((d, cb, e) => d.listen("staffNotes", cb, e), toNote, []).sort((a, b) => b.createdAt - a.createdAt);
export const usePosts = () => useLive((d, cb, e) => d.listen("teamPosts", cb, e), toPost, []).sort((a, b) => activity(b) - activity(a));
export const useComments = (postId: string) =>
  useLive((d, cb, e) => d.listenSub("teamPosts", postId, "comments", cb, e), toComment, [postId]).sort((a, b) => a.createdAt - b.createdAt);

/** Keeps only the tagged colleagues whose "@Name" is still in the text. */
export const keptMentions = (text: string, tagged: StaffMember[]) =>
  tagged.filter((m, i) => tagged.findIndex((x) => x.uid === m.uid) === i && text.includes("@" + m.name));

const preview = (t: string) => { const x = t.trim().replace(/\s+/g, " "); return x.length > 140 ? x.slice(0, 137) + "…" : x; };

/** Tells each tagged colleague (not yourself) in the staff app's notifications. */
async function tell(d: Driver, me: UserProfile, who: StaffMember[], title: string, body: string, link: string) {
  for (const m of who) {
    if (m.uid === me.uid || !m.uid) continue;
    await d.add("notifications", { userId: m.uid, title, body, createdAt: Date.now(), read: false, link });
  }
}

export const Team = {
  async addNote(d: Driver, me: UserProfile, a: Appointment, text: string, tagged: StaffMember[]) {
    const keep = keptMentions(text, tagged);
    const about = `${serviceLabel(a.type)} · ${isUnplanned(a) || !a.dateTime ? "not planned yet" : Dates.dateTime(a.dateTime)}`;
    await d.add("staffNotes", {
      appointmentId: a.id, personId: a.personId, patientName: a.patientName, about, text: text.trim(),
      authorUid: me.uid, authorName: me.name, mentions: keep.map((m) => m.uid), createdAt: Date.now(),
    });
    await tell(d, me, keep, `${me.name} tagged you on ${a.patientName}`, preview(text), `notes/${a.id}`);
  },
  deleteNote: (d: Driver, note: StaffNote) => d.remove("staffNotes", note.id),

  async addPost(d: Driver, me: UserProfile, kind: PostKind, text: string, tagged: StaffMember[]) {
    const keep = keptMentions(text, tagged);
    const t = Date.now();
    const id = await d.add("teamPosts", {
      kind, text: text.trim(), authorUid: me.uid, authorName: me.name, mentions: keep.map((m) => m.uid),
      createdAt: t, lastActivityAt: t, commentCount: 0, answered: false,
    });
    await tell(d, me, keep, `${me.name} tagged you in a ${KIND_LABEL[kind].toLowerCase()}`, preview(text), `post/${id}`);
  },

  async addComment(d: Driver, me: UserProfile, p: TeamPost, text: string, tagged: StaffMember[]) {
    const keep = keptMentions(text, tagged);
    const t = Date.now();
    await d.addSub("teamPosts", p.id, "comments", { text: text.trim(), authorUid: me.uid, authorName: me.name, mentions: keep.map((m) => m.uid), createdAt: t });
    await d.increment("teamPosts", p.id, "commentCount", 1, { lastActivityAt: t });
    await tell(d, me, keep, `${me.name} tagged you in a comment`, preview(text), `post/${p.id}`);
    if (p.authorUid !== me.uid && !keep.some((m) => m.uid === p.authorUid)) {
      await tell(d, me, [{ uid: p.authorUid, name: p.authorName, staffRole: "" }], `${me.name} commented on your ${KIND_LABEL[p.kind].toLowerCase()}`, preview(text), `post/${p.id}`);
    }
  },
  setAnswered: (d: Driver, p: TeamPost, answered: boolean) => d.update("teamPosts", p.id, { answered }),
  deletePost: (d: Driver, p: TeamPost) => d.remove("teamPosts", p.id),
};

/** "Last looked at" times kept in this browser, for the new-items badge. */
export const Seen = {
  get: (key: string, uid: string) => Number(localStorage.getItem(`team-seen-${key}-${uid}`) ?? 0),
  set: (key: string, uid: string) => localStorage.setItem(`team-seen-${key}-${uid}`, String(Date.now())),
};
