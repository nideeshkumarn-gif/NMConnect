import { useState } from "react";
import { badMobile, mobileProblem, typedMobile } from "../mobile";
import { useApp, useCollection } from "../data";
import {
  Appointment, Dates, MOBILITY_LABEL, Mobility, NO_SCAN_DETAILS, PERSON_CATEGORY_LABEL, Person, PersonCategory, RELATION_LABEL, Relation,
  PET_CATEGORY_LABEL, PetCategory, SERVICE_TYPES, SEX_LABEL, ScanDetails, ServiceType, Sex, Source, serviceLabel,
} from "../model";
import { GAMMA_INDICATIONS, PET_INDICATIONS, RANKS, REFERRER_RANKS, SPECIALITIES } from "../reporterLists";
import { Badge, Modal, Muted, PriorityFields, ask } from "../ui";
import { editWarning, personChanges } from "../personEdit";
import { nameIsServingName, typedName, withCategory, withName, withRelation } from "../names";
import { isFor, usePeople } from "./Patients";
import { SCAN_GROUPS } from "./Calendar";
import { StaffNotes } from "./Team";

/** Worklist columns the reporting apps want, and whether this patient/scan still lacks them. */
export function missingDetails(a: Appointment, p: Person | undefined): string[] {
  const miss: string[] = [];
  if (!p || !p.age) miss.push("age");
  if (!p || p.sex === "OTHER") miss.push("sex");
  if (!p?.mobile) miss.push("mobile");
  if (!a.diagnosis) miss.push("diagnosis");
  if (!a.indication && !a.priorityReason) miss.push("indication");
  if (!a.referrerName) miss.push("referring doctor");
  if (SERVICE_TYPES[a.type]?.category === "PET" && !a.petCategory) miss.push("category");
  return miss;
}

export function MissingTag({ a, p, icon }: { a: Appointment; p: Person | undefined; icon?: boolean }) {
  const miss = missingDetails(a, p);
  if (!miss.length) return null;
  if (icon) return <Badge sym="warn" tone="warn" count={miss.length} label={`${miss.length} detail${miss.length === 1 ? "" : "s"} missing: ${miss.join(", ")}`} />;
  return <span className="chip chip-requested" title={`Missing: ${miss.join(", ")}`}>{miss.length} missing</span>;
}

const blankPerson = (): Person => ({
  id: "", accountId: "", name: "", sex: "OTHER", age: 0, mobility: "WALKING", category: "SERVICE", servingName: "", servingRank: "",
  relation: "SELF", mobile: "", hospitalId: "", createdAt: 0, serviceNumber: "", unit: "",
});

/** Name missing, or a mobile typed but not usable: what stops a patient from being saved here. */
const blocked = (p: Person) => !p.name.trim() || badMobile(p.mobile);

/** For Self, the serving person's name is the patient's own name (same as build() in the app). */
const finish = (p: Person): Person => (nameIsServingName(p) ? { ...p, servingName: p.name.trim() } : p);

/** The line under Save after it was pressed with something missing. */
function MissingNote({ show }: { show: boolean }) {
  return show ? <p className="bad-text" role="alert">Please fill in the boxes marked in red.</p> : null;
}

/**
 * Patient and scan fields, laid out like the reporters' worklist form. The patient part follows how people answer:
 * who the patient is (the relation fills in the sex, and Self copies the name to Ser/Vet name), then the names.
 * [tried] is set once Save was pressed: boxes that stop the save then show in red.
 */
function Fields({ type, p, setP, d, setD, tried = false }: {
  type: ServiceType | null; p: Person; setP: (p: Person) => void; d: ScanDetails; setD: (d: ScanDetails) => void; tried?: boolean;
}) {
  const pet = !!type && SERVICE_TYPES[type].category === "PET";
  const txt = (k: keyof Person) => (e: React.ChangeEvent<HTMLInputElement>) => setP({ ...p, [k]: e.target.value });
  const det = (k: keyof ScanDetails) => (e: React.ChangeEvent<HTMLInputElement>) => setD({ ...d, [k]: e.target.value });
  const need = (v: unknown) => (!v ? "need" : "");
  const sameName = nameIsServingName(p);
  return (
    <>
      <datalist id="dl-ranks">{RANKS.map((x) => <option key={x} value={x} />)}</datalist>
      <datalist id="dl-ref-ranks">{REFERRER_RANKS.map((x) => <option key={x} value={x} />)}</datalist>
      <datalist id="dl-spec">{SPECIALITIES.map((x) => <option key={x} value={x} />)}</datalist>
      <datalist id="dl-ind">{(pet ? PET_INDICATIONS : GAMMA_INDICATIONS).map((x) => <option key={x} value={x} />)}</datalist>

      <h3 className="form-h">Patient</h3>
      <div className="grid3">
        <label className="field"><span>Serving / Veteran / Civilian</span>
          <select value={p.category} onChange={(e) => setP(withCategory(p, e.target.value as PersonCategory))}>
            {(Object.keys(PERSON_CATEGORY_LABEL) as PersonCategory[]).map((c) => <option key={c} value={c}>{PERSON_CATEGORY_LABEL[c]}</option>)}
          </select>
        </label>
        <label className="field"><span>Relation</span>
          <select value={p.relation} onChange={(e) => setP(withRelation(p, e.target.value as Relation))}>
            {(Object.keys(RELATION_LABEL) as Relation[]).map((r) => <option key={r} value={r}>{RELATION_LABEL[r]}</option>)}
          </select>
        </label>
        <label className="field"><span>Patient name</span>
          <input className={tried && !p.name.trim() ? "missing" : need(p.name)} value={p.name} onChange={(e) => setP(withName(p, typedName(e)))} />
        </label>
        <label className="field"><span>Ser/Vet name</span>
          <input value={sameName ? p.name : p.servingName} readOnly={sameName} title={sameName ? "Same as the patient (Self)" : undefined}
            onChange={(e) => setP({ ...p, servingName: typedName(e) })} />
        </label>
        <label className="field"><span>Rank</span><input list="dl-ranks" value={p.servingRank} onChange={txt("servingRank")} /></label>
        <label className="field"><span>Unit</span><input value={p.unit} onChange={txt("unit")} /></label>
        <label className="field"><span>Age (years)</span>
          <input className={need(p.age)} type="number" min={0} max={120} value={p.age || ""} onChange={(e) => setP({ ...p, age: Number(e.target.value) || 0 })} />
        </label>
        <label className="field"><span>Sex</span>
          <select className={p.sex === "OTHER" ? "need" : ""} value={p.sex} onChange={(e) => setP({ ...p, sex: e.target.value as Sex })}>
            {(Object.keys(SEX_LABEL) as Sex[]).map((x) => <option key={x} value={x}>{x === "OTHER" ? "Not set / other" : SEX_LABEL[x]}</option>)}
          </select>
        </label>
        <label className="field"><span>Mobile (10 digits)</span>
          <input className={tried && badMobile(p.mobile) ? "missing" : need(p.mobile)} inputMode="numeric" autoComplete="off" placeholder="e.g. 9845012345" value={p.mobile} onChange={(e) => setP({ ...p, mobile: typedMobile(e.target.value) })} />
          {badMobile(p.mobile) && <small className="warn-text">{mobileProblem(p.mobile)}</small>}
        </label>
        <label className="field"><span>Hospital ID</span><input value={p.hospitalId} onChange={txt("hospitalId")} /></label>
        <label className="field"><span>Mobility</span>
          <select value={p.mobility} onChange={(e) => setP({ ...p, mobility: e.target.value as Mobility })}>
            {(Object.keys(MOBILITY_LABEL) as Mobility[]).map((m) => <option key={m} value={m}>{MOBILITY_LABEL[m]}</option>)}
          </select>
        </label>
        <label className="field"><span>Current residence</span><input value={p.residence ?? ""} onChange={txt("residence")} placeholder="e.g. Barrackpore" /></label>
        <label className="field"><span>Time to reach hospital</span><input value={p.travelTime ?? ""} onChange={txt("travelTime")} placeholder="e.g. 2 hours" /></label>
      </div>

      {type && (<>
      <h3 className="form-h">Scan</h3>
      <div className="grid3">
        <label className="field"><span>Referrer rank</span><input list="dl-ref-ranks" value={d.referrerRank} onChange={det("referrerRank")} /></label>
        <label className="field"><span>Referring doctor</span><input className={need(d.referrerName)} value={d.referrerName} onChange={(e) => setD({ ...d, referrerName: typedName(e) })} /></label>
        <label className="field"><span>Referrer speciality</span><input list="dl-spec" value={d.referrerSpeciality} onChange={det("referrerSpeciality")} /></label>
        <label className="field"><span>Diagnosis</span><input className={need(d.diagnosis)} value={d.diagnosis} onChange={det("diagnosis")} /></label>
        <label className="field"><span>Indication</span><input list="dl-ind" className={need(d.indication)} value={d.indication} onChange={det("indication")} /></label>
        <label className="field"><span>Previous scan ID</span><input value={d.previousScanId} onChange={det("previousScanId")} /></label>
        {pet && (
          <label className="field"><span>Category</span>
            <select className={need(d.petCategory)} value={d.petCategory} onChange={(e) => setD({ ...d, petCategory: e.target.value as PetCategory })}>
              <option value="">Not set</option>
              {(Object.keys(PET_CATEGORY_LABEL) as Exclude<PetCategory, "">[]).map((c) => <option key={c} value={c}>{PET_CATEGORY_LABEL[c]}</option>)}
            </select>
          </label>
        )}
      </div>
      </>)}
    </>
  );
}

const pickDetails = (a: Appointment): ScanDetails => ({
  diagnosis: a.diagnosis, indication: a.indication, referrerName: a.referrerName, referrerRank: a.referrerRank,
  referrerSpeciality: a.referrerSpeciality, previousScanId: a.previousScanId, petCategory: a.petCategory,
});

/** Fill in what the reporting worklist needs for one planned patient. */
export function DetailsDialog({ a, onClose }: { a: Appointment; onClose: () => void }) {
  const { people, loading } = usePeople();
  if (loading) return <Modal title={`Details: ${a.patientName}`} onClose={onClose}><Muted>Loading…</Muted></Modal>;
  return <DetailsForm a={a} found={people.find((x) => isFor(a, x))} onClose={onClose} />;
}

function DetailsForm({ a, found, onClose }: { a: Appointment; found: Person | undefined; onClose: () => void }) {
  const { staff, run, busy } = useApp();
  const [p, setP] = useState<Person>(() => found ?? { ...blankPerson(), accountId: a.patientId, name: a.patientName });
  const [d, setD] = useState<ScanDetails>(() => pickDetails(a));
  const [source, setSource] = useState<Source>(a.source);
  const [tried, setTried] = useState(false);
  return (
    <Modal title={`Details: ${a.patientName}`} onClose={onClose}>
      <Muted>{serviceLabel(a.type)} · {a.dateTime ? Dates.dateTime(a.dateTime) : "date not planned yet"}. These go into the worklist for the reporting app. Empty boxes are outlined.</Muted>
      <Fields type={a.type} p={p} setP={setP} d={d} setD={setD} tried={tried} />
      <div className="field"><span>Patient is from</span>
        <div className="chips">
          {(["OPD", "WARD", "ICU"] as Source[]).map((s) => (
            <button type="button" key={s} className={`choice ${source === s ? "on" : ""}`} onClick={() => setSource(s)}>{s === "OPD" ? "OPD" : s === "WARD" ? "Ward" : "ICU"}</button>
          ))}
        </div>
      </div>
      <div className="modal-actions">
        <button className="btn-outline" onClick={onClose}>Cancel</button>
        <button disabled={busy} onClick={async () => {
          setTried(true);
          if (blocked(p)) return;
          if (await run(() => staff.saveDetails(a, finish(p), d, source, found), "Details saved.")) onClose();
        }}>Save</button>
      </div>
      <MissingNote show={tried && blocked(p)} />
      <StaffNotes a={a} />
    </Modal>
  );
}

/**
 * Correct a patient's details after they were added (typos in name, mobile, age, sex and so on). Shows what will
 * change before saving; a patient who uses the app gets an extra check (they entered these details themselves).
 */
export function EditPersonDialog({ person, onClose }: { person: Person; onClose: () => void }) {
  const { staff, run, busy } = useApp();
  const [p, setP] = useState<Person>(person);
  const [tried, setTried] = useState(false);
  const after = finish(p);
  const changes = personChanges(person, after);
  const save = async () => {
    setTried(true);
    if (blocked(p)) return;
    const warning = editWarning(person, after);
    if (warning && !(await ask({ title: `Save changes to ${person.name}?`, text: warning, ok: "Checked, save" }))) return;
    if (await run(() => staff.editPerson(person, after), `${p.name.trim()}'s details saved.`)) onClose();
  };
  return (
    <Modal title={`Edit patient: ${person.name}`} onClose={onClose}>
      <Muted>
        {person.accountId ? "This patient uses the app and sees these details there." : person.addedByStaff ? "Added at reception, not on the app yet." : ""}
        {" "}A corrected name also shows on their scans and reports. Every change is written to the access log.
      </Muted>
      <Fields type={null} p={p} setP={setP} d={NO_SCAN_DETAILS} setD={() => undefined} tried={tried} />
      <div className="edit-changes" aria-live="polite">
        {changes.length === 0 ? <Muted>No changes yet.</Muted> : (
          <>
            <b>{changes.length} change{changes.length === 1 ? "" : "s"}:</b>
            <ul>{changes.map((c) => <li key={c.field}>{c.label}: <s>{c.from || "blank"}</s> → <b>{c.to || "blank"}</b></li>)}</ul>
          </>
        )}
      </div>
      <div className="modal-actions">
        <button className="btn-outline" onClick={onClose}>Cancel</button>
        <button disabled={busy || !changes.length} onClick={save}>Save changes</button>
      </div>
      <MissingNote show={tried && blocked(p)} />
    </Modal>
  );
}

/** Adds a patient by hand to a scan day, for patients who don't use the app. */
export function AddPatientDialog({ type, day, onClose }: { type: ServiceType; day: number; onClose: () => void }) {
  const { staff, run, busy } = useApp();
  const { people } = usePeople();
  const { rows: holidays } = useCollection("holidays");
  const [existing, setExisting] = useState("");
  const [p, setP] = useState<Person>(blankPerson);
  const [d, setD] = useState<ScanDetails>(NO_SCAN_DETAILS);
  const [time, setTime] = useState("09:00");
  const [source, setSource] = useState<Source>("OPD");
  const [reason, setReason] = useState("");
  const [tried, setTried] = useState(false);
  const sorted = [...people].filter((x) => x.id).sort((x, y) => x.name.localeCompare(y.name));
  const [hh, mm] = time.split(":").map(Number);
  return (
    <Modal title={`Add a patient: ${serviceLabel(type)}, ${Dates.date(day)}`} onClose={onClose}>
      <div className="row" style={{ marginTop: 0 }}>
        <label className="field" style={{ margin: 0, flex: 1 }}><span>Patient</span>
          <select value={existing} onChange={(e) => {
            setExisting(e.target.value);
            const x = sorted.find((y) => y.id === e.target.value);
            setP(x ?? blankPerson());
          }}>
            <option value="">New patient (no app account)</option>
            {sorted.map((x) => <option key={x.id} value={x.id}>{x.name}{x.serviceNumber ? ` · ${x.serviceNumber}` : ""}{x.mobile ? ` · ${x.mobile}` : ""}</option>)}
          </select>
        </label>
        <label className="field" style={{ margin: 0 }}><span>Time</span><input type="time" value={time} onChange={(e) => setTime(e.target.value)} /></label>
      </div>
      <Fields type={type} p={p} setP={setP} d={d} setD={setD} tried={tried} />
      <PriorityFields source={source} reason={reason} onSource={setSource} onReason={setReason} />
      <MissingNote show={tried && blocked(p)} />
      <div className="modal-actions">
        <button className="btn-outline" onClick={onClose}>Cancel</button>
        <button
          disabled={busy}
          onClick={async () => {
            setTried(true);
            if (blocked(p)) return;
            const at = Dates.at(day, hh || 0, mm || 0);
            const ok = await run(async () => {
              const q = finish(p);
              if (q.id) await staff.savePerson(q); // keep edits to an existing profile
              await staff.addPatientForScan(q, type, at, source, reason, d, holidays);
            }, `${p.name} added.`);
            if (ok) onClose();
          }}
        >
          Add to {Dates.date(day)}
        </button>
      </div>
    </Modal>
  );
}

/**
 * Reception desk: register a patient (new, or already known) and, if a scan is wanted, put it on the
 * "to be planned" list. A date can be given now or left for the planning page.
 */
export function ReceptionAddDialog({ onClose }: { onClose: () => void }) {
  const { staff, run, busy } = useApp();
  const { people } = usePeople();
  const { rows: holidays } = useCollection("holidays");
  const [existing, setExisting] = useState("");
  const [p, setP] = useState<Person>(blankPerson);
  const [type, setType] = useState<ServiceType | "">("");
  const [d, setD] = useState<ScanDetails>(NO_SCAN_DETAILS);
  const [source, setSource] = useState<Source>("OPD");
  const [reason, setReason] = useState("");
  const [notes, setNotes] = useState("");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("09:00");
  const [tried, setTried] = useState(false);
  const sorted = [...people].filter((x) => x.id).sort((x, y) => x.name.localeCompare(y.name));
  const [hh, mm] = time.split(":").map(Number);
  const when = date ? Dates.at(Dates.fromInput(date), hh || 0, mm || 0) : 0;
  return (
    <Modal title="Add a patient" onClose={onClose}>
      <Muted>For patients at the reception desk. Choose a scan to put them on the “to be planned” list; the date can be given later on the Scan planning page.</Muted>
      <label className="field"><span>Patient</span>
        <select value={existing} onChange={(e) => {
          setExisting(e.target.value);
          const x = sorted.find((y) => y.id === e.target.value);
          setP(x ?? blankPerson());
        }}>
          <option value="">New patient (no app account)</option>
          {sorted.map((x) => <option key={x.id} value={x.id}>{x.name}{x.mobile ? ` · ${x.mobile}` : ""}{x.hospitalId ? ` · ${x.hospitalId}` : ""}</option>)}
        </select>
      </label>
      <label className="field"><span>Scan</span>
        <select value={type} onChange={(e) => setType(e.target.value as ServiceType | "")}>
          <option value="">No scan yet (just register the patient)</option>
          {SCAN_GROUPS.map(([g, ts]) => (
            <optgroup key={g} label={g}>{ts.map((t) => <option key={t} value={t}>{serviceLabel(t)}</option>)}</optgroup>
          ))}
        </select>
      </label>
      <Fields type={type || null} p={p} setP={setP} d={d} setD={setD} tried={tried} />
      {type && (
        <>
          <PriorityFields source={source} reason={reason} onSource={setSource} onReason={setReason} />
          <div className="row">
            <label className="field" style={{ margin: 0 }}><span>Date (optional)</span>
              <input type="date" min={Dates.toInput(Date.now())} value={date} onChange={(e) => setDate(e.target.value)} />
            </label>
            {date && <label className="field" style={{ margin: 0 }}><span>Time</span><input type="time" value={time} onChange={(e) => setTime(e.target.value)} /></label>}
            {date && <button type="button" className="btn-text" onClick={() => setDate("")}>Clear date</button>}
          </div>
          {!date && <Muted><span className="pl-dot pl-dot-unplanned" /> Will show as unplanned until a date is given.</Muted>}
          <label className="field"><span>Notes (optional)</span><input value={notes} onChange={(e) => setNotes(e.target.value)} /></label>
        </>
      )}
      <MissingNote show={tried && blocked(p)} />
      <div className="modal-actions">
        <button className="btn-outline" onClick={onClose}>Cancel</button>
        <button
          disabled={busy}
          onClick={async () => {
            setTried(true);
            if (blocked(p)) return;
            const q = finish(p);
            const ok = await run(async () => {
              if (type && when) {
                if (q.id) await staff.savePerson(q);
                await staff.addPatientForScan(q, type, when, source, reason.trim(), d, holidays);
              } else {
                await staff.addPatientAtReception(q, type || null, source, reason.trim(), d, notes.trim());
              }
            }, !type ? `${p.name} registered.` : when ? `${p.name} planned for ${Dates.dateTime(when)}.` : `${p.name} added to the “to be planned” list.`);
            if (ok) onClose();
          }}
        >
          {!type ? "Save patient" : when ? "Add and plan" : "Add as unplanned"}
        </button>
      </div>
    </Modal>
  );
}
