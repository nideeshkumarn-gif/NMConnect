import { useState } from "react";
import { useApp, useCollection } from "../data";
import {
  CATEGORY_LABEL, Dates, Rules, SERVICE_TYPES, ServiceCategory, ServiceType, UserProfile, serviceLabel,
} from "../model";
import { Card, Chips, Empty, Modal, Muted, StatusChip } from "../ui";

export function Patients() {
  const { rows: patients, loading } = useCollection("users");
  const { rows: appts } = useCollection("appointments");
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [scheduleFor, setScheduleFor] = useState<UserProfile | null>(null);

  const q = query.trim().toLowerCase();
  const shown = [...patients]
    .sort((a, b) => a.name.localeCompare(b.name))
    .filter((p) => !q || p.name.toLowerCase().includes(q) || p.hospitalId.toLowerCase().includes(q) || p.phone.includes(q) || p.email.toLowerCase().includes(q));

  return (
    <>
      <h1>Patients</h1>
      <input className="search" placeholder="Search name, hospital ID, phone or email" value={query} onChange={(e) => setQuery(e.target.value)} autoFocus />
      <Card>
        {loading ? <Empty>Loading…</Empty> : shown.length === 0 ? <Empty>No patients found.</Empty> : (
          <table className="table">
            <thead><tr><th>Name</th><th>Hospital ID</th><th>Phone</th><th>Email</th><th>Visits</th><th /></tr></thead>
            <tbody>
              {shown.map((p) => {
                const history = appts.filter((a) => a.patientId === p.uid).sort((a, b) => (b.dateTime || Infinity) - (a.dateTime || Infinity));
                return [
                  <tr key={p.uid}>
                    <td><b>{p.name}</b></td>
                    <td>{p.hospitalId}</td>
                    <td className="nowrap">{p.phone}</td>
                    <td>{p.email}</td>
                    <td>
                      <button className="btn-text" onClick={() => setOpen(open === p.uid ? null : p.uid)}>
                        {history.length} {open === p.uid ? "▴" : "▾"}
                      </button>
                    </td>
                    <td className="actions"><button onClick={() => setScheduleFor(p)}>Schedule scan / therapy</button></td>
                  </tr>,
                  open === p.uid && (
                    <tr key={p.uid + "h"} className="row-sub">
                      <td colSpan={6}>
                        {history.length === 0 ? <Muted>No appointments yet.</Muted> : history.map((a) => (
                          <div key={a.id} className="hist">
                            <span className="nowrap">{a.dateTime ? Dates.dateTime(a.dateTime) : "Date not planned yet"}</span>
                            <span>{serviceLabel(a.type)}</span>
                            <StatusChip status={a.status} />
                          </div>
                        ))}
                      </td>
                    </tr>
                  ),
                ];
              })}
            </tbody>
          </table>
        )}
      </Card>
      {scheduleFor && <Schedule patient={scheduleFor} onClose={() => setScheduleFor(null)} />}
    </>
  );
}

function Schedule({ patient, onClose }: { patient: UserProfile; onClose: () => void }) {
  const { staff, run, busy } = useApp();
  const { rows: doctors } = useCollection("doctors");
  const { rows: holidays } = useCollection("holidays");
  const [category, setCategory] = useState<ServiceCategory>("THERAPY");
  const [type, setType] = useState<ServiceType | null>(null);
  const [date, setDate] = useState("");
  const [slot, setSlot] = useState<[number, number] | null>(null);
  const [doctor, setDoctor] = useState<string | null>(null);
  const [notes, setNotes] = useState("");

  const types = (Object.keys(SERVICE_TYPES) as ServiceType[]).filter((t) => SERVICE_TYPES[t].category === category);
  const dateError = date ? Rules.validateDate(Dates.fromInput(date), holidays) : null;

  return (
    <Modal title={`Schedule for ${patient.name}`} onClose={onClose}>
      <div className="field"><span>Category</span>
        <Chips options={Object.keys(CATEGORY_LABEL) as ServiceCategory[]} value={category} label={(c) => CATEGORY_LABEL[c]} onChange={(c) => { setCategory(c); setType(null); }} />
      </div>
      <div className="field"><span>Service</span>
        <Chips options={types} value={type} label={serviceLabel} onChange={setType} />
      </div>
      <label className="field"><span>Date</span>
        <input type="date" min={Dates.toInput(Date.now())} value={date} onChange={(e) => setDate(e.target.value)} />
      </label>
      {dateError && <div className="error">{dateError}</div>}
      <div className="field"><span>Time</span>
        <Chips options={Dates.slots} value={slot} label={Dates.slotLabel} onChange={setSlot} />
      </div>
      {doctors.length > 0 && (
        <div className="field"><span>Doctor (optional)</span>
          <Chips options={[...doctors].sort((a, b) => a.name.localeCompare(b.name)).map((d) => d.name)} value={doctor} label={(d) => d} onChange={(d) => setDoctor(d === doctor ? null : d)} />
        </div>
      )}
      <label className="field"><span>Instructions for patient (e.g. admission, isolation, dose)</span>
        <textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </label>
      <div className="modal-actions">
        <button className="btn-outline" onClick={onClose}>Cancel</button>
        <button
          disabled={busy || !type || !date || !slot || !!dateError}
          onClick={async () => {
            if (!type || !slot) return;
            const when = Dates.at(Dates.fromInput(date), slot[0], slot[1]);
            if (await run(() => staff.schedule(patient, type, when, doctor ?? "", notes.trim(), holidays), "Scheduled. The patient has been told.")) onClose();
          }}
        >
          Schedule and notify patient
        </button>
      </div>
    </Modal>
  );
}
