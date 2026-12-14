import { useState } from "react";
import { useApp, useCollection } from "../data";
import { ChangeRequest, Dates, REQUEST_KIND_LABEL, REQUEST_STATUS_LABEL, serviceLabel } from "../model";
import { Card, Empty, Muted, Section, ask, shortDate } from "../ui";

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
          <Card>
            <div className="table-scroll"><table className="table dense">
              <thead><tr><th>Patient</th><th>Preferred</th><th>Doctor</th><th>Note from patient</th><th /></tr></thead>
              <tbody>
                {bookings.map((a) => (
                  <tr key={a.id}>
                    <td className="nowrap"><b>{a.patientName}</b>{a.type !== "OPD_CONSULT" && <Muted>{serviceLabel(a.type)}</Muted>}</td>
                    <td className="nowrap">{shortDate(a.dateTime)} · {Dates.time(a.dateTime)}</td>
                    <td className="nowrap">{a.doctorName || <span className="muted">Any doctor</span>}</td>
                    <td className="muted wrap-cell">{a.notes}</td>
                    <td className="actions">
                      <button className="btn-sm" disabled={busy} onClick={() => run(() => staff.setStatus(a, "CONFIRMED"), "Confirmed. The patient has been told.")}>Confirm</button>
                      <button className="btn-sm btn-outline" disabled={busy} onClick={() => ask({ title: `Decline ${a.patientName}'s request?`, text: "The patient is told gently.", ok: "Decline", cancel: "Keep", danger: true }).then((y) => y && run(() => staff.setStatus(a, "CANCELLED"), "Declined. The patient has been told gently."))}>Decline</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table></div>
          </Card>
        )}
      </Section>

      <Section title="Change requests" count={pending.length}>
        {pending.length === 0 ? <Empty>Nothing waiting.</Empty> : (
          <Card>
            <div className="table-scroll"><table className="table dense">
              <thead><tr><th>Patient</th><th>Asks for</th><th>Reason</th><th>Note to patient (optional)</th><th /></tr></thead>
              <tbody>{pending.map((r) => <ChangeRequestRow key={r.id} r={r} />)}</tbody>
            </table></div>
          </Card>
        )}
      </Section>

      {resolved.length > 0 && (
        <Section title="Recently resolved">
          <Card>
            <table className="table dense">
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

/** One line per change request: what the patient asks, why, a short note back and Approve / Decline. */
function ChangeRequestRow({ r }: { r: ChangeRequest }) {
  const { staff, run, busy } = useApp();
  const [note, setNote] = useState("");
  const what = r.kind === "RESCHEDULE" && r.preferredDate > 0 ? <>Move to <b>{shortDate(r.preferredDate)}</b></>
    : r.kind === "CHANGE_DOCTOR" ? <>See <b>{r.newDoctorName}</b> <span className="muted">(same time)</span></>
    : REQUEST_KIND_LABEL[r.kind];
  return (
    <tr>
      <td className="nowrap"><b>{r.patientName}</b><span className="muted clip">{r.appointmentLabel}</span></td>
      <td className="nowrap"><span className="chip chip-requested">{REQUEST_KIND_LABEL[r.kind]}</span>{r.kind === "RESCHEDULE" || r.kind === "CHANGE_DOCTOR" ? <div className="req-what">{what}</div> : null}</td>
      <td className="wrap-cell">{r.reason || <span className="muted">No reason given</span>}<span className="muted clip">Sent {shortDate(r.createdAt)}, {Dates.time(r.createdAt)}</span></td>
      <td className="note-cell"><input aria-label={`Note to ${r.patientName} (optional)`} placeholder="Optional" value={note} onChange={(e) => setNote(e.target.value)} /></td>
      <td className="actions">
        <button className="btn-sm" disabled={busy} onClick={() => run(() => staff.resolveRequest(r, true, note.trim()), "Approved. The appointment and the patient are updated.")}>Approve</button>
        <button className="btn-sm btn-outline" disabled={busy} onClick={() => run(() => staff.resolveRequest(r, false, note.trim()), "Declined. The patient has been told.")}>Decline</button>
      </td>
    </tr>
  );
}
