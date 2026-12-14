import { useState } from "react";
import { useApp, useCollection, useReplies } from "../data";
import { Appointment, Dates, FollowUp, FollowUpRequest, Messages, isScan, serviceLabel } from "../model";
import { Card, Chips, Empty, Modal, Muted, OpenFileButton, readFile, shortDate } from "../ui";

/** Scans done this long ago without any follow-up record are suggested for a first follow-up. */
const FIRST_AFTER_DAYS = 7;
const LOOK_BACK_DAYS = 180;

type Row = { a: Appointment | undefined; f: FollowUp | undefined; key: string };

export function useFollowUpsDue() {
  const { rows: appts } = useCollection("appointments");
  const { rows: fus } = useCollection("followUps");
  const today = Dates.today();
  const tracked = new Set(fus.map((f) => f.appointmentId));
  const fresh: Row[] = appts
    .filter((a) => isScan(a.type) && (a.status === "COMPLETED" || a.status === "REPORT_READY") && !tracked.has(a.id)
      && a.dateTime <= Dates.addDays(today, -FIRST_AFTER_DAYS) && a.dateTime >= Dates.addDays(today, -LOOK_BACK_DAYS))
    .map((a) => ({ a, f: undefined, key: "a" + a.id }));
  const dueOpen: Row[] = fus
    .filter((f) => f.status === "OPEN" && (!f.nextDate || f.nextDate <= today))
    .map((f) => ({ a: appts.find((x) => x.id === f.appointmentId), f, key: f.id }));
  return { due: [...dueOpen, ...fresh], fus, appts };
}

export function FollowUps() {
  const { busy } = useApp();
  const { due, fus, appts } = useFollowUpsDue();
  const [tab, setTab] = useState<"due" | "open" | "closed" | "asked">("due");
  const [editing, setEditing] = useState<Row | null>(null);
  const [asking, setAsking] = useState<Appointment | null>(null);
  const { rows: requests } = useCollection("followUpRequests");
  const answered = requests.filter((q) => q.status === "ANSWERED").length;

  const withAppt = (f: FollowUp): Row => ({ a: appts.find((x) => x.id === f.appointmentId), f, key: f.id });
  const rows: Row[] = tab === "due" ? due
    : fus.filter((f) => f.status === (tab === "open" ? "OPEN" : "CLOSED")).sort((a, b) => (a.nextDate || Infinity) - (b.nextDate || Infinity) || b.updatedAt - a.updatedAt).map(withAppt);

  return (
    <>
      <div className="title-row">
        <h1>Follow-ups</h1>
        <div className="seg">
          <button className={tab === "due" ? "on" : ""} onClick={() => setTab("due")}>Due now ({due.length})</button>
          <button className={tab === "open" ? "on" : ""} onClick={() => setTab("open")}>Open</button>
          <button className={tab === "closed" ? "on" : ""} onClick={() => setTab("closed")}>Closed</button>
          <button className={tab === "asked" ? "on" : ""} onClick={() => setTab("asked")}>Asked in app{answered ? ` (${answered} new)` : ""}</button>
        </div>
      </div>
      {tab === "asked" ? <Requests requests={requests} /> : <>
      <p className="muted" style={{ marginTop: -8, marginBottom: 18 }}>
        Histopathology, investigations and how patients are doing. Scans appear here {FIRST_AFTER_DAYS} days after the scan.
      </p>
      <Card>
        {rows.length === 0 ? <Empty>{tab === "due" ? "Nothing due. Well done." : "None."}</Empty> : (
          <div className="table-scroll"><table className="table dense fu-table">
            <thead><tr><th>Patient</th><th>Scan</th><th>Histopathology</th><th>Investigations</th><th>Present condition</th><th>Next</th><th /></tr></thead>
            <tbody>
              {rows.map((r) => {
                const name = r.f?.patientName || r.a?.patientName || "";
                const type = r.f?.type || r.a?.type;
                return (
                  <tr key={r.key}>
                    <td><b className="nowrap">{name}</b>{r.f?.reason && <span className="muted clip" title={r.f.reason}>{r.f.source === "REPORTER" ? "From reporting: " : ""}{r.f.reason}</span>}{r.f && <span className="muted clip" title={`Updated ${Dates.dateTime(r.f.updatedAt)}${r.f.updatedBy ? ` by ${r.f.updatedBy}` : ""}`}>Updated {shortDate(r.f.updatedAt)}{r.f.updatedBy ? ` · ${r.f.updatedBy}` : ""}</span>}</td>
                    <td style={{ minWidth: 120 }}>{type ? serviceLabel(type) : ""}{r.a?.dateTime ? <span className="muted clip nowrap">Scan {shortDate(r.a.dateTime)}</span> : null}</td>
                    <td>{r.f?.histopathStatus || <Muted>—</Muted>}</td>
                    <td>{r.f?.investigations || <Muted>—</Muted>}</td>
                    <td>{r.f?.presentCondition || <Muted>—</Muted>}</td>
                    <td className="nowrap">{r.f?.nextDate ? shortDate(r.f.nextDate) : r.f ? "" : <span className="chip chip-requested">First follow-up</span>}</td>
                    <td className="actions">
                      {r.a && (
                        <button className="btn-sm btn-outline" disabled={busy} onClick={() => setAsking(r.a!)}>Ask patient</button>
                      )}
                      <button className="btn-sm" onClick={() => setEditing(r)}>Update</button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table></div>
        )}
      </Card>
      </>}
      {editing && <Editor row={editing} onClose={() => setEditing(null)} />}
      {asking && <AskPatient a={asking} onClose={() => setAsking(null)} onSent={() => { setAsking(null); setTab("asked"); }} />}
    </>
  );
}

function Editor({ row, onClose }: { row: Row; onClose: () => void }) {
  const { staff, run, busy, user } = useApp();
  const a = row.a;
  const base: FollowUp = row.f ?? {
    id: "", appointmentId: a?.id ?? "", patientId: a?.patientId ?? "", personId: a?.personId ?? "", patientName: a?.patientName ?? "",
    type: a?.type ?? "OPD_CONSULT", histopathStatus: "", investigations: "", presentCondition: "", notes: "", nextDate: 0,
    status: "OPEN", updatedAt: 0, updatedBy: "",
  };
  const [f, setF] = useState(base);
  const [next, setNext] = useState(base.nextDate ? Dates.toInput(base.nextDate) : "");
  const set = (k: keyof FollowUp) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });

  return (
    <Modal title={`Follow-up: ${f.patientName}`} onClose={onClose}>
      <div className="card card-soft">{serviceLabel(f.type)}{a?.dateTime ? ` · ${Dates.date(a.dateTime)}` : ""}</div>
      <label className="field"><span>Histopathology</span><input value={f.histopathStatus} onChange={set("histopathStatus")} placeholder="e.g. Adenocarcinoma, Gleason 7" /></label>
      <Chips options={["Awaited", "Received", "Not done", "Not applicable"]} value={f.histopathStatus} label={(x) => x} onChange={(x) => setF({ ...f, histopathStatus: x })} />
      <label className="field"><span>Other investigations</span><input value={f.investigations} onChange={set("investigations")} placeholder="e.g. CECT done, PSA 2.1" /></label>
      <label className="field"><span>Present condition</span><input value={f.presentCondition} onChange={set("presentCondition")} placeholder="e.g. Stable, on chemotherapy" /></label>
      <label className="field"><span>Notes</span><textarea rows={3} value={f.notes} onChange={set("notes")} /></label>
      <div className="row">
        <label className="field" style={{ margin: 0 }}><span>Next follow-up</span>
          <input type="date" value={next} onChange={(e) => setNext(e.target.value)} />
        </label>
        <label className="switch" style={{ marginTop: 22 }}>
          <input type="checkbox" checked={f.status === "CLOSED"} onChange={(e) => setF({ ...f, status: e.target.checked ? "CLOSED" : "OPEN" })} />
          <span>Follow-up complete (close)</span>
        </label>
      </div>
      <div className="modal-actions">
        <button className="btn-outline" onClick={onClose}>Cancel</button>
        <button
          disabled={busy}
          onClick={async () => {
            const saved = { ...f, nextDate: next ? Dates.fromInput(next) : 0 };
            if (await run(() => staff.saveFollowUp(saved, user.name || user.email), "Follow-up saved.")) onClose();
          }}
        >
          Save
        </button>
      </div>
    </Modal>
  );
}

function AskPatient({ a, onClose, onSent }: { a: Appointment; onClose: () => void; onSent: () => void }) {
  const { staff, run, busy, user } = useApp();
  const [msg, setMsg] = useState(Messages.followUpQuestion());
  return (
    <Modal title={`Ask ${a.patientName}`} onClose={onClose}>
      <Muted>{serviceLabel(a.type)}{a.dateTime ? ` · ${Dates.date(a.dateTime)}` : ""}. The patient sees this in the app and can reply or send documents.</Muted>
      <label className="field"><span>Message</span><textarea rows={3} value={msg} onChange={(e) => setMsg(e.target.value)} /></label>
      <Chips
        options={["Please send your histopathology report and tell us how you are.", "Please send your latest blood test results.", "How are you feeling now?"]}
        value={msg} label={(x) => x} onChange={setMsg}
      />
      <div className="modal-actions">
        <button className="btn-outline" onClick={onClose}>Cancel</button>
        <button disabled={busy || !msg.trim()} onClick={async () => { if (await run(() => staff.askForFollowUp(a, msg, user.name || user.email), `Sent to ${a.patientName}.`)) onSent(); }}>Send</button>
      </div>
    </Modal>
  );
}

const REQ_ORDER = { ANSWERED: 0, OPEN: 1, CLOSED: 2 } as const;
const REQ_CHIP = { ANSWERED: ["chip-confirmed", "Replied"], OPEN: ["chip-requested", "Waiting"], CLOSED: ["", "Closed"] } as const;

function Requests({ requests }: { requests: FollowUpRequest[] }) {
  const [open, setOpen] = useState<FollowUpRequest | null>(null);
  const list = [...requests].sort((x, y) => REQ_ORDER[x.status] - REQ_ORDER[y.status] || Math.max(y.lastReplyAt, y.createdAt) - Math.max(x.lastReplyAt, x.createdAt));
  const current = open && requests.find((q) => q.id === open.id);
  return (
    <Card>
      {list.length === 0 ? <Empty>No questions sent to patients yet. Use Ask patient, or send one from the reporting apps.</Empty> : (
        <table className="table">
          <thead><tr><th>Patient</th><th>Scan</th><th>Asked</th><th>Status</th><th /></tr></thead>
          <tbody>
            {list.map((q) => (
              <tr key={q.id}>
                <td><b>{q.patientName}</b><Muted>{q.createdBy} · {Dates.date(q.createdAt)}</Muted></td>
                <td>{serviceLabel(q.type)}</td>
                <td style={{ maxWidth: 360 }}>{q.message}</td>
                <td className="nowrap">
                  <span className={`chip ${REQ_CHIP[q.status][0]}`}>{REQ_CHIP[q.status][1]}</span>
                  {q.lastReplyAt > 0 && <Muted>{Dates.date(q.lastReplyAt)}</Muted>}
                </td>
                <td className="actions"><button onClick={() => setOpen(q)}>Open</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {current && <RequestThread q={current} onClose={() => setOpen(null)} />}
    </Card>
  );
}

function RequestThread({ q, onClose }: { q: FollowUpRequest; onClose: () => void }) {
  const { staff, run, busy, user } = useApp();
  const replies = useReplies(q.id);
  const [text, setText] = useState("");
  const from = { uid: user.uid, name: user.name || user.email };
  return (
    <Modal title={`Follow-up: ${q.patientName}`} onClose={onClose}>
      <div className="card card-soft"><b>{serviceLabel(q.type)}</b><div>{q.message}</div><Muted>{q.createdBy} · {Dates.dateTime(q.createdAt)}</Muted></div>
      <div className="tc-msgs" style={{ maxHeight: 340 }}>
        {replies.length === 0 && <Muted>No reply yet.</Muted>}
        {replies.map((m) => (
          <div key={m.id} className={`bubble ${m.fromStaff ? "me" : ""}`}>
            <div className="bubble-meta">{m.fromName} · {Dates.dateTime(m.createdAt)}</div>
            {m.text && <div className="bubble-text">{m.text}</div>}
            {m.fileUrl && <div className="row" style={{ marginTop: 4 }}><OpenFileButton fileRef={m.fileUrl} label={`Open ${m.fileName || "file"}`} /></div>}
          </div>
        ))}
      </div>
      {q.status !== "CLOSED" && (
        <>
          <label className="field"><span>Reply</span><textarea rows={2} value={text} onChange={(e) => setText(e.target.value)} /></label>
          <div className="row">
            <button disabled={busy || !text.trim()} onClick={async () => { if (await run(() => staff.replyFollowUp(q, from, text), "Reply sent.")) setText(""); }}>Send</button>
            <label className="btn-like">
              Attach file
              <input type="file" hidden accept="application/pdf,image/*" onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (f) await run(async () => staff.replyFollowUp(q, from, text, await readFile(f)), "File sent.");
              }} />
            </label>
          </div>
        </>
      )}
      <div className="modal-actions">
        {q.status === "CLOSED"
          ? <button className="btn-outline" disabled={busy} onClick={() => run(() => staff.setFollowUpRequestStatus(q, "OPEN"), "Reopened.")}>Reopen</button>
          : <button className="btn-outline" disabled={busy} onClick={() => run(() => staff.setFollowUpRequestStatus(q, "CLOSED"), "Closed.")}>Close follow-up</button>}
        <button onClick={onClose}>Done</button>
      </div>
    </Modal>
  );
}
