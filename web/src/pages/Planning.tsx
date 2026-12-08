import { useState } from "react";
import { useApp, useCollection } from "../data";
import {
  Appointment, CATEGORY_LABEL, Dates, OpenSlot, Rules, SERVICE_TYPES, ServiceType, isScan, isUnplanned, serviceLabel,
} from "../model";
import { Card, Empty, Muted, OpenFileButton, Section } from "../ui";

/** Gamma scans are planned once a few similar requests have come in. */
const GAMMA_BATCH = 2;

export function Planning() {
  const { rows: appts, loading } = useCollection("appointments");
  const { rows: slots } = useCollection("openSlots");

  const waiting = appts.filter((a) => isUnplanned(a) && isScan(a.type));
  const groups = new Map<ServiceType, Appointment[]>();
  for (const a of waiting.sort((x, y) => x.createdAt - y.createdAt)) groups.set(a.type, [...(groups.get(a.type) ?? []), a]);
  const ordered = [...groups.entries()].sort((a, b) => b[1].length - a[1].length);
  const liveSlots = slots
    .filter((s) => (s.status === "OPEN" || s.status === "CLAIMED") && s.dateTime >= Dates.today())
    .sort((a, b) => a.dateTime - b.dateTime);

  return (
    <>
      <h1>Scan planning</h1>
      <p className="muted" style={{ marginTop: -10, marginBottom: 20 }}>
        Patients send their requisition form without a date. Group similar requests, pick a date and time, and everyone in the batch is told.
      </p>

      {liveSlots.length > 0 && (
        <Section title="Freed slots from cancellations" count={liveSlots.length}>
          <Card>
            <table className="table">
              <thead><tr><th>When</th><th>Scan</th><th>Doctor</th><th>Status</th><th /></tr></thead>
              <tbody>
                {liveSlots.map((s) => <SlotRow key={s.id} slot={s} waiting={groups.get(s.type) ?? []} />)}
              </tbody>
            </table>
          </Card>
        </Section>
      )}

      <Section title="Waiting for a date" count={waiting.length}>
        {loading ? <Empty>Loading…</Empty> : ordered.length === 0 ? <Card><Empty>No scan requests waiting. New requests appear here.</Empty></Card> : (
          ordered.map(([type, list]) => <Group key={type} type={type} list={list} />)
        )}
      </Section>
    </>
  );
}

function SlotRow({ slot, waiting }: { slot: OpenSlot; waiting: Appointment[] }) {
  const { staff, run, busy } = useApp();
  const [pick, setPick] = useState("");
  return (
    <tr className={slot.status === "CLAIMED" ? "row-hl" : ""}>
      <td className="nowrap">{Dates.dateTime(slot.dateTime)}</td>
      <td>{serviceLabel(slot.type)}</td>
      <td>{slot.doctorName}</td>
      <td>
        {slot.status === "CLAIMED"
          ? <><span className="chip chip-requested">Asked for</span> <b>{slot.claimedByName}</b></>
          : <span className="chip chip-confirmed">Open · {waiting.length} waiting</span>}
      </td>
      <td className="actions">
        {slot.status === "CLAIMED" ? (
          <>
            <button disabled={busy} onClick={() => run(() => staff.fillSlot(slot), `Confirmed for ${slot.claimedByName}. They have been told.`)}>Confirm</button>
            <button disabled={busy} className="btn-outline" onClick={() => run(() => staff.releaseSlot(slot), "Slot is open again.")}>Release</button>
          </>
        ) : (
          <>
            {waiting.length > 0 && (
              <>
                <select value={pick} onChange={(e) => setPick(e.target.value)} aria-label="Give to a waiting patient">
                  <option value="">Give to…</option>
                  {waiting.map((a) => <option key={a.id} value={a.id}>{a.patientName}</option>)}
                </select>
                <button
                  disabled={busy || !pick}
                  onClick={() => {
                    const a = waiting.find((x) => x.id === pick);
                    if (a) run(() => staff.giveSlot(slot, a), `Booked for ${a.patientName}. They have been told.`).then(() => setPick(""));
                  }}
                >
                  Book
                </button>
              </>
            )}
            <button disabled={busy} className="btn-text" onClick={() => confirm("Stop offering this slot?") && run(() => staff.withdrawSlot(slot), "Slot withdrawn.")}>Withdraw</button>
          </>
        )}
      </td>
    </tr>
  );
}

function Group({ type, list }: { type: ServiceType; list: Appointment[] }) {
  const { staff, run, busy } = useApp();
  const { rows: doctors } = useCollection("doctors");
  const { rows: holidays } = useCollection("holidays");
  const [selected, setSelected] = useState<Set<string>>(() => new Set(list.map((a) => a.id)));
  const [date, setDate] = useState("");
  const [slot, setSlot] = useState("");
  const [doctor, setDoctor] = useState("");

  const category = SERVICE_TYPES[type].category;
  const chosen = list.filter((a) => selected.has(a.id));
  const ready = category !== "GAMMA" || list.length >= GAMMA_BATCH;
  const when = date && slot ? Dates.at(Dates.fromInput(date), ...(slot.split(":").map(Number) as [number, number])) : 0;
  const dateError = date ? Rules.validateDate(Dates.fromInput(date), holidays) : null;
  const toggle = (id: string) => {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id); else next.add(id);
    setSelected(next);
  };

  return (
    <Card>
      <div className="group-head">
        <h2>{serviceLabel(type)} <span className="count">{list.length}</span></h2>
        <span className="muted">{CATEGORY_LABEL[category]}</span>
        {ready
          ? <span className="ready">Ready to plan</span>
          : <span className="waiting-note">Waiting for more requests (usually {GAMMA_BATCH} to 3)</span>}
      </div>
      <table className="table" style={{ marginTop: 10 }}>
        <thead>
          <tr>
            <th className="check">
              <input
                type="checkbox"
                aria-label="Select all"
                checked={chosen.length === list.length}
                onChange={(e) => setSelected(new Set(e.target.checked ? list.map((a) => a.id) : []))}
              />
            </th>
            <th>Patient</th><th>Requested</th><th>Requisition form</th><th>Notes</th><th />
          </tr>
        </thead>
        <tbody>
          {list.map((a) => (
            <tr key={a.id}>
              <td className="check"><input type="checkbox" checked={selected.has(a.id)} onChange={() => toggle(a.id)} aria-label={`Select ${a.patientName}`} /></td>
              <td><b>{a.patientName}</b></td>
              <td className="nowrap">{a.createdAt ? Dates.date(a.createdAt) : ""}</td>
              <td>{a.requisitionUrl ? <OpenFileButton fileRef={a.requisitionUrl} label={a.requisitionName ? `Open ${short(a.requisitionName)}` : "Open form"} /> : <Muted>Not attached</Muted>}</td>
              <td>{a.notes && <Muted>{a.notes}</Muted>}</td>
              <td className="actions">
                <button className="btn-text" disabled={busy} onClick={() => confirm(`Decline ${a.patientName}'s ${serviceLabel(a.type)} request?`) && run(() => staff.setStatus(a, "CANCELLED"), "Declined. The patient has been told gently.")}>Decline</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="plan-bar">
        <input type="date" min={Dates.toInput(Date.now())} value={date} onChange={(e) => setDate(e.target.value)} aria-label="Scan date" />
        <select value={slot} onChange={(e) => setSlot(e.target.value)} aria-label="Reporting time">
          <option value="">Time…</option>
          {Dates.slots.map((s) => <option key={s.join(":")} value={s.join(":")}>{Dates.slotLabel(s)}</option>)}
        </select>
        <select value={doctor} onChange={(e) => setDoctor(e.target.value)} aria-label="Doctor">
          <option value="">Doctor (optional)</option>
          {[...doctors].sort((a, b) => a.name.localeCompare(b.name)).map((d) => <option key={d.id} value={d.name}>{d.name}</option>)}
        </select>
        <button
          disabled={busy || chosen.length === 0 || !when || !!dateError}
          onClick={() => run(() => staff.plan(chosen, when, doctor, holidays), `Planned ${chosen.length} for ${Dates.dateTime(when)}. Each patient has been told.`)}
        >
          Plan {chosen.length} and notify
        </button>
        {dateError && <span className="error" style={{ margin: 0 }}>{dateError}</span>}
      </div>
    </Card>
  );
}

const short = (name: string) => (name.length > 22 ? name.slice(0, 20) + "…" : name);
