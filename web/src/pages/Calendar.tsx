import { useState } from "react";
import { useFdgRules } from "./Suggest";
import { useApp, useCollection } from "../data";
import {
  Appointment, DAY_NAMES, Dates, Messages, PET_CATEGORY_LABEL, Rules, SERVICE_TYPES, ServiceType, dayKind, isScan, scanDayFor, serviceGroup, serviceLabel,
} from "../model";
import { Card, Modal, Muted, OpenFileButton, PriorityTag, StatusChip, TimeSelect, ask } from "../ui";
import { downloadText, worklistCsv, worklistFileName } from "../worklist";
import { AddPatientDialog, DetailsDialog, MissingTag } from "./ScanDetails";
import { isFor, servingLine, usePeople } from "./Patients";
import { NotesButton } from "./Team";

/** Drag data type for an appointment id (from the planning list or a calendar day). */
export const DRAG_TYPE = "application/x-nm-appointment";
export function dragAppt(e: React.DragEvent, a: Appointment) {
  e.dataTransfer.setData(DRAG_TYPE, a.id);
  e.dataTransfer.effectAllowed = "move";
}

export const SCAN_TYPES = (Object.keys(SERVICE_TYPES) as ServiceType[]).filter(isScan);
/** Scan types under a heading: "PET-CT", then the gamma body-system groups, in list order. */
export const SCAN_GROUPS: [string, ServiceType[]][] = SCAN_TYPES.reduce<[string, ServiceType[]][]>((acc, t) => {
  const g = serviceGroup(t) || "PET-CT";
  if (acc.length && acc[acc.length - 1][0] === g) acc[acc.length - 1][1].push(t); else acc.push([g, [t]]);
  return acc;
}, []);
/** A planned patient whose date can still be changed (not yet arrived). */
const canMove = (a: Appointment) => a.dateTime >= Dates.today() && (a.status === "CONFIRMED" || a.status === "REQUESTED");
const counted = (a: Appointment) => a.dateTime > 0 && a.status !== "CANCELLED" && a.status !== "NO_SHOW";

/**
 * Month view of the days a scan runs: the usual weekdays (FDG: Mon, Wed, Fri), extra days opened
 * for load, and closed days, with how many are booked on each.
 */
export function PlanningCalendar({ type, onType, waiting, onPlanOn }: {
  type: ServiceType; onType: (t: ServiceType) => void; waiting: number; onPlanOn: (day: number) => void;
}) {
  const { staff, run, busy, driver } = useApp();
  const { rows: appts } = useCollection("appointments");
  const { rows: scanDays } = useCollection("scanDays");
  const { rows: holidays } = useCollection("holidays");
  const { people } = usePeople();
  const [month, setMonth] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1).getTime(); });
  const [picked, setPicked] = useState<number | null>(null);
  const [moving, setMoving] = useState<Appointment | null>(null);
  const [editing, setEditing] = useState<Appointment | null>(null);
  const [adding, setAdding] = useState(false);
  const [dropOn, setDropOn] = useState<number | null>(null);
  const [planning, setPlanning] = useState<{ a: Appointment; day: number } | null>(null);
  const [moveTo, setMoveTo] = useState(0);
  const [unplanning, setUnplanning] = useState<Appointment | null>(null);
  /** A patient dropped on a day: plan an unplanned request, or move a planned one. */
  const dropped = (id: string, day: number) => {
    const a = appts.find((x) => x.id === id);
    if (!a) return;
    setPicked(day);
    if (a.dateTime === 0) setPlanning({ a, day });
    else if (!Dates.sameDay(a.dateTime, day)) { setMoveTo(day); setMoving(a); }
  };
  const personOf = (a: Appointment) => people.find((p) => isFor(a, p));

  const sd = scanDayFor(type, scanDays);
  const booked = appts.filter((a) => a.type === type && counted(a));
  const m = new Date(month);
  const first = new Date(m.getFullYear(), m.getMonth(), 1);
  const lead = (first.getDay() + 6) % 7;
  const daysIn = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate();
  const cells: (number | null)[] = [...Array(lead).fill(null), ...Array.from({ length: daysIn }, (_, i) => new Date(m.getFullYear(), m.getMonth(), i + 1).getTime())];
  while (cells.length % 7) cells.push(null);
  const shiftMonth = (n: number) => setMonth(new Date(m.getFullYear(), m.getMonth() + n, 1).getTime());

  const save = (patch: Partial<typeof sd>, done: string) => run(() => staff.saveScanDay({ ...sd, ...patch }), done);
  const pickedKind = picked ? dayKind(sd, picked) : null;
  const pickedList = picked ? booked.filter((a) => Dates.sameDay(a.dateTime, picked)).sort((a, b) => a.dateTime - b.dateTime) : [];
  const pickedHoliday = picked ? holidays.find((h) => Dates.sameDay(h.date, picked)) : undefined;

  return (
    <Card>
      <div className="cal-head" id="plan-cal">
        <select value={type} onChange={(e) => { onType(e.target.value as ServiceType); setPicked(null); }} aria-label="Scan">
          {SCAN_GROUPS.map(([g, ts]) => (
            <optgroup key={g} label={g}>{ts.map((t) => <option key={t} value={t}>{serviceLabel(t)}</option>)}</optgroup>
          ))}
        </select>
        <div className="cal-nav">
          <button className="btn-outline icon" onClick={() => shiftMonth(-1)} aria-label="Previous month">‹</button>
          <b>{m.toLocaleDateString("en-GB", { month: "long", year: "numeric" })}</b>
          <button className="btn-outline icon" onClick={() => shiftMonth(1)} aria-label="Next month">›</button>
        </div>
        <div className="cal-legend">
          <span><i className="lg lg-regular" />Scan day</span>
          <span><i className="lg lg-extra" />Extra day</span>
          <span><i className="lg lg-closed" />Closed</span>
        </div>
      </div>

      <div className="cal">
        {DAY_NAMES.map((d) => <div key={d} className="cal-dow">{d}</div>)}
        {cells.map((day, i) => {
          if (!day) return <div key={"e" + i} />;
          const kind = dayKind(sd, day);
          const holiday = holidays.find((h) => Dates.sameDay(h.date, day));
          const n = booked.filter((a) => Dates.sameDay(a.dateTime, day)).length;
          const past = day < Dates.today();
          const full = sd.capacity > 0 && n === sd.capacity;
          const over = sd.capacity > 0 && n > sd.capacity;
          return (
            <button
              key={day}
              type="button"
              onDragOver={(e) => { if (!past && e.dataTransfer.types.includes(DRAG_TYPE)) { e.preventDefault(); e.dataTransfer.dropEffect = "move"; setDropOn(day); } }}
              onDragLeave={() => setDropOn((d) => (d === day ? null : d))}
              onDrop={(e) => { e.preventDefault(); setDropOn(null); const id = e.dataTransfer.getData(DRAG_TYPE); if (id) dropped(id, day); }}
              className={`cal-day k-${holiday ? "closed" : kind} ${past ? "past" : ""} ${picked === day ? "sel" : ""} ${day === Dates.today() ? "today" : ""} ${dropOn === day ? "drop" : ""}`}
              onClick={() => setPicked(day)}
            >
              <span className="cal-num">{new Date(day).getDate()}</span>
              {holiday ? <small>{holiday.name}</small> : kind === "extra" ? <small>Extra</small> : kind === "closed" ? <small>Closed</small> : null}
              {n > 0 && <span className={`cal-count ${full ? "full" : ""} ${over ? "over" : ""}`} title={sd.capacity ? `${n} of ${sd.capacity} booked` : `${n} booked`}>{n}{sd.capacity ? `/${sd.capacity}` : ""}</span>}
            </button>
          );
        })}
      </div>

      {picked && (
        <div className="cal-panel">
          <div className="cal-panel-head">
            <div>
              <b>{Dates.date(picked)}</b>
              <Muted>
                {pickedHoliday ? `Holiday: ${pickedHoliday.name}` : pickedKind === "regular" ? `Usual ${serviceLabel(type)} day` : pickedKind === "extra" ? "Extra day opened" : pickedKind === "closed" ? "Closed for this scan" : `Not a usual ${serviceLabel(type)} day`}
                {" · "}{pickedList.length} booked{sd.capacity ? ` of ${sd.capacity}` : ""}
                {sd.capacity > 0 && pickedList.length > sd.capacity && <b className="bad-text"> · {pickedList.length - sd.capacity} over capacity</b>}
              </Muted>
            </div>
            {picked >= Dates.today() && !pickedHoliday && (
              <div className="cal-panel-actions">
                {pickedKind === "off" && <button className="btn-outline" disabled={busy} onClick={() => save({ extraDates: [...sd.extraDates, picked] }, "Extra day opened.")}>Open as extra day</button>}
                {pickedKind === "extra" && <button className="btn-outline" disabled={busy} onClick={() => save({ extraDates: sd.extraDates.filter((d) => !Dates.sameDay(d, picked)) }, "Extra day removed.")}>Remove extra day</button>}
                {pickedKind === "regular" && <button className="btn-outline" disabled={busy} onClick={() => save({ closedDates: [...sd.closedDates, picked] }, "Day closed for this scan.")}>Close this day</button>}
                {pickedKind === "closed" && <button className="btn-outline" disabled={busy} onClick={() => save({ closedDates: sd.closedDates.filter((d) => !Dates.sameDay(d, picked)) }, "Day reopened.")}>Reopen</button>}
                <button className="btn-outline" onClick={() => setAdding(true)}>Add patient</button>
                {pickedList.length > 0 && (
                  <button className="btn-outline" onClick={() => {
                    const name = worklistFileName(type, picked);
                    downloadText(name, worklistCsv(type, pickedList, personOf));
                    driver.audit("EXPORT_WORKLIST", { detail: `${name} (${pickedList.length} patients)` });
                  }}>Export worklist</button>
                )}
                {(pickedKind === "regular" || pickedKind === "extra") && waiting > 0 && (
                  <button onClick={() => onPlanOn(picked)}>Plan {waiting} waiting on this day</button>
                )}
              </div>
            )}
          </div>
          {pickedList.length === 0 && <Muted>No one planned on this day yet. Drag a patient from the list above onto this day.</Muted>}
          {pickedList.length > 0 && (
            <table className="table" style={{ marginTop: 8 }}>
              <tbody>
                {pickedList.map((a) => { const movable = canMove(a); return (
                  <tr key={a.id} draggable={movable} onDragStart={(e) => dragAppt(e, a)} className={`pl-row-planned ${movable ? "draggable" : ""}`}>
                    <td className="nowrap">{movable && <span className="drag-handle" aria-hidden>⠿ </span>}{movable ? <TimeEdit a={a} /> : Dates.time(a.dateTime)}</td>
                    <td>
                      <b>{a.patientName}</b><PriorityTag a={a} /> <MissingTag a={a} p={personOf(a)} />
                      {servingLine(personOf(a)) && <Muted>{servingLine(personOf(a))}</Muted>}
                    </td>
                    <td>{SERVICE_TYPES[a.type].category === "PET" ? (a.petCategory ? <span className="cat-tag">{PET_CATEGORY_LABEL[a.petCategory]}</span> : <span className="muted">Category not set</span>) : null}</td>
                    <td><StatusChip status={a.status} /></td>
                    <td className="nowrap">{a.requisitionUrl ? <OpenFileButton fileRef={a.requisitionUrl} label="Requisition" /> : <span className="muted">No form</span>}</td>
                    <td className="nowrap actions">
                      <NotesButton a={a} />
                      <button className="btn-outline" onClick={() => setEditing(a)}>Details</button>
                      {movable && <button className="btn-outline" onClick={() => setMoving(a)}>Move</button>}
                      {movable && <button className="btn-outline" onClick={() => setUnplanning(a)}>Unplan</button>}
                    </td>
                  </tr>
                ); })}
              </tbody>
            </table>
          )}
        </div>
      )}

      {unplanning && <UnplanDialog a={unplanning} onClose={() => setUnplanning(null)} />}
      {moving && <MoveDialog a={moving} day={moveTo} onClose={() => { setMoving(null); setMoveTo(0); }} />}
      {planning && <PlanDropDialog a={planning.a} day={planning.day} onClose={() => setPlanning(null)} />}
      {editing && <DetailsDialog a={editing} onClose={() => setEditing(null)} />}
      {adding && picked && <AddPatientDialog type={type} day={picked} onClose={() => setAdding(false)} />}
      <WeeklySettings key={type} type={type} />
    </Card>
  );
}

function WeeklySettings({ type }: { type: ServiceType }) {
  const { staff, run, busy } = useApp();
  const { rows: scanDays } = useCollection("scanDays");
  const sd = scanDayFor(type, scanDays);
  const [days, setDays] = useState<number[] | null>(null);
  const [cap, setCap] = useState<string | null>(null);
  const shownDays = days ?? sd.weekdays;
  const shownCap = cap ?? String(sd.capacity || "");
  const fdg = useFdgRules().rules;
  const dirty = days !== null || cap !== null;
  return (
    <div className="plan-bar">
      <Muted>Usual {serviceLabel(type)} days</Muted>
      <div className="chips" style={{ marginTop: 0 }}>
        {DAY_NAMES.map((label, i) => (
          <button type="button" key={label} className={`choice ${shownDays.includes(i + 1) ? "on" : ""}`}
            onClick={() => setDays(shownDays.includes(i + 1) ? shownDays.filter((x) => x !== i + 1) : [...shownDays, i + 1])}>
            {label}
          </button>
        ))}
      </div>
      {type === "PET_CT_FDG" ? (
        <span className="muted" title="FDG places per day are set by an Admin in Settings → FDG planning">
          {fdg.opdPerDay} OPD + {fdg.wardPerDay} ward/ICU a day (Settings → FDG planning)
        </span>
      ) : (
        <label className="row" style={{ marginTop: 0 }}>
          <Muted>Patients per day</Muted>
          <input type="number" min={0} style={{ width: 80 }} placeholder="No limit" value={shownCap} onChange={(e) => setCap(e.target.value)} />
        </label>
      )}
      <button
        disabled={busy || !dirty}
        onClick={async () => {
          if (await run(() => staff.saveScanDay({ ...sd, weekdays: shownDays, capacity: Math.max(0, Number(shownCap) || 0) }), "Scan days saved.")) { setDays(null); setCap(null); }
        }}
      >
        Save
      </button>
    </div>
  );
}

/** Moves one planned patient to another day; the patient is told gently, with the reason if given. */
function MoveDialog({ a, day: initialDay = 0, onClose }: { a: Appointment; day?: number; onClose: () => void }) {
  const { staff, run, busy } = useApp();
  const { rows: holidays } = useCollection("holidays");
  const { rows: scanDays } = useCollection("scanDays");
  const sd = scanDayFor(a.type, scanDays);
  const old = new Date(a.dateTime);
  const p = (n: number) => String(n).padStart(2, "0");
  const [day, setDay] = useState(initialDay ? Dates.toInput(initialDay) : "");
  const [time, setTime] = useState(`${p(old.getHours())}:${p(old.getMinutes())}`);
  const [reason, setReason] = useState("");
  const dayMs = day ? Dates.fromInput(day) : 0;
  const kind = dayMs ? dayKind(sd, dayMs) : null;
  const [hh, mm] = time.split(":").map(Number);
  const newAt = dayMs ? Dates.at(dayMs, hh || 0, mm || 0) : 0;
  return (
    <Modal title={`Move ${a.patientName}`} onClose={onClose}>
      <Muted>{serviceLabel(a.type)} · now {Dates.dateTime(a.dateTime)}</Muted>
      <div className="row">
        <label className="field" style={{ margin: 0 }}><span>New date</span>
          <input type="date" min={Dates.toInput(Date.now())} value={day} onChange={(e) => setDay(e.target.value)} />
        </label>
        <label className="field" style={{ margin: 0 }}><span>Time</span>
          <input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
        </label>
      </div>
      {kind && kind !== "regular" && kind !== "extra" && <div className="notice" style={{ marginTop: 10 }}>{kind === "closed" ? "This day is closed for this scan." : `Not a usual ${serviceLabel(a.type)} day.`}</div>}
      <label className="field"><span>Reason (optional, shown to the patient)</span>
        <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. tracer delivery delayed" />
      </label>
      {newAt > 0 && <Muted>The patient will be told: “{Messages.appointmentMoved(a, newAt, reason)[1]}”</Muted>}
      <div className="modal-actions">
        <button className="btn-outline" onClick={onClose}>Cancel</button>
        <button disabled={busy || !newAt} onClick={async () => { if (await run(() => staff.moveAppointment(a, newAt, reason, holidays), `Moved. ${a.patientName} has been told.`)) onClose(); }}>Move and tell patient</button>
      </div>
    </Modal>
  );
}

/** A waiting request dropped on a calendar day: pick a time and plan it. */
function PlanDropDialog({ a, day, onClose }: { a: Appointment; day: number; onClose: () => void }) {
  const { staff, run, busy } = useApp();
  const { rows: holidays } = useCollection("holidays");
  const { rows: doctors } = useCollection("doctors");
  const { rows: appts } = useCollection("appointments");
  const { rows: scanDays } = useCollection("scanDays");
  const sd = scanDayFor(a.type, scanDays);
  const [slot, setSlot] = useState(Dates.slots[0].join(":"));
  const [doctor, setDoctor] = useState("");
  const [hh, mm] = slot.split(":").map(Number);
  const when = Dates.at(day, hh, mm);
  const kind = dayKind(sd, day);
  const err = Rules.validateDate(day, holidays);
  const booked = appts.filter((x) => x.type === a.type && x.dateTime > 0 && Dates.sameDay(x.dateTime, day) && x.status !== "CANCELLED" && x.status !== "NO_SHOW").length;
  return (
    <Modal title={`Plan ${a.patientName}`} onClose={onClose}>
      <Muted>{serviceLabel(a.type)} on {Dates.date(day)} · {booked}{sd.capacity ? `/${sd.capacity}` : ""} booked</Muted>
      <div className="row">
        <TimeSelect value={slot} onChange={setSlot} />
        <select value={doctor} onChange={(e) => setDoctor(e.target.value)} aria-label="Doctor">
          <option value="">Doctor (optional)</option>
          {[...doctors].sort((x, y) => x.name.localeCompare(y.name)).map((d) => <option key={d.id} value={d.name}>{d.name}</option>)}
        </select>
      </div>
      {err && <div className="error">{err}</div>}
      {!err && (kind === "off" || kind === "closed") && <div className="notice" style={{ marginTop: 10 }}>Not a usual {serviceLabel(a.type)} day.</div>}
      {!err && sd.capacity > 0 && booked >= sd.capacity && <div className="notice" style={{ marginTop: 10 }}>This goes over the limit of {sd.capacity}.</div>}
      <div className="modal-actions">
        <button className="btn-outline" onClick={onClose}>Cancel</button>
        <button disabled={busy || !!err} onClick={async () => { if (await run(() => staff.plan([a], when, doctor, holidays), `Planned for ${Dates.dateTime(when)}. ${a.patientName} has been told.`)) onClose(); }}>Plan and notify</button>
      </div>
    </Modal>
  );
}

/** Takes a planned patient off their date and back onto the "to be planned" list; the patient is told gently. */
export function UnplanDialog({ a, onClose }: { a: Appointment; onClose: () => void }) {
  const { staff, run, busy } = useApp();
  const [reason, setReason] = useState("");
  return (
    <Modal title={`Unplan ${a.patientName}`} onClose={onClose}>
      <Muted>{serviceLabel(a.type)} · now {Dates.dateTime(a.dateTime)}</Muted>
      <p>{a.patientName} goes back to the <span className="pl-badge pl-unplanned">Unplanned</span> list, ready to be given a new date. The old time is offered to others waiting for the same scan.</p>
      <label className="field"><span>Reason (optional, shown to the patient)</span>
        <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. reports awaited" />
      </label>
      {a.patientId ? <Muted>The patient will be told: “{Messages.appointmentUnplanned(a, reason)[1]}”</Muted> : <Muted>This patient has no app, so please tell them by phone.</Muted>}
      <div className="modal-actions">
        <button className="btn-outline" onClick={onClose}>Cancel</button>
        <button disabled={busy} onClick={async () => { if (await run(() => staff.unplan(a, reason), `${a.patientName} is back on the to-be-planned list.`)) onClose(); }}>Unplan</button>
      </div>
    </Modal>
  );
}

/**
 * Reporting time for any planned patient, changeable in place (same day), to any time. Typing does not save
 * half a time: the change is asked about once the box is left (or Enter is pressed), and the patient is told.
 */
export function TimeEdit({ a }: { a: Appointment }) {
  const { staff, run, busy } = useApp();
  const d = new Date(a.dateTime);
  const p = (n: number) => String(n).padStart(2, "0");
  const value = `${p(d.getHours())}:${p(d.getMinutes())}`;
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    const v = draft; setDraft(null);
    if (!v) return;
    const [hh, mm] = v.split(":").map(Number);
    if (Number.isNaN(hh)) return;
    const at = Dates.at(Dates.startOfDay(a.dateTime), hh, mm || 0);
    if (at !== a.dateTime) ask({ title: `Change ${a.patientName}'s time to ${Dates.time(at)}?`, text: "The date stays the same. The patient is told.", ok: "Change time" })
      .then((y) => y && run(() => staff.setTime(a, at), `Time changed to ${Dates.time(at)}. ${a.patientName} has been told.`));
  };
  return (
    <input
      type="time" className="time-edit" value={draft ?? value} disabled={busy} aria-label={`Reporting time for ${a.patientName}`}
      title="Change the reporting time to any time (the patient is told)"
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); (e.target as HTMLInputElement).blur(); } if (e.key === "Escape") setDraft(null); }}
    />
  );
}
