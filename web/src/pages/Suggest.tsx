import { useMemo, useState } from "react";
import { useApp, useCollection } from "../data";
import { Appointment, Dates, PET_CATEGORY_LABEL, Source, scanDayFor } from "../model";
import { DEFAULT_TIME, POOL_LABEL, Suggestion, poolCapacity, suggestFdgDates, FDG_PER_DAY } from "../fdgSuggest";
import { Card, Empty, Modal, Muted, PriorityFields, PriorityTag, shortDate } from "../ui";
import { dragAppt } from "./Calendar";

/** Live suggestions for every waiting FDG patient. Recomputed whenever anything changes (e.g. a cancellation). */
export function useFdgSuggestions() {
  const { rows: appts } = useCollection("appointments");
  const { rows: scanDays } = useCollection("scanDays");
  const { rows: holidays } = useCollection("holidays");
  return useMemo(() => {
    const sd = scanDayFor("PET_CT_FDG", scanDays);
    const list = suggestFdgDates({ waiting: appts, appointments: appts, scanDay: sd, holidays, today: Dates.today() });
    return { list, byId: new Map(list.map((s) => [s.appointmentId, s])), perDay: sd.capacity > 0 ? sd.capacity : FDG_PER_DAY };
  }, [appts, scanDays, holidays]);
}

/** Violet badge: "Suggested Wed, 16 Dec 2026". */
export function SuggestedBadge({ s, short }: { s: Suggestion | undefined; short?: boolean }) {
  if (!s) return null;
  if (!s.day) return <span className="pl-badge pl-suggest-problem" title={s.problem}>{short ? "No fit" : "No date fits"}</span>;
  if (short) return <span className="pl-badge pl-suggested" title={`Suggested ${Dates.date(s.day)}. Not booked: confirm it in Suggested FDG dates.`}>✦ {shortDate(s.day)}</span>;
  return <span className="pl-badge pl-suggested" title="Suggested date. Confirm it in Suggested FDG dates.">Suggested {Dates.date(s.day)}</span>;
}

/**
 * "Suggested FDG dates": each waiting FDG patient gets a suggested day and time. Nothing changes until staff
 * press Confirm (one patient) or Confirm all; then each patient is told, as with any planned date.
 */
export function FdgSuggestions({ onDragType }: { onDragType?: (a: Appointment) => void }) {
  const { staff, run, busy } = useApp();
  const { rows: appts } = useCollection("appointments");
  const { rows: holidays } = useCollection("holidays");
  const { list, perDay } = useFdgSuggestions();
  const [editing, setEditing] = useState<Appointment | null>(null);
  /** Reporting time staff picked for a patient, "h:m". Default 8:30 AM: every FDG patient comes in the morning. */
  const [timeFor, setTimeFor] = useState<Record<string, string>>({});
  const timeOf = (a: Appointment, s: Suggestion) => {
    const [h, m] = (timeFor[a.id] ?? DEFAULT_TIME.join(":")).split(":").map(Number);
    return Dates.at(s.day, h, m);
  };
  const byId = new Map(appts.map((a) => [a.id, a]));
  const rows = list.map((s) => ({ s, a: byId.get(s.appointmentId)! })).filter((r) => r.a);
  const ok = rows.filter((r) => r.s.day > 0).sort((x, y) => x.s.dateTime - y.s.dateTime);
  const stuck = rows.filter((r) => !r.s.day);
  const days = [...new Set(ok.map((r) => r.s.day))];
  const cap = poolCapacity(perDay);
  const confirm = (items: typeof ok) =>
    run(() => staff.confirmSuggestions(items.map(({ a, s }) => ({ a, dateTime: timeOf(a, s) })), holidays),
      items.length === 1 ? `Planned ${items[0].a.patientName} for ${Dates.dateTime(timeOf(items[0].a, items[0].s))}. They have been told.` : `Planned ${items.length} patients. Each has been told.`);

  return (
    <Card>
      <div className="board-head">
        <Muted>
          Each FDG day has {perDay} places: {cap.OPD} for OPD and {cap.WARD} for ward / ICU. ICU goes first in its pool, then by category
          (fresh case, recurrence, interim, follow-up), waiting days and the urgent flag. From the day before, places one pool hasn't used go to the other.
          Drag a patient onto a calendar day to plan another day. Only the date is suggested: everyone is asked for 8:30 AM unless you pick another time. Nothing is booked until you confirm.
        </Muted>
        {ok.length > 1 && <button disabled={busy} onClick={() => window.confirm(`Confirm all ${ok.length} suggested dates? Each patient will be told.`) && confirm(ok)}>Confirm all {ok.length}</button>}
      </div>
      {rows.length === 0 ? <Empty>No FDG patients waiting for a date.</Empty> : (
        <div className="plan-list">
          <table className="table zebra">
            <thead><tr><th>Suggested</th><th>Patient</th><th>Pool</th><th>Category</th><th>Why this order</th><th /></tr></thead>
            <tbody>
              {days.map((d) => ok.filter((r) => r.s.day === d).map(({ s, a }, i, arr) => (
                <tr key={a.id} className="pl-row-suggested draggable" draggable onDragStart={(e) => { dragAppt(e, a); onDragType?.(a); }} title="Drag onto a day in the calendar to plan on another day">
                  <td className="nowrap">
                    {i === 0 && <><span className="pl-badge pl-suggested">{Dates.date(d)}</span><Muted>{arr.length} suggested</Muted></>}
                  </td>
                  <SuggestCells s={s} a={a} />
                  <td className="actions nowrap">
                    <select value={timeFor[a.id] ?? DEFAULT_TIME.join(":")} onChange={(e) => setTimeFor({ ...timeFor, [a.id]: e.target.value })} aria-label={`Reporting time for ${a.patientName}`}>
                      {Dates.slots.map((t) => <option key={t.join(":")} value={t.join(":")}>{Dates.slotLabel(t)}</option>)}
                    </select>
                    <button disabled={busy} onClick={() => confirm([{ s, a }])}>Confirm</button>
                    <button className="btn-text" onClick={() => setEditing(a)}>Limits</button>
                  </td>
                </tr>
              )))}
              {stuck.map(({ s, a }) => (
                <tr key={a.id} className="pl-row-suggested draggable" draggable onDragStart={(e) => { dragAppt(e, a); onDragType?.(a); }}>
                  <td><span className="pl-badge pl-suggest-problem">No date fits</span></td>
                  <SuggestCells s={s} a={a} />
                  <td className="actions"><button className="btn-text" onClick={() => setEditing(a)}>Limits</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {stuck.length > 0 && <p className="waiting-note">⚠ {stuck.map((r) => `${r.a.patientName}: ${r.s.problem}`).join(" ")}</p>}
      {editing && <LimitsDialog a={editing} onClose={() => setEditing(null)} />}
    </Card>
  );
}

function SuggestCells({ s, a }: { s: Suggestion; a: Appointment }) {
  return (
    <>
      <td><b>{a.patientName}</b><PriorityTag a={a} />{limitsLine(a) && <Muted>{limitsLine(a)}</Muted>}</td>
      <td className="nowrap">{POOL_LABEL[s.pool]}{s.spill && <Muted>Released place</Muted>}</td>
      <td>{a.petCategory ? <span className="cat-tag">{PET_CATEGORY_LABEL[a.petCategory]}</span> : <span className="muted">Not set</span>}</td>
      <td>{s.reasons.map((r) => <div key={r} className="muted">{r}</div>)}</td>
    </>
  );
}

function limitsLine(a: Appointment) {
  return [
    a.dischargeBy ? `Discharge ${Dates.date(a.dischargeBy)}` : "",
    a.notBefore ? `Not before ${Dates.date(a.notBefore)}` : "",
    a.unavailableDates?.length ? `Can't come ${a.unavailableDates.map((d) => Dates.date(d)).join(", ")}` : "",
  ].filter(Boolean).join(" · ");
}

/** Where the patient is, the urgent reason, and the dates the suggestion must respect. */
function LimitsDialog({ a, onClose }: { a: Appointment; onClose: () => void }) {
  const { staff, run, busy } = useApp();
  const [source, setSource] = useState<Source>(a.source);
  const [reason, setReason] = useState(a.priorityReason);
  const [discharge, setDischarge] = useState(a.dischargeBy ? Dates.toInput(a.dischargeBy) : "");
  const [notBefore, setNotBefore] = useState(a.notBefore ? Dates.toInput(a.notBefore) : "");
  const [away, setAway] = useState<number[]>(a.unavailableDates ?? []);
  const [awayPick, setAwayPick] = useState("");
  const save = async () => {
    const ok = await run(async () => {
      if (source !== a.source || reason.trim() !== a.priorityReason) await staff.setPriority(a, source, reason.trim());
      await staff.setPlanLimits(a, {
        dischargeBy: source !== "OPD" && discharge ? Dates.fromInput(discharge) : 0,
        notBefore: notBefore ? Dates.fromInput(notBefore) : 0,
        unavailableDates: away.filter((d) => d >= Dates.today()).sort((x, y) => x - y),
      });
    }, "Saved. The suggestion has been worked out again.");
    if (ok) onClose();
  };
  return (
    <Modal title={`Planning limits: ${a.patientName}`} onClose={onClose}>
      <PriorityFields source={source} reason={reason} onSource={setSource} onReason={setReason} />
      <Muted>A reason for priority marks the patient as urgent (+50).</Muted>
      {source !== "OPD" && (
        <label className="field"><span>Expected discharge (scan must be on or before)</span>
          <input type="date" value={discharge} min={Dates.toInput(Date.now())} onChange={(e) => setDischarge(e.target.value)} />
        </label>
      )}
      <label className="field"><span>Not before (e.g. after chemotherapy)</span>
        <input type="date" value={notBefore} min={Dates.toInput(Date.now())} onChange={(e) => setNotBefore(e.target.value)} />
      </label>
      <div className="field"><span>Days the patient can't come</span>
        <div className="row" style={{ marginTop: 0 }}>
          <input type="date" value={awayPick} min={Dates.toInput(Date.now())} onChange={(e) => setAwayPick(e.target.value)} aria-label="Day the patient can't come" />
          <button className="btn-outline" disabled={!awayPick} onClick={() => { const d = Dates.fromInput(awayPick); if (!away.includes(d)) setAway([...away, d]); setAwayPick(""); }}>Add</button>
        </div>
        <div className="chips">
          {away.sort((x, y) => x - y).map((d) => (
            <button key={d} className="chip" onClick={() => setAway(away.filter((x) => x !== d))} title="Remove">{Dates.date(d)} ✕</button>
          ))}
        </div>
      </div>
      <div className="modal-actions">
        <button className="btn-outline" onClick={onClose}>Cancel</button>
        <button disabled={busy} onClick={save}>Save</button>
      </div>
    </Modal>
  );
}
