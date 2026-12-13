import { useState } from "react";
import { useApp, useCollection } from "../data";
import {
  Appointment, Dates, MOBILITY_LABEL, Mobility, NO_SCAN_DETAILS, PERSON_CATEGORY_LABEL, Person, PersonCategory, RELATION_LABEL, Relation,
  PET_CATEGORY_LABEL, PetCategory, SERVICE_TYPES, SEX_LABEL, ScanDetails, ServiceType, Sex, Source, serviceLabel,
} from "../model";
import { GAMMA_INDICATIONS, PET_INDICATIONS, RANKS, REFERRER_RANKS, SPECIALITIES } from "../reporterLists";
import { Modal, Muted, PriorityFields } from "../ui";
import { isFor, usePeople } from "./Patients";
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

export function MissingTag({ a, p }: { a: Appointment; p: Person | undefined }) {
  const miss = missingDetails(a, p);
  if (!miss.length) return null;
  return <span className="chip chip-requested" title={`Missing: ${miss.join(", ")}`}>{miss.length} missing</span>;
}

const blankPerson = (): Person => ({
  id: "", accountId: "", name: "", sex: "OTHER", age: 0, mobility: "WALKING", category: "SERVICE", servingName: "", servingRank: "",
  relation: "SELF", mobile: "", hospitalId: "", createdAt: 0, serviceNumber: "", unit: "",
});

/** Patient and scan fields, laid out like the reporters' worklist form. */
function Fields({ type, p, setP, d, setD }: {
  type: ServiceType; p: Person; setP: (p: Person) => void; d: ScanDetails; setD: (d: ScanDetails) => void;
}) {
  const pet = SERVICE_TYPES[type].category === "PET";
  const txt = (k: keyof Person) => (e: React.ChangeEvent<HTMLInputElement>) => setP({ ...p, [k]: e.target.value });
  const det = (k: keyof ScanDetails) => (e: React.ChangeEvent<HTMLInputElement>) => setD({ ...d, [k]: e.target.value });
  const need = (v: unknown) => (!v ? "need" : "");
  return (
    <>
      <datalist id="dl-ranks">{RANKS.map((x) => <option key={x} value={x} />)}</datalist>
      <datalist id="dl-ref-ranks">{REFERRER_RANKS.map((x) => <option key={x} value={x} />)}</datalist>
      <datalist id="dl-spec">{SPECIALITIES.map((x) => <option key={x} value={x} />)}</datalist>
      <datalist id="dl-ind">{(pet ? PET_INDICATIONS : GAMMA_INDICATIONS).map((x) => <option key={x} value={x} />)}</datalist>

      <h3 className="form-h">Patient</h3>
      <div className="grid3">
        <label className="field"><span>Patient name</span><input className={need(p.name)} value={p.name} onChange={txt("name")} /></label>
        <label className="field"><span>Age (years)</span>
          <input className={need(p.age)} type="number" min={0} max={120} value={p.age || ""} onChange={(e) => setP({ ...p, age: Number(e.target.value) || 0 })} />
        </label>
        <label className="field"><span>Relation</span>
          <select value={p.relation} onChange={(e) => setP({ ...p, relation: e.target.value as Relation })}>
            {(Object.keys(RELATION_LABEL) as Relation[]).map((r) => <option key={r} value={r}>{RELATION_LABEL[r]}</option>)}
          </select>
        </label>
        <label className="field"><span>Sex</span>
          <select className={p.sex === "OTHER" ? "need" : ""} value={p.sex} onChange={(e) => setP({ ...p, sex: e.target.value as Sex })}>
            {(Object.keys(SEX_LABEL) as Sex[]).map((x) => <option key={x} value={x}>{x === "OTHER" ? "Not set / other" : SEX_LABEL[x]}</option>)}
          </select>
        </label>
        <label className="field"><span>Mobile</span><input className={need(p.mobile)} inputMode="tel" value={p.mobile} onChange={txt("mobile")} /></label>
        <label className="field"><span>Serving / Veteran</span>
          <select value={p.category} onChange={(e) => setP({ ...p, category: e.target.value as PersonCategory })}>
            {(Object.keys(PERSON_CATEGORY_LABEL) as PersonCategory[]).map((c) => <option key={c} value={c}>{PERSON_CATEGORY_LABEL[c]}</option>)}
          </select>
        </label>
        <label className="field"><span>Rank</span><input list="dl-ranks" value={p.servingRank} onChange={txt("servingRank")} /></label>
        <label className="field"><span>Ser/Vet name</span><input value={p.servingName} onChange={txt("servingName")} placeholder={p.relation === "SELF" ? p.name : ""} /></label>
        <label className="field"><span>Unit</span><input value={p.unit} onChange={txt("unit")} /></label>
        <label className="field"><span>Hospital ID</span><input value={p.hospitalId} onChange={txt("hospitalId")} /></label>
        <label className="field"><span>Current residence</span><input value={p.residence ?? ""} onChange={txt("residence")} placeholder="e.g. Barrackpore" /></label>
        <label className="field"><span>Time to reach hospital</span><input value={p.travelTime ?? ""} onChange={txt("travelTime")} placeholder="e.g. 2 hours" /></label>
        <label className="field"><span>Mobility</span>
          <select value={p.mobility} onChange={(e) => setP({ ...p, mobility: e.target.value as Mobility })}>
            {(Object.keys(MOBILITY_LABEL) as Mobility[]).map((m) => <option key={m} value={m}>{MOBILITY_LABEL[m]}</option>)}
          </select>
        </label>
      </div>

      <h3 className="form-h">Scan</h3>
      <div className="grid3">
        <label className="field"><span>Referrer rank</span><input list="dl-ref-ranks" value={d.referrerRank} onChange={det("referrerRank")} /></label>
        <label className="field"><span>Referring doctor</span><input className={need(d.referrerName)} value={d.referrerName} onChange={det("referrerName")} /></label>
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
  return (
    <Modal title={`Details: ${a.patientName}`} onClose={onClose}>
      <Muted>{serviceLabel(a.type)} · {Dates.dateTime(a.dateTime)}. These go into the worklist for the reporting app. Empty boxes are outlined.</Muted>
      <Fields type={a.type} p={p} setP={setP} d={d} setD={setD} />
      <div className="field"><span>Patient is from</span>
        <div className="chips">
          {(["OPD", "WARD", "ICU"] as Source[]).map((s) => (
            <button type="button" key={s} className={`choice ${source === s ? "on" : ""}`} onClick={() => setSource(s)}>{s === "OPD" ? "OPD" : s === "WARD" ? "Ward" : "ICU"}</button>
          ))}
        </div>
      </div>
      <div className="modal-actions">
        <button className="btn-outline" onClick={onClose}>Cancel</button>
        <button disabled={busy || !p.name.trim()} onClick={async () => { if (await run(() => staff.saveDetails(a, p, d, source), "Details saved.")) onClose(); }}>Save</button>
      </div>
      <StaffNotes a={a} />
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
      <Fields type={type} p={p} setP={setP} d={d} setD={setD} />
      <PriorityFields source={source} reason={reason} onSource={setSource} onReason={setReason} />
      <div className="modal-actions">
        <button className="btn-outline" onClick={onClose}>Cancel</button>
        <button
          disabled={busy || !p.name.trim()}
          onClick={async () => {
            const at = Dates.at(day, hh || 0, mm || 0);
            const ok = await run(async () => {
              if (p.id) await staff.savePerson(p); // keep edits to an existing profile
              await staff.addPatientForScan(p, type, at, source, reason, d, holidays);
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
