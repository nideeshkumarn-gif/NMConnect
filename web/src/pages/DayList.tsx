import { useState } from "react";
import { useApp, useCollection } from "../data";
import { Appointment, Dates, serviceLabel } from "../model";
import { Badge, Card, Empty, Muted, PriorityTag, ScanName, Section, StatusChip, Sym , ask } from "../ui";
import { MobilityChip, usePeople } from "./Patients";
import { PublishReport } from "./PublishReport";
import { NotesButton } from "./Team";
import { useStaffList } from "../team";
import { withTitle } from "../staffRoles";

export function DayList() {
  const { staff, run, busy } = useApp();
  const { rows: appts, loading } = useCollection("appointments");
  const { people } = usePeople();
  const staffList = useStaffList();
  /** "by Arun Kumar · Technologist" for the last status change, when we know who made it. */
  const byWhom = (a: Appointment) => {
    const m = a.statusBy ? staffList.find((x) => x.uid === a.statusBy) : undefined;
    return m ? `by ${withTitle(m.name, m.staffRole)}` : "";
  };
  const [day, setDay] = useState(Dates.today());
  const [reportFor, setReportFor] = useState<Appointment | null>(null);

  const ofDay = appts.filter((a) => Dates.sameDay(a.dateTime, day));
  const list = ofDay.filter((a) => a.status !== "CANCELLED").sort((a, b) => a.dateTime - b.dateTime);
  const toReport = appts.filter((a) => a.status === "COMPLETED").sort((a, b) => a.dateTime - b.dateTime);
  const nextToken = Math.max(0, ...ofDay.map((a) => a.queueNumber)) + 1;
  const waiting = list.filter((a) => a.status === "CHECKED_IN").length;
  const done = list.filter((a) => a.status === "COMPLETED" || a.status === "REPORT_READY").length;
  const isToday = day === Dates.today();

  const actions = (a: Appointment) => {
    switch (a.status) {
      case "REQUESTED":
        return (
          <>
            <button disabled={busy} onClick={() => run(() => staff.setStatus(a, "CONFIRMED"), "Confirmed. The patient has been told.")}>Confirm</button>
            <button disabled={busy} className="btn-outline" onClick={() => ask({ title: `Decline ${a.patientName}'s ${serviceLabel(a.type)}?`, text: "The patient is told gently.", ok: "Decline", cancel: "Keep", danger: true }).then((y) => y && run(() => staff.setStatus(a, "CANCELLED"), "Declined. The patient has been told gently."))}>Decline</button>
          </>
        );
      case "CONFIRMED":
        return (
          <>
            <button disabled={busy} onClick={() => run(() => staff.setStatus(a, "CHECKED_IN", nextToken), `Checked in with token ${nextToken}.`)}>Check in</button>
            <button disabled={busy} className="btn-outline" onClick={() => ask({ title: `Mark ${a.patientName} as a no-show?`, text: "They did not come for their appointment.", ok: "No-show" }).then((y) => y && run(() => staff.setStatus(a, "NO_SHOW")))}>No-show</button>
          </>
        );
      case "CHECKED_IN":
        return <button disabled={busy} onClick={() => run(() => staff.setStatus(a, "COMPLETED"), "Marked done.")}>Mark done</button>;
      case "COMPLETED":
        return <button disabled={busy} onClick={() => setReportFor(a)}>Publish report</button>;
      default:
        return null;
    }
  };

  return (
    <>
      <div className="daybar">
        <button className="btn-outline icon" onClick={() => setDay(Dates.addDays(day, -1))} aria-label="Previous day">‹</button>
        <h1>{isToday ? "Today, " : ""}{Dates.date(day)}</h1>
        <button className="btn-outline icon" onClick={() => setDay(Dates.addDays(day, 1))} aria-label="Next day">›</button>
        <input type="date" value={Dates.toInput(day)} onChange={(e) => e.target.value && setDay(Dates.fromInput(e.target.value))} aria-label="Pick a date" />
        {!isToday && <button className="btn-text" onClick={() => setDay(Dates.today())}>Back to today</button>}
      </div>

      <div className="stats">
        <div className="stat"><b>{list.length}</b><span>booked</span></div>
        <div className="stat stat-honey"><b>{waiting}</b><span>waiting</span></div>
        <div className="stat stat-sage"><b>{done}</b><span>done</span></div>
      </div>
      <div className="pl-legend" aria-label="Key to symbols">
        <span><Badge sym="icu" tone="bad" label="ICU patient" />ICU</span>
        <span><Badge sym="ward" tone="warn" label="Ward patient" />Ward</span>
        <span><Badge sym="flag" tone="bad" label="Priority reason" />Priority</span>
        <span><Badge sym="wheelchair" tone="warn" label="Wheelchair" />Wheelchair</span>
        <span><Badge sym="bed" tone="bad" label="Bed-ridden" />Bed-ridden</span>
        <span><Badge sym="check" tone="ok" label="Patient confirmed" />Patient confirmed</span>
        <span><i className="legend-sym"><Sym name="note" /></i>Notes</span>
      </div>

      <Card>
        {loading ? <Empty>Loading…</Empty> : list.length === 0 ? <Empty>No appointments on this day.</Empty> : (
          <table className="table">
            <thead>
              <tr><th>Time</th><th>Token</th><th>Patient</th><th>Service</th><th>Doctor</th><th>Status</th><th /></tr>
            </thead>
            <tbody>
              {list.map((a) => (
                <tr key={a.id} className={a.status === "CHECKED_IN" ? "row-hl" : ""}>
                  <td className="nowrap">{Dates.time(a.dateTime)}</td>
                  <td>{a.queueNumber > 0 ? a.queueNumber : ""}</td>
                  <td>
                    <b>{a.patientName}</b><PriorityTag a={a} icons />
                    {(() => { const p = people.find((x) => x.id && x.id === a.personId); return p && p.mobility !== "WALKING" ? <> <MobilityChip m={p.mobility} icon /></> : null; })()}
                    {a.status === "CONFIRMED" && a.patientConfirmedAt > 0 && <> <Badge sym="check" tone="ok" label="Patient confirmed they are coming" /></>}
                    {a.notes && <Muted>{a.notes}</Muted>}
                  </td>
                  <td><ScanName type={a.type} /></td>
                  <td className="nowrap">{a.doctorName}</td>
                  <td><StatusChip status={a.status} />{byWhom(a) && <Muted>{byWhom(a)}</Muted>}</td>
                  <td className="actions">{actions(a)} <NotesButton a={a} icon /></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      {toReport.length > 0 && (
        <Section title="Awaiting report" count={toReport.length}>
          <Card>
            <table className="table">
              <tbody>
                {toReport.map((a) => (
                  <tr key={a.id}>
                    <td className="nowrap">{Dates.date(a.dateTime)}</td>
                    <td><b>{a.patientName}</b></td>
                    <td><ScanName type={a.type} /></td>
                    <td className="actions"><button onClick={() => setReportFor(a)}>Publish report</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </Section>
      )}

      {reportFor && <PublishReport appointment={reportFor} onClose={() => setReportFor(null)} />}
    </>
  );
}
