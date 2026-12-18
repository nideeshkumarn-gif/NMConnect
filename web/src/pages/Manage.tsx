import { useEffect, useState } from "react";
import { useApp, useCollection } from "../data";
import { DAY_NAMES, Dates, Doctor } from "../model";
import { Card, Empty, Muted, Section , ask, DateInput } from "../ui";
import type { AuditAction, AuditEntry } from "../backend";
import { ThemePicker } from "../theme";
import { typedName } from "../names";
import { ChangePasswordForm } from "./ChangePassword";
import { FdgSettings } from "./FdgSettings";
import { TestItems } from "./TestItems";
import { stamp } from "../auditLog";

export function Manage() {
  const { staff, run, busy, driver, user } = useApp();
  const { rows: doctors } = useCollection("doctors");
  const { rows: holidays } = useCollection("holidays");
  const [hDate, setHDate] = useState("");
  const [hName, setHName] = useState("");
  const upcoming = [...holidays].filter((h) => h.date >= Dates.today()).sort((a, b) => a.date - b.date);
  const past = holidays.length - upcoming.length;

  return (
    <>
      <h1>Settings</h1>
      <div className="two-col">
        <Section title="Doctor availability">
          {doctors.length === 0 && <Empty>No doctors yet. Add them below so patients can see who is in.</Empty>}
          {[...doctors].sort((a, b) => a.name.localeCompare(b.name)).map((d, _i, all) => <DoctorCard key={d.id} d={d} all={all} />)}
          <DoctorForm title="Add a doctor" onSave={(d) => run(() => staff.saveDoctor(d), "Doctor added.")} />
        </Section>

        <Section title="Holidays">
          <Card>
            <b>Add a holiday</b>
            <div className="row">
              <DateInput min={Dates.toInput(Date.now())} value={hDate} onChange={setHDate} label="Holiday date" />
              <input placeholder="Name, e.g. Onam" value={hName} onChange={(e) => setHName(e.target.value)} style={{ flex: 1 }} />
            </div>
            <Muted>Every patient gets a short heads-up when you add one.</Muted>
            <div className="row">
              <button
                disabled={busy || !hDate || !hName.trim()}
                onClick={async () => {
                  if (await run(() => staff.addHoliday(Dates.fromInput(hDate), hName.trim()), "Holiday added and patients told.")) { setHDate(""); setHName(""); }
                }}
              >
                Add and notify patients
              </button>
            </div>
          </Card>
          <Card>
            {upcoming.length === 0 ? <Empty>No upcoming holidays.</Empty> : (
              <table className="table">
                <tbody>
                  {upcoming.map((h) => (
                    <tr key={h.id}>
                      <td className="nowrap">{Dates.date(h.date)}</td>
                      <td>{h.name}</td>
                      <td className="actions">
                        <button className="btn-text" disabled={busy} onClick={() => ask({ title: `Remove the holiday ${h.name}?`, ok: "Remove", danger: true }).then((y) => y && run(() => staff.removeHoliday(h.id, holidays), "Holiday removed."))}>Remove</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {past > 0 && <Muted>{past} past holiday{past > 1 ? "s" : ""} hidden.</Muted>}
          </Card>
        </Section>
      </div>
      <FdgSettings />
      <AccessLog />
      <TestItems />
      <Section title="Your password">
        <Card>
          <ChangePasswordForm driver={driver} email={user.email} />
        </Card>
      </Section>
      <Section title="Appearance">
        <Card>
          <ThemePicker />
          <Muted>Saved on this computer only.</Muted>
        </Card>
      </Section>
    </>
  );
}

const days = (list: number[]) => [...list].sort().map((n) => DAY_NAMES[n - 1]).join(", ");
const sameDays = (a: number[], b: number[]) => [...a].sort().join() === [...b].sort().join();

function DoctorCard({ d, all }: { d: Doctor; all: Doctor[] }) {
  const { staff, run, busy, user } = useApp();
  const [note, setNote] = useState(d.note);
  const [teleNote, setTeleNote] = useState(d.teleNote);
  const [editing, setEditing] = useState(false);
  if (editing) {
    return <DoctorForm title={`Edit ${d.name}`} initial={d} onCancel={() => setEditing(false)} onSave={async (x) => { if (await run(() => staff.saveDoctor(x), "Saved.")) setEditing(false); return true; }} />;
  }
  return (
    <Card highlight={!d.availableToday || !d.teleAvailable}>
      <div>
        <b>{d.name}</b>
        <Muted>{[d.designation, `OPD ${days(d.opdDays)} · ${d.hours}`].filter(Boolean).join(" · ")}</Muted>
      </div>
      <div className="row between">
        <span>In clinic (OPD visits)</span>
        <label className="switch" title="In clinic today, for OPD visits">
          <input type="checkbox" checked={d.availableToday} disabled={busy} onChange={(e) => run(() => staff.saveDoctor({ ...d, availableToday: e.target.checked, note, teleNote }))} />
          <span>{d.availableToday ? "Available" : "Not available"}</span>
        </label>
      </div>
      <div className="row">
        <input placeholder="Note for OPD patients (e.g. on leave till Monday)" value={note} onChange={(e) => setNote(e.target.value)} style={{ flex: 1 }} />
        <button className="btn-outline" disabled={busy || note === d.note} onClick={() => run(() => staff.saveDoctor({ ...d, note: note.trim() }), "Note saved.")}>Save note</button>
      </div>
      <div className="row between">
        <span>Teleconsultations <Muted>Replies on {days(d.teleDays)}</Muted></span>
        <label className="switch" title="Taking teleconsultations">
          <input type="checkbox" checked={d.teleAvailable} disabled={busy} onChange={(e) => run(() => staff.saveDoctor({ ...d, teleAvailable: e.target.checked, note, teleNote }))} />
          <span>{d.teleAvailable ? "Available" : "Not available"}</span>
        </label>
      </div>
      {!d.teleAvailable && (
        <div className="row">
          <input placeholder="Note for teleconsultation patients (e.g. back on 05/01/2027)" value={teleNote} onChange={(e) => setTeleNote(e.target.value)} style={{ flex: 1 }} />
          <button className="btn-outline" disabled={busy || teleNote === d.teleNote} onClick={() => run(() => staff.saveDoctor({ ...d, teleNote: teleNote.trim() }), "Note saved.")}>Save note</button>
        </div>
      )}
      {d.availableToday !== d.teleAvailable && (
        <Muted>{d.teleAvailable ? "On leave from the clinic, but still answering teleconsultations." : "In clinic, but not taking teleconsultations."}</Muted>
      )}
      <div className="row">
        {d.uid === user.uid
          ? <span className="chip chip-completed" title="Teleconsultations with this doctor come to your login">Linked to your login</span>
          : d.uid ? <span className="chip" title="Teleconsultations with this doctor go to another staff login">Linked to a login</span> : null}
        {d.uid !== user.uid && <button className="btn-text" disabled={busy} onClick={() => ask({ title: `Are you ${d.name}?`, text: `Their teleconsultations will come to your login (${user.email}).`, ok: "Yes, that's me" }).then((y) => y && run(() => staff.linkDoctor(d, user.uid, all), "Linked. Teleconsultations with this doctor now come to you."))}>This is me</button>}
        {d.uid === user.uid && <button className="btn-text" disabled={busy} onClick={() => run(() => staff.linkDoctor(d, "", all), "Unlinked.")}>Unlink</button>}
        <button className="btn-text" onClick={() => setEditing(true)}>Edit details</button>
        <button className="btn-text" disabled={busy} onClick={() => ask({ title: `Remove ${d.name}?`, text: "Patients will no longer see this doctor.", ok: "Remove", danger: true }).then((y) => y && run(() => staff.removeDoctor(d.id), "Doctor removed."))}>Remove</button>
      </div>
    </Card>
  );
}

function DoctorForm({ title, initial, onSave, onCancel }: {
  title: string; initial?: Doctor; onSave: (d: Doctor) => Promise<boolean>; onCancel?: () => void;
}) {
  const { busy } = useApp();
  const [name, setName] = useState(initial?.name ?? "");
  const [designation, setDesignation] = useState(initial?.designation ?? "");
  const [hours, setHours] = useState(initial?.hours ?? "9:00 AM – 1:00 PM");
  const [days, setDays] = useState<number[]>(initial?.opdDays ?? []);
  // null: same as the OPD days until someone picks teleconsultation days of their own.
  const [teleDays, setTeleDays] = useState<number[] | null>(initial && !sameDays(initial.teleDays, initial.opdDays) ? initial.teleDays : null);
  const tele = teleDays ?? days;
  const [tried, setTried] = useState(false);
  return (
    <Card>
      <b>{title}</b>
      <div className="row">
        <input className={tried && !name.trim() ? "missing" : undefined} placeholder="Name (e.g. Dr. A. Kumar)" value={name} onChange={(e) => setName(typedName(e))} style={{ flex: 1 }} />
        <input placeholder="Designation" value={designation} onChange={(e) => setDesignation(e.target.value)} style={{ flex: 1 }} />
      </div>
      <div className="row">
        <input placeholder="OPD hours" value={hours} onChange={(e) => setHours(e.target.value)} style={{ flex: 1 }} />
      </div>
      <div className="chips">
        <Muted>OPD days</Muted>
        {DAY_NAMES.map((label, i) => (
          <button type="button" key={label} className={`choice ${days.includes(i + 1) ? "on" : ""}`} onClick={() => setDays(days.includes(i + 1) ? days.filter((x) => x !== i + 1) : [...days, i + 1])}>{label}</button>
        ))}
      </div>
      <div className="chips">
        <Muted>Teleconsultation days</Muted>
        {DAY_NAMES.map((label, i) => (
          <button type="button" key={label} className={`choice ${tele.includes(i + 1) ? "on" : ""}`} onClick={() => setTeleDays(tele.includes(i + 1) ? tele.filter((x) => x !== i + 1) : [...tele, i + 1])}>{label}</button>
        ))}
      </div>
      {teleDays === null && <Muted>Same as the OPD days unless you change them.</Muted>}
      <div className="row">
        {onCancel && <button className="btn-outline" onClick={onCancel}>Cancel</button>}
        <button
          disabled={busy}
          onClick={async () => {
            setTried(true);
            if (!name.trim() || days.length === 0 || tele.length === 0) return;
            setTried(false);
            const ok = await onSave({
              id: initial?.id ?? "", name: name.trim(), designation: designation.trim(), opdDays: [...days].sort(),
              hours: hours.trim(), availableToday: initial?.availableToday ?? true, note: initial?.note ?? "", uid: initial?.uid ?? "",
              teleAvailable: initial?.teleAvailable ?? true, teleDays: [...tele].sort(), teleNote: initial?.teleNote ?? "",
            });
            if (ok && !initial) { setName(""); setDesignation(""); setDays([]); setTeleDays(null); }
          }}
        >
          {initial ? "Save" : "Add doctor"}
        </button>
      </div>
      {tried && (!name.trim() || days.length === 0 || tele.length === 0) && (
        <p className="bad-text" role="alert">
          {!name.trim() ? "Please fill in the name marked in red." : ""}{days.length === 0 ? " Please choose the OPD days." : ""}
          {days.length > 0 && tele.length === 0 ? " Please choose the teleconsultation days." : ""}
        </p>
      )}
    </Card>
  );
}

const AUDIT_LABEL: Record<AuditAction, string> = {
  VIEW_FILE: "Opened a file",
  EXPORT_WORKLIST: "Exported a worklist",
  PRINT_SCHEDULE: "Printed a schedule",
  EXPORT_LIST: "Exported a list",
  STAFF_CHANGE: "Changed staff access",
  NOTIFY_SLOT: "Told patients of a free slot",
  LINK_PATIENT: "Linked a patient to their app",
  UNLINK_PATIENT: "Undid a patient's app link",
  EDIT_PATIENT: "Corrected a patient's details",
  DELETE_PATIENT: "Deleted a test patient",
  DELETE_STAFF: "Deleted a wrong staff entry",
  REACTIVATE_ACCOUNT: "Reactivated a closed app account",
  DELETE_ITEM: "Deleted a test item",
  FDG_SETTINGS: "Changed FDG planning settings",
  ADD_PATIENT: "Added a patient",
  BOOK: "Gave an appointment",
  WAITLIST: "Put on the to-be-planned list",
  CHANGE_DATE: "Changed the date",
  CHANGE_TIME: "Changed the time",
  UNPLAN: "Took a scan off its date",
  CANCEL: "Cancelled an appointment",
  STATUS: "Changed a visit's status",
  ANSWER_REQUEST: "Answered a patient's request",
};

/** Who on the staff opened patients' files, took lists out of the app, or booked and changed visits. Nobody can edit or delete entries. */
function AccessLog() {
  const { driver, user } = useApp();
  const { rows: patients } = useCollection("users");
  const nameOf = (uid?: string) => (uid && patients.find((p) => p.uid === uid)?.name) || "";
  const [rows, setRows] = useState<AuditEntry[] | null>(null);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    return driver.listenAudit(200, (r) => { setRows(r); setError(""); }, (e) => setError(e.message));
  }, [driver, open]);

  return (
    <Section title="Access log">
      <Card>
        <Muted>
          Every time someone on the staff opens a patient's report or document, exports a worklist, prints a schedule,
          changes who is on the staff or corrects a patient's details, it is written here with their name and the time. So is
          who added a patient, gave an appointment, changed its date or time, took it off its date, cancelled it, checked a
          patient in or answered a patient's request. Entries can't be changed or deleted.
        </Muted>
        {!user.admin ? (
          <Muted>Only an Admin can read the access log.</Muted>
        ) : !open ? (
          <div className="row"><button className="btn-outline" onClick={() => setOpen(true)}>Show the latest 200</button></div>
        ) : error ? (
          <Empty>The access log isn't switched on yet. Publish the new database rules (see the update notes) and it will start filling in.</Empty>
        ) : rows === null ? (
          <Muted>Loading…</Muted>
        ) : rows.length === 0 ? (
          <Empty>Nothing yet.</Empty>
        ) : (
          <table className="table">
            <thead><tr><th>When</th><th>Who</th><th>What</th><th>Patient</th><th>Details</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="nowrap">{r.at ? stamp(r.at) : "just now"}</td>
                  <td>{r.byName || r.byUid}</td>
                  <td>{AUDIT_LABEL[r.action] ?? r.action}</td>
                  <td>{nameOf(r.patientId)}</td>
                  <td>{r.fileName || r.detail || ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </Section>
  );
}
