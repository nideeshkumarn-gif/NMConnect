import { useEffect, useRef, useState } from "react";
import { useApp } from "../data";
import {
  Desk, Enquiry, EnquiryMessage, NOTICE_TITLE_MAX, PatientNotice, TEXT_MAX, liveNotices, sortForStaff, toEnquiry, toEnquiryMessage, toNotice, waitingForStaff,
} from "../desk";
import { Dates } from "../model";
import { Card, Empty, Modal, Muted, ask } from "../ui";

/** Live notices to patients, newest first. */
export function useNotices() {
  const { driver } = useApp();
  const [rows, setRows] = useState<PatientNotice[]>([]);
  useEffect(() => driver.listen("patientNotices", (r) => setRows(r.map(toNotice).sort((a, b) => b.createdAt - a.createdAt)), () => setRows([])), [driver]);
  return rows;
}

/** Every patient question, waiting ones first. */
export function useEnquiries() {
  const { driver } = useApp();
  const [state, setState] = useState<{ rows: Enquiry[]; error: string }>({ rows: [], error: "" });
  useEffect(() => driver.listen("enquiries", (r) => setState({ rows: sortForStaff(r.map(toEnquiry)), error: "" }), (e) => setState({ rows: [], error: e.message })), [driver]);
  return state;
}

/** Side menu count: questions waiting for the department. */
export const useDeskBadge = () => waitingForStaff(useEnquiries().rows);

/** Patients' questions (any staff member can answer) and notices that every patient sees in the app. */
export function PatientDesk() {
  const [tab, setTab] = useState<"questions" | "notices">("questions");
  const { rows } = useEnquiries();
  const live = liveNotices(useNotices());
  return (
    <>
      <div className="title-row">
        <h1>Patient questions &amp; notices</h1>
        <div className="seg">
          <button className={tab === "questions" ? "on" : ""} onClick={() => setTab("questions")}>Questions ({waitingForStaff(rows)} waiting)</button>
          <button className={tab === "notices" ? "on" : ""} onClick={() => setTab("notices")}>Notices to patients ({live.length})</button>
        </div>
      </div>
      {tab === "questions" ? <Questions /> : <Notices />}
    </>
  );
}

function Questions() {
  const { rows, error } = useEnquiries();
  const [show, setShow] = useState<"ACTIVE" | "CLOSED">("ACTIVE");
  const [openId, setOpenId] = useState<string | null>(null);
  const list = rows.filter((e) => (show === "CLOSED") === (e.status === "CLOSED"));
  const current = rows.find((e) => e.id === openId) ?? null;
  return (
    <>
      <Muted>Patients ask these from the app. Any staff member can answer; the patient gets a notification with your reply.</Muted>
      {error && <div className="error">{error}</div>}
      <div className="tc" style={{ marginTop: 12 }}>
        <div className="tc-list">
          <div className="seg">
            <button className={show === "ACTIVE" ? "on" : ""} onClick={() => setShow("ACTIVE")}>Open</button>
            <button className={show === "CLOSED" ? "on" : ""} onClick={() => setShow("CLOSED")}>Closed</button>
          </div>
          {list.length === 0 ? <Empty>{show === "ACTIVE" ? "No questions from patients right now." : "None closed yet."}</Empty> : list.map((e) => (
            <button key={e.id} className={`tc-item ${e.id === openId ? "on" : ""}`} onClick={() => setOpenId(e.id)}>
              <div className="row between">
                <b>{e.patientName || "Patient"}</b>
                <small className="muted">{e.lastMessageAt ? Dates.date(e.lastMessageAt) : ""}</small>
              </div>
              {e.topic && <small className="muted">{e.topic}</small>}
              <div className="tc-preview">
                {e.status === "OPEN" && <span className="dot" aria-label="Waiting for a reply" />}
                {e.lastPreview || e.text}
              </div>
            </button>
          ))}
        </div>
        <div className="tc-main">
          {current ? <Thread key={current.id} e={current} /> : <Card><Empty>Choose a question on the left.</Empty></Card>}
        </div>
      </div>
    </>
  );
}

function useThread(id: string) {
  const { driver } = useApp();
  const [rows, setRows] = useState<EnquiryMessage[]>([]);
  useEffect(() => { setRows([]); return driver.listenSub("enquiries", id, "messages", (r) => setRows(r.map(toEnquiryMessage).sort((a, b) => a.createdAt - b.createdAt)), () => setRows([])); }, [driver, id]);
  return rows;
}

function Thread({ e }: { e: Enquiry }) {
  const { driver, run, busy, user } = useApp();
  const messages = useThread(e.id);
  const [text, setText] = useState("");
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [messages.length]);
  const send = async () => { if (await run(() => Desk.staffReply(driver, user, e, text), "Reply sent. The patient has been told.")) setText(""); };
  const closed = e.status === "CLOSED";
  return (
    <Card className="tc-conv">
      <div className="tc-head">
        <div>
          <h2>{e.patientName || "Patient"}</h2>
          <Muted>{[e.mobile, e.topic, `Asked ${Dates.dateTime(e.createdAt)}`].filter(Boolean).join(" · ")}</Muted>
        </div>
        {closed
          ? <button className="btn-outline" disabled={busy} onClick={() => run(() => Desk.reopen(driver, e))}>Open again</button>
          : <button className="btn-outline" disabled={busy} onClick={async () => { if (await ask({ title: "Close this question?", text: "The patient can still see it, and can ask a new question.", ok: "Close" })) await run(() => Desk.close(driver, user.name || "Staff", e), "Question closed."); }}>Close</button>}
      </div>
      <div className="tc-msgs">
        {messages.length === 0 && <Muted>Loading…</Muted>}
        {messages.map((m) => (
          <div key={m.id} className={`bubble ${m.fromStaff ? "me" : ""}`}>
            <div className="bubble-meta">{m.fromName}{m.fromStaff ? " (staff)" : ""} · {Dates.dateTime(m.createdAt)}</div>
            <div className="bubble-text">{m.text}</div>
          </div>
        ))}
        <div ref={end} />
      </div>
      {closed ? <Muted>Closed{e.closedBy ? ` by ${e.closedBy}` : ""}. Press Open again to reply.</Muted> : (
        <div className="tc-compose">
          <textarea rows={3} maxLength={TEXT_MAX} placeholder="Write a reply… (Ctrl+Enter to send)" value={text} onChange={(x) => setText(x.target.value)}
            onKeyDown={(x) => { if (x.key === "Enter" && (x.ctrlKey || x.metaKey) && text.trim()) void send(); }} />
          <div className="row"><button disabled={busy || !text.trim()} onClick={send}>Send reply</button></div>
        </div>
      )}
    </Card>
  );
}

function Notices() {
  const { driver, run, busy, user } = useApp();
  const all = useNotices();
  const live = liveNotices(all);
  const past = all.filter((x) => x.endedAt).sort((a, b) => b.endedAt - a.endedAt).slice(0, 20);
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [ending, setEnding] = useState<PatientNotice | null>(null);
  const post = async () => {
    if (!(await ask({ title: "Send this notice to every patient?", text: "It shows at the top of the patient app and every patient gets a notification.", ok: "Send to all patients" }))) return;
    if (await run(() => Desk.postNotice(driver, user, title, text), "Notice sent to every patient.")) { setTitle(""); setText(""); }
  };
  return (
    <>
      <Card>
        <h2>New notice to all patients</h2>
        <Muted>For news every patient should know, for example a scan that is paused for a while. It stays at the top of the patient app until you end it.</Muted>
        <label className="field"><span>Title</span>
          <input value={title} maxLength={NOTICE_TITLE_MAX} placeholder="FDG PET-CT scans paused for now" onChange={(e) => setTitle(e.target.value)} />
        </label>
        <label className="field"><span>Message</span>
          <textarea rows={3} value={text} maxLength={TEXT_MAX} placeholder="The isotope for FDG scans isn't available at the moment. We will let you know as soon as scans restart." onChange={(e) => setText(e.target.value)} />
        </label>
        <button disabled={busy || !title.trim()} onClick={post}>Send to all patients</button>
      </Card>
      <h2>Showing to patients now</h2>
      {live.length === 0 && <Empty>No notices are showing.</Empty>}
      {live.map((x) => (
        <Card key={x.id} highlight>
          <b>{x.title}</b>
          {x.text && <p style={{ whiteSpace: "pre-wrap" }}>{x.text}</p>}
          <Muted>By {x.authorName} · {Dates.dateTime(x.createdAt)}</Muted>
          <div className="row">
            <button className="btn-outline" onClick={() => setEnding(x)}>End notice</button>
            <button className="btn-text" onClick={async () => { if (await ask({ title: "Delete this notice?", text: "Use this only if it was sent by mistake. It disappears for every patient, with its notification.", ok: "Delete", danger: true })) await run(() => Desk.deleteNotice(driver, x), "Notice deleted."); }}>Delete</button>
          </div>
        </Card>
      ))}
      {past.length > 0 && (
        <>
          <h2>Ended</h2>
          {past.map((x) => <Card key={x.id} className="card-soft"><b>{x.title}</b><Muted>Ended {Dates.dateTime(x.endedAt)}{x.endedBy ? ` by ${x.endedBy}` : ""}</Muted></Card>)}
        </>
      )}
      {ending && <EndNotice n={ending} onClose={() => setEnding(null)} />}
    </>
  );
}

function EndNotice({ n, onClose }: { n: PatientNotice; onClose: () => void }) {
  const { driver, run, busy, user } = useApp();
  const [update, setUpdate] = useState("");
  return (
    <Modal title={`End "${n.title}"`} onClose={onClose}>
      <Muted>The notice stops showing in the patient app. You can also tell every patient what changed.</Muted>
      <label className="field"><span>Update for patients (optional)</span>
        <textarea rows={3} value={update} maxLength={TEXT_MAX} placeholder="FDG PET-CT scans have restarted. Please book as usual." onChange={(e) => setUpdate(e.target.value)} />
      </label>
      <div className="row">
        <button disabled={busy} onClick={async () => { if (await run(() => Desk.endNotice(driver, user, n, update), update.trim() ? "Notice ended and the update sent to every patient." : "Notice ended.")) onClose(); }}>
          {update.trim() ? "End and send update" : "End notice"}
        </button>
        <button className="btn-outline" onClick={onClose}>Cancel</button>
      </div>
    </Modal>
  );
}
