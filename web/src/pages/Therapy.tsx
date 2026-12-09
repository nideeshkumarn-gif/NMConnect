import { useState } from "react";
import { useApp, useCollection } from "../data";
import {
  CYCLE_STATUS_LABEL, Cycle, CycleStatus, DOC_KIND_LABEL, Dates, INVESTIGATION_CHIPS, Person, THERAPY_TYPES, TherapyPlan, serviceLabel,
} from "../model";
import { Card, Chips, Empty, Modal, Muted, OpenFileButton } from "../ui";
import { usePeople } from "./Patients";

const nextCycle = (p: TherapyPlan) => p.cycles.find((c) => c.status === "PLANNED" || c.status === "POSTPONED");

export function Therapy() {
  const { rows: plans, loading } = useCollection("therapyPlans");
  const [showEnded, setShowEnded] = useState(false);
  const [editing, setEditing] = useState<TherapyPlan | "new" | null>(null);
  const shown = plans
    .filter((p) => p.active !== showEnded)
    .sort((a, b) => (nextCycle(a)?.date || Infinity) - (nextCycle(b)?.date || Infinity));

  return (
    <>
      <div className="title-row">
        <h1>Therapy planning</h1>
        <div className="row" style={{ marginTop: 0 }}>
          <div className="seg">
            <button className={!showEnded ? "on" : ""} onClick={() => setShowEnded(false)}>Ongoing ({plans.filter((p) => p.active).length})</button>
            <button className={showEnded ? "on" : ""} onClick={() => setShowEnded(true)}>Finished</button>
          </div>
          <button onClick={() => setEditing("new")}>+ New therapy plan</button>
        </div>
      </div>
      <p className="muted" style={{ marginTop: -8, marginBottom: 18 }}>
        For Lu-177 PSMA, Lu-177 DOTATATE and I-131 cycles. Any staff member can set or change cycle dates; the patient is told each time and asked for recent investigations.
      </p>
      <Card>
        {loading ? <Empty>Loading…</Empty> : shown.length === 0 ? <Empty>{showEnded ? "No finished plans." : "No ongoing therapy plans. Start one with New therapy plan."}</Empty> : (
          <table className="table">
            <thead><tr><th>Patient</th><th>Therapy</th><th>Progress</th><th>Next cycle</th><th>Investigations needed</th><th /></tr></thead>
            <tbody>
              {shown.map((p) => {
                const done = p.cycles.filter((c) => c.status === "DONE").length;
                const nx = nextCycle(p);
                return (
                  <tr key={p.id}>
                    <td><b>{p.patientName}</b></td>
                    <td>{serviceLabel(p.type)}</td>
                    <td>
                      <div className="cycles-dots" aria-label={`${done} of ${p.totalCycles} done`}>
                        {p.cycles.map((c) => <span key={c.number} className={`cd cd-${c.status.toLowerCase()}`} title={`Cycle ${c.number}: ${CYCLE_STATUS_LABEL[c.status]}`} />)}
                      </div>
                      <Muted>{done} of {p.totalCycles} done</Muted>
                    </td>
                    <td className="nowrap">
                      {nx ? (nx.date ? <>Cycle {nx.number} · {Dates.date(nx.date)}{nx.status === "POSTPONED" && <Muted>Postponed</Muted>}</> : <span className="chip chip-requested">Cycle {nx.number}: date not set</span>) : <Muted>All cycles done</Muted>}
                    </td>
                    <td>{p.investigationsNeeded}</td>
                    <td className="actions"><button onClick={() => setEditing(p)}>Open</button></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </Card>
      {editing && <PlanEditor plan={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
    </>
  );
}

const blankCycles = (n: number, from: Cycle[] = []): Cycle[] =>
  Array.from({ length: n }, (_, i) => from[i] ?? { number: i + 1, date: 0, status: "PLANNED", appointmentId: "", note: "" });

function PlanEditor({ plan, onClose }: { plan: TherapyPlan | null; onClose: () => void }) {
  const { staff, run, busy, user } = useApp();
  const { people } = usePeople();
  const { rows: docs } = useCollection("documents");
  const [personKey, setPersonKey] = useState("");
  const [p, setP] = useState<TherapyPlan>(plan ?? {
    id: "", patientId: "", personId: "", patientName: "", type: "LU177_PSMA", totalCycles: 4, cycles: blankCycles(4),
    investigationsNeeded: "CBC, KFT, LFT", notes: "", active: true, updatedAt: 0, updatedBy: "",
  });
  const isNew = !plan;
  const invList = p.investigationsNeeded.split(",").map((x) => x.trim()).filter(Boolean);
  const fromPatient = docs
    .filter((d) => d.patientId === p.patientId && (d.kind === "THERAPY_DOCUMENT" || d.kind === "CONDITION_UPDATE"))
    .sort((a, b) => b.uploadedAt - a.uploadedAt)
    .slice(0, 6);

  const setCycle = (i: number, patch: Partial<Cycle>) => setP({ ...p, cycles: p.cycles.map((c, j) => (j === i ? { ...c, ...patch } : c)) });
  const pickPerson = (key: string) => {
    setPersonKey(key);
    const per: Person | undefined = people.find((x) => (x.id || "acct:" + x.accountId) === key);
    if (per) setP({ ...p, patientId: per.accountId, personId: per.id, patientName: per.name });
  };

  return (
    <Modal title={isNew ? "New therapy plan" : `${p.patientName}: ${serviceLabel(p.type)}`} onClose={onClose}>
      {isNew && (
        <>
          <label className="field"><span>Patient</span>
            <select value={personKey} onChange={(e) => pickPerson(e.target.value)}>
              <option value="">Choose a patient…</option>
              {[...people].sort((a, b) => a.name.localeCompare(b.name)).map((x) => (
                <option key={x.id || "acct:" + x.accountId} value={x.id || "acct:" + x.accountId}>{x.name}{x.hospitalId ? ` · ${x.hospitalId}` : ""}</option>
              ))}
            </select>
          </label>
          <div className="field"><span>Therapy</span>
            <Chips options={THERAPY_TYPES} value={p.type} label={serviceLabel} onChange={(t) => setP({ ...p, type: t })} />
          </div>
        </>
      )}
      <div className="row">
        <label className="row" style={{ marginTop: 0 }}>
          <Muted>Number of cycles</Muted>
          <input type="number" min={1} max={12} style={{ width: 70 }} value={p.totalCycles}
            onChange={(e) => { const n = Math.min(12, Math.max(1, Number(e.target.value) || 1)); setP({ ...p, totalCycles: n, cycles: blankCycles(n, p.cycles) }); }} />
        </label>
        {!isNew && (
          <label className="switch">
            <input type="checkbox" checked={!p.active} onChange={(e) => setP({ ...p, active: !e.target.checked })} />
            <span>Therapy finished</span>
          </label>
        )}
      </div>

      <div className="field"><span>Cycles</span>
        <table className="table">
          <thead><tr><th>#</th><th>Date</th><th>Time</th><th>Status</th><th>Note</th></tr></thead>
          <tbody>
            {p.cycles.map((c, i) => {
              const hm = c.date ? `${new Date(c.date).getHours()}:${new Date(c.date).getMinutes()}` : "8:30";
              return (
                <tr key={c.number}>
                  <td><b>{c.number}</b></td>
                  <td>
                    <input type="date" value={c.date ? Dates.toInput(c.date) : ""} disabled={c.status === "DONE"}
                      onChange={(e) => {
                        const [h, m] = hm.split(":").map(Number);
                        setCycle(i, { date: e.target.value ? Dates.at(Dates.fromInput(e.target.value), h, m) : 0, ...(c.status === "POSTPONED" && e.target.value ? { status: "PLANNED" } : {}) });
                      }} />
                  </td>
                  <td>
                    <select value={hm} disabled={!c.date || c.status === "DONE"} onChange={(e) => { const [h, m] = e.target.value.split(":").map(Number); setCycle(i, { date: Dates.at(Dates.startOfDay(c.date), h, m) }); }}>
                      {Dates.slots.map((s) => <option key={s.join(":")} value={`${s[0]}:${s[1]}`}>{Dates.slotLabel(s)}</option>)}
                    </select>
                  </td>
                  <td>
                    <select value={c.status} onChange={(e) => setCycle(i, { status: e.target.value as CycleStatus })}>
                      {(Object.keys(CYCLE_STATUS_LABEL) as CycleStatus[]).map((st) => <option key={st} value={st}>{CYCLE_STATUS_LABEL[st]}</option>)}
                    </select>
                  </td>
                  <td><input value={c.note} onChange={(e) => setCycle(i, { note: e.target.value })} placeholder="e.g. Hb 9.8, hold" /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <Muted>Giving a cycle a date books it and tells the patient. Changing the date, postponing or cancelling tells them too.</Muted>
      </div>

      <div className="field"><span>Investigations needed before each cycle (shown to the patient)</span>
        <div className="chips" style={{ marginTop: 0 }}>
          {INVESTIGATION_CHIPS.map((x) => (
            <button type="button" key={x} className={`choice ${invList.includes(x) ? "on" : ""}`}
              onClick={() => setP({ ...p, investigationsNeeded: (invList.includes(x) ? invList.filter((y) => y !== x) : [...invList, x]).join(", ") })}>{x}</button>
          ))}
        </div>
        <input value={p.investigationsNeeded} onChange={(e) => setP({ ...p, investigationsNeeded: e.target.value })} />
      </div>
      <label className="field"><span>Staff notes (not shown to the patient)</span><textarea rows={2} value={p.notes} onChange={(e) => setP({ ...p, notes: e.target.value })} /></label>

      {!isNew && (
        <div className="field"><span>From the patient</span>
          {fromPatient.length === 0 ? <Muted>Nothing received yet.</Muted> : fromPatient.map((d) => (
            <div key={d.id} className="hist">
              <span className="nowrap muted">{Dates.date(d.uploadedAt)}</span>
              <span>{DOC_KIND_LABEL[d.kind]}: {d.kind === "CONDITION_UPDATE" ? d.note : d.fileName}</span>
              {d.fileUrl && <OpenFileButton fileRef={d.fileUrl} />}
            </div>
          ))}
        </div>
      )}

      <div className="modal-actions">
        {!isNew && <button className="btn-outline" disabled={busy} onClick={() => run(() => staff.askTherapyUpdate(p), "Asked the patient for recent investigations and how they feel.")}>Ask for update</button>}
        <span style={{ flex: 1 }} />
        <button className="btn-outline" onClick={onClose}>Cancel</button>
        <button
          disabled={busy || !p.patientId}
          onClick={async () => { if (await run(() => staff.saveTherapyPlan(plan, p, user.name || user.email), "Plan saved. The patient has been told about any new or changed dates.")) onClose(); }}
        >
          Save
        </button>
      </div>
    </Modal>
  );
}
