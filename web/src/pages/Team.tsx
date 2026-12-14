import { useEffect, useMemo, useRef, useState } from "react";
import { useApp, useCollection } from "../data";
import type { Appointment } from "../model";
import { Dates } from "../model";
import {
  KIND_LABEL, PostKind, Seen, StaffMember, Team, TeamPost, activity, keptMentions, titleOf, useComments, useNotes, usePosts, useStaffList,
} from "../team";
import { Card, Empty, IconButton, Modal, Muted , ask } from "../ui";

/** Shows "@Name" tags in bold. */
export function MentionText({ text, staff }: { text: string; staff: StaffMember[] }) {
  const names = staff.map((m) => "@" + m.name).filter((x) => x.length > 1).sort((a, b) => b.length - a.length);
  const parts: (string | { tag: string })[] = [];
  let i = 0, plain = "";
  while (i < text.length) {
    const hit = text[i] === "@" ? names.find((nm) => text.startsWith(nm, i)) : undefined;
    if (hit) { if (plain) parts.push(plain); plain = ""; parts.push({ tag: hit }); i += hit.length; }
    else { plain += text[i]; i++; }
  }
  if (plain) parts.push(plain);
  return <div className="team-text">{parts.map((p, k) => typeof p === "string" ? <span key={k}>{p}</span> : <b key={k} className="mention">{p.tag}</b>)}</div>;
}

/** A text box where typing "@" suggests colleagues to tag. */
/** "Arun Kumar · Technologist": a name with the colleague's job title, quieter. */
export function Who({ uid, name, staff, you }: { uid: string; name: string; staff: StaffMember[]; you?: boolean }) {
  const t = titleOf(staff, uid);
  return <><b>{you ? "You" : name}</b>{t && !you && <span className="job"> · {t}</span>}</>;
}

function MentionBox({ placeholder, button, onSend }: {
  placeholder: string; button: string; onSend: (text: string, tagged: StaffMember[]) => Promise<boolean>;
}) {
  const { user, busy } = useApp();
  const staff = useStaffList().filter((m) => m.uid !== user.uid);
  const [text, setText] = useState("");
  const [caret, setCaret] = useState(0);
  const [tagged, setTagged] = useState<StaffMember[]>([]);
  const ref = useRef<HTMLTextAreaElement>(null);

  const before = text.slice(0, caret);
  const at = before.lastIndexOf("@");
  const query = at >= 0 && (at === 0 || /\s/.test(before[at - 1])) ? before.slice(at + 1) : null;
  const suggestions = query === null || query.includes("\n") || query.length > 30 ? [] :
    staff.filter((m) => m.name.toLowerCase().includes(query.trim().toLowerCase()) && before.slice(at).trimEnd() !== "@" + m.name).slice(0, 6);
  const kept = keptMentions(text, tagged);

  const pick = (m: StaffMember) => {
    const ins = `@${m.name} `;
    const next = text.slice(0, at) + ins + text.slice(caret);
    setText(next);
    setTagged([...tagged, m]);
    const pos = at + ins.length;
    setCaret(pos);
    requestAnimationFrame(() => { ref.current?.focus(); ref.current?.setSelectionRange(pos, pos); });
  };

  return (
    <div className="mention-box">
      <textarea
        ref={ref} rows={3} placeholder={placeholder} value={text}
        onChange={(e) => { setText(e.target.value); setCaret(e.target.selectionStart); }}
        onSelect={(e) => setCaret((e.target as HTMLTextAreaElement).selectionStart)}
      />
      {suggestions.length > 0 && (
        <div className="chips">
          <Muted>Tag:</Muted>
          {suggestions.map((m) => <button type="button" key={m.uid} className="choice" onClick={() => pick(m)}>{m.name}{titleOf(staff, m.uid) && <span className="job"> · {titleOf(staff, m.uid)}</span>}</button>)}
        </div>
      )}
      <div className="row between" style={{ marginTop: 8 }}>
        <Muted>{kept.length ? `We'll let ${kept.map((m) => m.name).join(", ")} know.` : "Type @ to tag a colleague."}</Muted>
        <button disabled={busy || !text.trim()} onClick={async () => { if (await onSend(text, kept)) { setText(""); setTagged([]); setCaret(0); } }}>{button}</button>
      </div>
    </div>
  );
}

/** Staff notes on one appointment, with a box to add one. Used in the details dialog. */
export function StaffNotes({ a }: { a: Appointment }) {
  const { driver, user, run } = useApp();
  const staff = useStaffList();
  const notes = useNotes().filter((x) => x.appointmentId === a.id).reverse();
  return (
    <div className="staff-notes">
      <h3 className="form-h">Staff notes</h3>
      <Muted>Only staff can see these. Type @ to tag a colleague; they get a notification in the staff app.</Muted>
      {notes.map((x) => (
        <div key={x.id} className={`bubble ${x.authorUid === user.uid ? "mine" : ""}`}>
          <div><Who uid={x.authorUid} name={x.authorName} staff={staff} you={x.authorUid === user.uid} /></div>
          <MentionText text={x.text} staff={staff} />
          <div className="row between" style={{ marginTop: 2 }}>
            <Muted>{Dates.dateTime(x.createdAt)}</Muted>
            {x.authorUid === user.uid && <button className="btn-text" onClick={() => run(() => Team.deleteNote(driver, x), "Note deleted.")}>Delete</button>}
          </div>
        </div>
      ))}
      <MentionBox placeholder="Write a note about this patient" button="Add note" onSend={(t, tg) => run(() => Team.addNote(driver, user, a, t, tg), "Note added.")} />
    </div>
  );
}

/** "Notes (2)" button for a patient row, with the latest note as a hint; opens the staff notes. */
export function NotesButton({ a, icon }: { a: Appointment; icon?: boolean }) {
  const [open, setOpen] = useState(false);
  const notes = useNotes().filter((x) => x.appointmentId === a.id);
  const last = notes[0];
  const staff = useStaffList();
  return (
    <>
      {icon ? (
        <IconButton sym="note" count={notes.length} onClick={() => setOpen(true)}
          label={last ? `${notes.length} staff note${notes.length === 1 ? "" : "s"}. Last: ${[last.authorName, titleOf(staff, last.authorUid)].filter(Boolean).join(" · ")}: ${last.text}` : "Add a staff note"} />
      ) : (
        <button className="btn-outline notes-btn" onClick={() => setOpen(true)} title={last ? `${[last.authorName, titleOf(staff, last.authorUid)].filter(Boolean).join(" · ")}: ${last.text}` : "Add a staff note"}>
          💬 {notes.length ? `Notes (${notes.length})` : "Note"}
        </button>
      )}
      {open && <Modal title={`Staff notes: ${a.patientName}`} onClose={() => setOpen(false)}><StaffNotes a={a} /></Modal>}
    </>
  );
}

function PostCard({ p, staff, isNew, onOpen }: { p: TeamPost; staff: StaffMember[]; isNew: boolean; onOpen: () => void }) {
  return (
    <button type="button" className={`card team-post ${isNew ? "card-hl" : ""}`} onClick={onOpen}>
      <div className="row" style={{ marginTop: 0 }}>
        <span className={`chip ${p.kind === "QUESTION" ? (p.answered ? "chip-completed" : "chip-requested") : "chip-confirmed"}`}>
          {p.kind === "QUESTION" && p.answered ? "Answered ✓" : KIND_LABEL[p.kind]}
        </span>
        <span><Who uid={p.authorUid} name={p.authorName} staff={staff} /></span>
      </div>
      <MentionText text={p.text} staff={staff} />
      <Muted>{Dates.dateTime(p.createdAt)} · {p.commentCount === 0 ? "no comments yet" : p.commentCount === 1 ? "1 comment" : `${p.commentCount} comments`}</Muted>
    </button>
  );
}

function PostDialog({ p, onClose }: { p: TeamPost; onClose: () => void }) {
  const { driver, user, run } = useApp();
  const staff = useStaffList();
  const comments = useComments(p.id);
  const mine = p.authorUid === user.uid;
  return (
    <Modal title={`${KIND_LABEL[p.kind]} from ${mine ? "you" : p.authorName}`} onClose={onClose}>
      <MentionText text={p.text} staff={staff} />
      <Muted>{Dates.dateTime(p.createdAt)}</Muted>
      {mine && (
        <div className="row">
          {p.kind === "QUESTION" && (
            <button className="btn-outline" onClick={() => run(() => Team.setAnswered(driver, p, !p.answered))}>{p.answered ? "Mark as not answered" : "Mark as answered"}</button>
          )}
          <button className="btn-text" onClick={async () => { if (await ask({ title: "Delete this post?", text: "It is removed for everyone.", ok: "Delete", danger: true }) && await run(() => Team.deletePost(driver, p), "Deleted.")) onClose(); }}>Delete</button>
        </div>
      )}
      <h3 className="form-h">{comments.length ? `Comments (${comments.length})` : "Comments"}</h3>
      {comments.length === 0 && <Muted>{p.kind === "QUESTION" ? "No answers yet." : "No comments yet."}</Muted>}
      {comments.map((c) => (
        <div key={c.id} className={`bubble ${c.authorUid === user.uid ? "mine" : ""}`}>
          <div><Who uid={c.authorUid} name={c.authorName} staff={staff} you={c.authorUid === user.uid} /></div>
          <MentionText text={c.text} staff={staff} />
          <Muted>{Dates.dateTime(c.createdAt)}</Muted>
        </div>
      ))}
      <MentionBox
        placeholder={p.kind === "QUESTION" ? "Your answer or comment" : "Write a comment"} button="Send"
        onSend={(t, tg) => run(() => Team.addComment(driver, user, p, t, tg))}
      />
    </Modal>
  );
}

/** Count for the side menu badge: new board activity by others, and notes tagging me, since last visit. */
export function useTeamBadge() {
  const { user } = useApp();
  const posts = usePosts();
  const notes = useNotes();
  const [, bump] = useState(0);
  useEffect(() => {
    const on = () => bump((x) => x + 1);
    window.addEventListener("team-seen", on);
    return () => window.removeEventListener("team-seen", on);
  }, []);
  const board = Seen.get("board", user.uid), seenNotes = Seen.get("notes", user.uid);
  return posts.filter((p) => activity(p) > board && p.authorUid !== user.uid).length +
    notes.filter((x) => x.createdAt > seenNotes && x.mentions.includes(user.uid)).length;
}

export function TeamBoard() {
  const { driver, user, run } = useApp();
  const staff = useStaffList();
  const posts = usePosts();
  const notes = useNotes();
  const { rows: appts } = useCollection("appointments");
  const [tab, setTab] = useState<"board" | "notes">("board");
  const [kind, setKind] = useState<PostKind>("ANNOUNCEMENT");
  const [filter, setFilter] = useState<PostKind | "ALL">("ALL");
  const [onlyMe, setOnlyMe] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [notesFor, setNotesFor] = useState<Appointment | null>(null);
  const seenAtOpen = useMemo(() => Seen.get("board", user.uid), [user.uid]);

  useEffect(() => {
    Seen.set(tab === "board" ? "board" : "notes", user.uid);
    window.dispatchEvent(new Event("team-seen"));
  }, [tab, user.uid, posts.length, notes.length]);

  const open = posts.find((p) => p.id === openId) ?? null;
  const shown = posts.filter((p) => filter === "ALL" || p.kind === filter);
  const shownNotes = notes.filter((x) => !onlyMe || x.mentions.includes(user.uid));

  return (
    <>
      <div className="title-row">
        <h1>Team board</h1>
        <div className="seg">
          <button className={tab === "board" ? "on" : ""} onClick={() => setTab("board")}>Announcements &amp; questions</button>
          <button className={tab === "notes" ? "on" : ""} onClick={() => setTab("notes")}>Staff notes on patients</button>
        </div>
      </div>

      {tab === "board" ? (
        <>
          <Card>
            <div className="row" style={{ marginTop: 0 }}>
              <b>Share with the team</b>
              <div className="seg-sm">
                {(["ANNOUNCEMENT", "QUESTION"] as PostKind[]).map((k) => (
                  <button key={k} className={kind === k ? "on" : ""} onClick={() => setKind(k)}>{KIND_LABEL[k]}</button>
                ))}
              </div>
            </div>
            <MentionBox
              placeholder={kind === "QUESTION" ? "Your question for the team" : "Your announcement"}
              button={kind === "QUESTION" ? "Ask the team" : "Post to everyone"}
              onSend={(t, tg) => run(() => Team.addPost(driver, user, kind, t, tg), "Posted.")}
            />
            <Muted>Every staff member can see this and add comments. Please keep patient details to staff notes on the patient.</Muted>
          </Card>
          <div className="row">
            <div className="seg-sm">
              {(["ALL", "ANNOUNCEMENT", "QUESTION"] as const).map((k) => (
                <button key={k} className={filter === k ? "on" : ""} onClick={() => setFilter(k)}>{k === "ALL" ? "All" : KIND_LABEL[k] + "s"}</button>
              ))}
            </div>
          </div>
          <div className="team-list">
            {shown.length === 0 ? <Card><Empty>Nothing on the board yet.</Empty></Card> : shown.map((p) => (
              <PostCard key={p.id} p={p} staff={staff} isNew={activity(p) > seenAtOpen && p.authorUid !== user.uid} onOpen={() => setOpenId(p.id)} />
            ))}
          </div>
        </>
      ) : (
        <>
          <Muted>Notes staff have added on patients. Add one from a patient's Details in Scan planning, or open a note here to reply.</Muted>
          <div className="row">
            <div className="seg-sm">
              <button className={!onlyMe ? "on" : ""} onClick={() => setOnlyMe(false)}>All notes</button>
              <button className={onlyMe ? "on" : ""} onClick={() => setOnlyMe(true)}>Tagging me</button>
            </div>
          </div>
          <div className="team-list">
            {shownNotes.length === 0 ? <Card><Empty>{onlyMe ? "Nobody has tagged you in a note." : "No staff notes yet."}</Empty></Card> : shownNotes.map((x) => {
              const a = appts.find((y) => y.id === x.appointmentId);
              return (
                <button type="button" key={x.id} className="card team-post" onClick={() => a && setNotesFor(a)} disabled={!a}>
                  <div className="row" style={{ marginTop: 0 }}><b>{x.patientName}</b><Muted>{x.about}</Muted></div>
                  <MentionText text={x.text} staff={staff} />
                  <Muted>{[x.authorName, titleOf(staff, x.authorUid), Dates.dateTime(x.createdAt)].filter(Boolean).join(" · ")}</Muted>
                </button>
              );
            })}
          </div>
        </>
      )}
      {open && <PostDialog p={open} onClose={() => setOpenId(null)} />}
      {notesFor && (
        <Modal title={`Staff notes: ${notesFor.patientName}`} onClose={() => setNotesFor(null)}>
          <StaffNotes a={notesFor} />
        </Modal>
      )}
    </>
  );
}

const PATIENT_TEXT = `NMConnect, from the Department of Nuclear Medicine, Command Hospital (Eastern Command), Kolkata.
Ask for scans, see your visit dates, get gentle reminders and your reports, all on your phone.

Android phone: https://github.com/nideeshkumarn-gif/NMConnect/releases/latest/download/NMConnect.apk
(open the file to install; allow "install from this source" if asked)

iPhone: https://nmconnect-a2726.web.app/patient/
(open in Safari, tap Share, then "Add to Home Screen")`;

const STAFF_TEXT = `NMConnect Staff, for the team at the Department of Nuclear Medicine, Command Hospital (Eastern Command), Kolkata.

Android app: https://github.com/nideeshkumarn-gif/NMConnect/releases/download/staff-latest/NMConnect-Staff.apk
On a computer: https://nmconnect-a2726.web.app/

Sign in with the staff login the department administrator gives you.`;

/** "Share app" in the side menu: copy or share the patient or staff download links. */
export function ShareAppButton() {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState("");
  const share = async (title: string, text: string) => {
    if (navigator.share) { try { await navigator.share({ title, text }); return; } catch { /* closed or not allowed */ } }
    await navigator.clipboard.writeText(text);
    setCopied(title);
  };
  return (
    <>
      <button className="btn-outline" onClick={() => { setOpen(true); setCopied(""); }}>Share app</button>
      {open && (
        <Modal title="Share the app" onClose={() => setOpen(false)}>
          {([["For a patient or family member", "Share NMConnect", PATIENT_TEXT], ["For a colleague", "Share NMConnect Staff", STAFF_TEXT]] as const).map(([who, title, text]) => (
            <div key={title} className="share-block">
              <h3 className="form-h">{who}</h3>
              <pre className="share-text">{text}</pre>
              <div className="row">
                <button onClick={() => share(title, text)}>{"share" in navigator ? "Share…" : "Copy"}</button>
                {copied === title && <span className="chip chip-completed">Copied ✓</span>}
              </div>
            </div>
          ))}
          <Muted>Colleagues still need a staff login from the administrator.</Muted>
        </Modal>
      )}
    </>
  );
}
