import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useApp, useCollection } from "../data";
import { Appointment, Dates, PERSON_CATEGORY_LABEL, PET_CATEGORY_LABEL, RELATION_LABEL, SERVICE_TYPES, SOURCE_LABEL, isScan, serviceLabel } from "../model";
import { Modal } from "../ui";
import { ageSex } from "./PlanList";
import { isFor, usePeople } from "./Patients";

type Kind = "ALL" | "PET" | "GAMMA";

/** Picks a date range and prints the scan schedule as a sheet for the HoD to review. */
export function PrintScheduleDialog({ onClose }: { onClose: () => void }) {
  const today = Dates.today();
  const [from, setFrom] = useState(Dates.toInput(Dates.addDays(today, 1)));
  const [to, setTo] = useState(Dates.toInput(Dates.addDays(today, 7)));
  const [kind, setKind] = useState<Kind>("ALL");
  const [printing, setPrinting] = useState(false);
  return (
    <Modal title="Print appointment schedule" onClose={onClose}>
      <div className="row">
        <label className="field" style={{ margin: 0 }}><span>From</span><input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
        <label className="field" style={{ margin: 0 }}><span>To</span><input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} /></label>
        <label className="field" style={{ margin: 0 }}><span>Scans</span>
          <select value={kind} onChange={(e) => setKind(e.target.value as Kind)}>
            <option value="ALL">PET and gamma</option><option value="PET">PET only</option><option value="GAMMA">Gamma only</option>
          </select>
        </label>
      </div>
      <div className="modal-actions">
        <button className="btn-outline" onClick={onClose}>Cancel</button>
        <button disabled={!from || !to} onClick={() => setPrinting(true)}>Print</button>
      </div>
      {printing && <Sheet from={Dates.fromInput(from)} to={Dates.fromInput(to)} kind={kind} onDone={() => setPrinting(false)} />}
    </Modal>
  );
}

function Sheet({ from, to, kind, onDone }: { from: number; to: number; kind: Kind; onDone: () => void }) {
  const { user, driver } = useApp();
  const { rows: appts } = useCollection("appointments");
  const { people } = usePeople();
  const done = useRef(onDone);
  useEffect(() => {
    const t = setTimeout(() => {
      driver.audit("PRINT_SCHEDULE", { detail: `${kind === "ALL" ? "PET-CT and gamma" : kind} ${Dates.date(from)} to ${Dates.date(to)}` });
      window.print();
      done.current();
    }, 300);
    return () => clearTimeout(t);
  }, []);

  const end = Dates.addDays(to, 1);
  const list = appts
    .filter((a) => a.dateTime >= from && a.dateTime < end && isScan(a.type) && a.status !== "CANCELLED" && a.status !== "NO_SHOW"
      && (kind === "ALL" || SERVICE_TYPES[a.type].category === kind))
    .sort((a, b) => a.dateTime - b.dateTime || serviceLabel(a.type).localeCompare(serviceLabel(b.type)));
  const days = new Map<number, Appointment[]>();
  for (const a of list) days.set(Dates.startOfDay(a.dateTime), [...(days.get(Dates.startOfDay(a.dateTime)) ?? []), a]);
  const title = kind === "PET" ? "PET-CT" : kind === "GAMMA" ? "Gamma camera" : "PET-CT and gamma";

  return createPortal(
    <div className="print-sheet">
      <header>
        <h1>Department of Nuclear Medicine</h1>
        <h2>{title} scan schedule · {Dates.date(from)} to {Dates.date(to)}</h2>
        <p>{list.length} patient{list.length === 1 ? "" : "s"} · printed {Dates.dateTime(Date.now())} by {user.name || user.email}</p>
      </header>
      {list.length === 0 && <p>No scans booked in this period.</p>}
      {[...days.entries()].map(([day, rows]) => (
        <section key={day}>
          <h3>{Dates.date(day)} <span>({rows.length})</span></h3>
          <table>
            <thead>
              <tr><th>#</th><th>Time</th><th>Patient</th><th>Age / Sex</th><th>Rank / Ser-Vet · relation</th><th>Scan</th><th>Diagnosis</th><th>Referred by</th><th>From</th></tr>
            </thead>
            <tbody>
              {rows.map((a, i) => {
                const p = people.find((x) => isFor(a, x));
                const pet = SERVICE_TYPES[a.type].category === "PET";
                return (
                  <tr key={a.id}>
                    <td>{i + 1}</td>
                    <td>{Dates.time(a.dateTime)}</td>
                    <td><b>{a.patientName}</b>{p?.mobile ? <div>{p.mobile}</div> : null}</td>
                    <td>{ageSex(p)}</td>
                    <td>{[p?.servingRank, p?.servingName].filter(Boolean).join(" ")}{p ? <div>{PERSON_CATEGORY_LABEL[p.category]} · {RELATION_LABEL[p.relation]}</div> : null}</td>
                    <td>{serviceLabel(a.type)}{pet && a.petCategory ? <div>{PET_CATEGORY_LABEL[a.petCategory]}</div> : null}</td>
                    <td>{a.diagnosis}</td>
                    <td>{[a.referrerRank, a.referrerName].filter(Boolean).join(" ")}{a.referrerSpeciality ? <div>{a.referrerSpeciality}</div> : null}</td>
                    <td>{SOURCE_LABEL[a.source]}{a.priorityReason ? <div>{a.priorityReason}</div> : null}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      ))}
      <footer>
        <div>Prepared by: ______________________</div>
        <div>Reviewed by HoD: ______________________ &nbsp; Date: __________</div>
      </footer>
    </div>,
    document.body,
  );
}
