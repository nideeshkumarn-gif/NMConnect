import { useState } from "react";
import { useApp, useCollection } from "../data";
import { ChangeRequest, Dates, REQUEST_KIND_LABEL, REQUEST_STATUS_LABEL, serviceLabel } from "../model";
import { Card, Empty, Muted, Section , ask } from "../ui";

export function Requests() {
  const { staff, run, busy } = useApp();
  const { rows: appts } = useCollection("appointments");
  const { rows: requests } = useCollection("changeRequests");
  const bookings = appts.filter((a) => a.status === "REQUESTED" && a.dateTime > 0).sort((a, b) => a.dateTime - b.dateTime);
  const sorted = [...requests].sort((a, b) => b.createdAt - a.createdAt);
  const pending = sorted.filter((r) => r.status === "PENDING");
  const resolved = sorted.filter((r) => r.status !== "PENDING").slice(0, 30);

  return (
    <>
      <h1>Requests</h1>
      <Section title="New OPD requests" count={bookings.length}>
        {bookings.length === 0 ? <Empty>No new OPD requests. Scan requests are under Scan planning.</Empty> : (
          <div className="grid">
            {bookings.map((a) => (
              <Card key={a.id}>
                <b>{a.patientName}</b>
                <div>{serviceLabel(a.type)}</div>
                <div>Preferred: {Dates.dateTime(a.dateTime)}</div>
                {a.doctorName && <div>With {a.doctorName}</div>}
                {a.notes && <Muted>{a.notes}</Muted>}
                <div className="row">
                  <button disabled={busy} onClick={() => run(() => staff.setStatus(a, "CONFIRMED"), "Confirmed. The patient has been told.")}>Confirm</button>
                  <button disabled={busy} className="btn-outline" onClick={() => ask({ title: `Decline ${a.patientName}'s request?`, text: "The patient is told gently.", ok: "Decline", cancel: "Keep", danger: true }).then((y) => y && run(() => staff.setStatus(a, "CANCELLED"), "Declined. The patient has been told gently."))}>Decline</button>
                </div>
              </Card>
            ))}
          </div>
        )}
      </Section>

      <Section title="Change requests" count={pending.length}>
        {pending.length === 0 ? <Empty>Nothing waiting.</Empty> : (
          <div className="grid">{pending.map((r) => <ChangeRequestCard key={r.id} r={r} />)}</div>
        )}
      </Section>

      {resolved.length > 0 && (
        <Section title="Recently resolved">
          <Card>
            <table className="table">
              <tbody>
                {resolved.map((r) => (
                  <tr key={r.id}>
                    <td className="nowrap">{Dates.date(r.createdAt)}</td>
                    <td><b>{r.patientName}</b></td>
                    <td>{REQUEST_KIND_LABEL[r.kind]} · {r.appointmentLabel}</td>
                    <td><span className={`chip ${r.status === "APPROVED" ? "chip-completed" : "chip-cancelled"}`}>{REQUEST_STATUS_LABEL[r.status]}</span></td>
                    <td className="muted">{r.staffNote}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </Section>
      )}
    </>
  );
}

function ChangeRequestCard({ r }: { r: ChangeRequest }) {
  const { staff, run, busy } = useApp();
  const [note, setNote] = useState("");
  return (
    <Card highlight>
      <b>{r.patientName}: {REQUEST_KIND_LABEL[r.kind]}</b>
      <div>{r.appointmentLabel}</div>
      {r.kind === "RESCHEDULE" && r.preferredDate > 0 && <div>Preferred new date: <b>{Dates.date(r.preferredDate)}</b></div>}
      {r.kind === "CHANGE_DOCTOR" && <div>Would like to see: <b>{r.newDoctorName}</b> (same date and time)</div>}
      {r.reason && <Muted>Reason: {r.reason}</Muted>}
      <Muted>Sent {Dates.dateTime(r.createdAt)}</Muted>
      <label className="field">
        <span>Note to patient (optional)</span>
        <input value={note} onChange={(e) => setNote(e.target.value)} />
      </label>
      <div className="row">
        <button disabled={busy} onClick={() => run(() => staff.resolveRequest(r, true, note.trim()), "Approved. The appointment and the patient are updated.")}>Approve</button>
        <button disabled={busy} className="btn-outline" onClick={() => run(() => staff.resolveRequest(r, false, note.trim()), "Declined. The patient has been told.")}>Decline</button>
      </div>
    </Card>
  );
}
