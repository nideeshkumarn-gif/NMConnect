import { useState } from "react";
import { useApp, useCollection } from "../data";
import {
  Appointment, DAY_NAMES, Dates, SERVICE_TYPES, ServiceType, dayKind, isScan, scanDayFor, serviceLabel,
} from "../model";
import { Card, Muted, OpenFileButton, PriorityTag, StatusChip } from "../ui";
import { isFor, servingLine, usePeople } from "./Patients";

export const SCAN_TYPES = (Object.keys(SERVICE_TYPES) as ServiceType[]).filter(isScan);
const counted = (a: Appointment) => a.dateTime > 0 && a.status !== "CANCELLED" && a.status !== "NO_SHOW";

/**
 * Month view of the days a scan runs: the usual weekdays (FDG: Mon, Wed, Fri), extra days opened
 * for load, and closed days, with how many are booked on each.
 */
export function PlanningCalendar({ type, onType, waiting, onPlanOn }: {
  type: ServiceType; onType: (t: ServiceType) => void; waiting: number; onPlanOn: (day: number) => void;
}) {
  const { staff, run, busy } = useApp();
  const { rows: appts } = useCollection("appointments");
  const { rows: scanDays } = useCollection("scanDays");
  const { rows: holidays } = useCollection("holidays");
  const { people } = usePeople();
  const [month, setMonth] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1).getTime(); });
  const [picked, setPicked] = useState<number | null>(null);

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
      <div className="cal-head">
        <select value={type} onChange={(e) => { onType(e.target.value as ServiceType); setPicked(null); }} aria-label="Scan">
          {SCAN_TYPES.map((t) => <option key={t} value={t}>{serviceLabel(t)}</option>)}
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
          const full = sd.capacity > 0 && n >= sd.capacity;
          return (
            <button
              key={day}
              type="button"
              className={`cal-day k-${holiday ? "closed" : kind} ${past ? "past" : ""} ${picked === day ? "sel" : ""} ${day === Dates.today() ? "today" : ""}`}
              onClick={() => setPicked(day)}
            >
              <span className="cal-num">{new Date(day).getDate()}</span>
              {holiday ? <small>{holiday.name}</small> : kind === "extra" ? <small>Extra</small> : kind === "closed" ? <small>Closed</small> : null}
              {n > 0 && <span className={`cal-count ${full ? "full" : ""}`}>{n}{sd.capacity ? `/${sd.capacity}` : ""}</span>}
            </button>
          );
        })}
      </div>

      {picked && (
        <div className="cal-panel">
          <div className="row between">
            <div>
              <b>{Dates.date(picked)}</b>
              <Muted>
                {pickedHoliday ? `Holiday: ${pickedHoliday.name}` : pickedKind === "regular" ? `Usual ${serviceLabel(type)} day` : pickedKind === "extra" ? "Extra day opened" : pickedKind === "closed" ? "Closed for this scan" : `Not a usual ${serviceLabel(type)} day`}
                {" · "}{pickedList.length} booked{sd.capacity ? ` of ${sd.capacity}` : ""}
              </Muted>
            </div>
            {picked >= Dates.today() && !pickedHoliday && (
              <div className="row" style={{ marginTop: 0 }}>
                {pickedKind === "off" && <button className="btn-outline" disabled={busy} onClick={() => save({ extraDates: [...sd.extraDates, picked] }, "Extra day opened.")}>Open as extra day</button>}
                {pickedKind === "extra" && <button className="btn-outline" disabled={busy} onClick={() => save({ extraDates: sd.extraDates.filter((d) => !Dates.sameDay(d, picked)) }, "Extra day removed.")}>Remove extra day</button>}
                {pickedKind === "regular" && <button className="btn-outline" disabled={busy} onClick={() => save({ closedDates: [...sd.closedDates, picked] }, "Day closed for this scan.")}>Close this day</button>}
                {pickedKind === "closed" && <button className="btn-outline" disabled={busy} onClick={() => save({ closedDates: sd.closedDates.filter((d) => !Dates.sameDay(d, picked)) }, "Day reopened.")}>Reopen</button>}
                {(pickedKind === "regular" || pickedKind === "extra") && waiting > 0 && (
                  <button onClick={() => onPlanOn(picked)}>Plan {waiting} waiting on this day</button>
                )}
              </div>
            )}
          </div>
          {pickedList.length > 0 && (
            <table className="table" style={{ marginTop: 8 }}>
              <tbody>
                {pickedList.map((a) => (
                  <tr key={a.id}>
                    <td className="nowrap">{Dates.time(a.dateTime)}</td>
                    <td>
                      <b>{a.patientName}</b><PriorityTag a={a} />
                      {servingLine(people.find((p) => isFor(a, p))) && <Muted>{servingLine(people.find((p) => isFor(a, p)))}</Muted>}
                    </td>
                    <td>{a.doctorName}</td>
                    <td><StatusChip status={a.status} /></td>
                    <td className="nowrap">{a.requisitionUrl ? <OpenFileButton fileRef={a.requisitionUrl} label="Requisition" /> : <span className="muted">No form</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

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
      <label className="row" style={{ marginTop: 0 }}>
        <Muted>Patients per day</Muted>
        <input type="number" min={0} style={{ width: 80 }} placeholder="No limit" value={shownCap} onChange={(e) => setCap(e.target.value)} />
      </label>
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
