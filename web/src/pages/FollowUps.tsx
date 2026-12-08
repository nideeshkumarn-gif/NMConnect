import { useState } from "react";
import { useApp, useCollection } from "../data";
import { Appointment, Dates, FollowUp, isScan, serviceLabel } from "../model";
import { Card, Chips, Empty, Modal, Muted } from "../ui";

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
  const { staff, run, busy } = useApp();
  const { due, fus, appts } = useFollowUpsDue();
  const [tab, setTab] = useState<"due" | "open" | "closed">("due");
  const [editing, setEditing] = useState<Row | null>(null);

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
        </div>
      </div>
      <p className="muted" style={{ marginTop: -8, marginBottom: 18 }}>
        Track histopathology, other investigations and how scanned patients are doing. Scans from the last {LOOK_BACK_DAYS} days appear here {FIRST_AFTER_DAYS} days after the scan.
      </p>
      <Card>
        {rows.length === 0 ? <Empty>{tab === "due" ? "Nothing due. Well done." : "None."}</Empty> : (
          <table className="table">
            <thead><tr><th>Patient</th><th>Scan</th><th>Histopathology</th><th>Investigations</th><th>Present condition</th><th>Next</th><th /></tr></thead>
            <tbody>
              {rows.map((r) => {
                const name = r.f?.patientName || r.a?.patientName || "";
                const type = r.f?.type || r.a?.type;
                return (
                  <tr key={r.key}>
                    <td><b>{name}</b>{r.f && <Muted>Updated {Dates.date(r.f.updatedAt)}{r.f.updatedBy ? ` by ${r.f.updatedBy}` : ""}</Muted>}</td>
                    <td>{type ? serviceLabel(type) : ""}{r.a?.dateTime ? <Muted>{Dates.date(r.a.dateTime)}</Muted> : null}</td>
                    <td>{r.f?.histopathStatus || <Muted>—</Muted>}</td>
                    <td>{r.f?.investigations || <Muted>—</Muted>}</td>
                    <td>{r.f?.presentCondition || <Muted>—</Muted>}</td>
                    <td className="nowrap">{r.f?.nextDate ? Dates.date(r.f.nextDate) : r.f ? "" : <span className="chip chip-requested">First follow-up</span>}</td>
                    <td className="actions">
                      {r.a && (
                        <button className="btn-outline" disabled={busy} onClick={() => run(() => staff.askForFollowUp(r.a!), `Asked ${name} for an update in the app.`)}>Ask patient</button>
                      )}
                      <button onClick={() => setEditing(r)}>Update</button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </Card>
      {editing && <Editor row={editing} onClose={() => setEditing(null)} />}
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
