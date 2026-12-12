import { useState } from "react";
import {
  Appointment, CATEGORY_LABEL, DAY_NAMES, Dates, Doctor, LocalFile, Person, RELATION_LABEL, REQUEST_STATUS_LABEL,
  NO_SCAN_DETAILS, PET_CATEGORY_LABEL, PetCategory, RequestKind, SERVICE_TYPES, ScanDetails, ServiceCategory, ServiceType, Source, isoWeekday, serviceLabel,
} from "../../model";
import { isActive } from "../actions";
import { addToCalendar } from "../calendar";
import { pickFile, toLocalFile } from "../files";
import { PrepGuide } from "../guides";
import { back, go } from "../router";
import { useApp } from "../store";
import { GAMMA_INDICATIONS, PET_INDICATIONS, REFERRER_RANKS, SPECIALITIES } from "../../reporterLists";
import { Bullets, Card, Chips, ComboField, DayPicker, Empty, Field, Muted, ScanChips, Row, SectionTitle, StatusChip, Title, useFileViewer } from "../ui";
import { rebookPath, SlotOffers } from "./Home";

const isScanType = (t: ServiceType) => ["PET", "GAMMA"].includes(SERVICE_TYPES[t].category);
const whenText = (a: Appointment) => (a.dateTime > 0 ? Dates.dateTime(a.dateTime) : "Date to be planned");
const typesOf = (c: ServiceCategory) => (Object.keys(SERVICE_TYPES) as ServiceType[]).filter((t) => SERVICE_TYPES[t].category === c);
const SLOTS = [[8, 30], [9, 30], [10, 30], [11, 30], [12, 30], [14, 0], [15, 0]] as const;
const slotLabel = ([h, m]: readonly [number, number]) => Dates.time(new Date(2000, 0, 1, h, m).getTime());

function AppointmentCard({ a, pendingRequest }: { a: Appointment; pendingRequest: boolean }) {
  const { doctors } = useApp();
  const files = useFileViewer();
  const planned = a.dateTime > 0;
  const scan = isScanType(a.type);
  const doc = a.type === "OPD_CONSULT" ? doctors.find((d) => d.id === a.doctorId || d.name === a.doctorName) : undefined;
  return (
    <Card>
      <Title>{serviceLabel(a.type)}</Title>
      {a.patientName && <Muted>For {a.patientName}</Muted>}
      <p>{whenText(a)}</p>
      {a.doctorName && <Muted>With {a.doctorName}</Muted>}
      {isActive(a) && a.type === "OPD_CONSULT" && (
        <>
          {doc && !doc.availableToday && <p className="warn-text">{doc.name} is not available{doc.note ? ` (${doc.note})` : ""}.</p>}
          <Row>
            <button className="btn-text" onClick={() => go(`otherdoctor/${a.id}`)}>See another doctor</button>
            <button className="btn-text" onClick={() => go("newconsult")}>Teleconsult instead</button>
          </Row>
        </>
      )}
      {scan && a.source !== "OPD" && <Muted>Patient in {a.source === "ICU" ? "ICU" : "Ward"}{a.priorityReason ? ` · ${a.priorityReason}` : ""}</Muted>}
      {isActive(a) && planned && a.patientConfirmedAt > 0 && <p className="ok-text">You've confirmed you'll come ✓</p>}
      {a.notes && <Muted>{a.notes}</Muted>}
      {scan && !planned && a.status === "REQUESTED" && (
        <Muted>We have your request. We'll plan the best date and let you know here. For some scans we wait until a few patients need the same test, so the medicine can be prepared for everyone together.</Muted>
      )}
      <StatusChip status={a.status} />
      {a.requisitionUrl && <button className="btn-text" onClick={() => files.open(a.requisitionUrl)}>View requisition form</button>}
      {isActive(a) && (
        <Row>
          <button className="btn-text" onClick={() => go(`prep/${a.type}`)}>How to prepare</button>
          {planned && a.status !== "REQUESTED" && <button className="btn-text" onClick={() => addToCalendar(a)}>Add to Calendar</button>}
          {pendingRequest
            ? <button className="btn-text" disabled>We're looking at your request</button>
            : <button className="btn-text" onClick={() => go(`change/${a.id}`)}>{planned ? "Need to change it?" : "Cancel request"}</button>}
        </Row>
      )}
      {(a.status === "CANCELLED" || a.status === "NO_SHOW") && (
        <>
          <Muted>We'd be glad to see you at another time.</Muted>
          <button className="btn-text" onClick={() => go(rebookPath(a))}>Find a new time</button>
        </>
      )}
      {files.view}
    </Card>
  );
}

export function VisitsScreen() {
  const { appointments, requests, loaded } = useApp();
  const pending = new Set(requests.filter((r) => r.status === "PENDING").map((r) => r.appointmentId));
  const active = appointments.filter(isActive);
  const past = appointments.filter((a) => !isActive(a)).reverse();
  return (
    <div className="screen">
      <button className="btn btn-wide" onClick={() => go("book")}>Book a visit</button>
      <SlotOffers />
      <SectionTitle>Upcoming</SectionTitle>
      {loaded && !active.length && <Empty>Nothing coming up. Whenever you need us, we're here.</Empty>}
      {active.map((a) => <AppointmentCard key={a.id} a={a} pendingRequest={pending.has(a.id)} />)}
      {requests.length > 0 && (
        <>
          <SectionTitle>Your requests</SectionTitle>
          {requests.map((r) => (
            <Card key={r.id}>
              <Title>{KIND_TEXT[r.kind]}: {r.appointmentLabel}</Title>
              {r.preferredDate > 0 && <Muted>Preferred date: {Dates.date(r.preferredDate)}</Muted>}
              {r.newDoctorName && <Muted>Doctor: {r.newDoctorName}</Muted>}
              {r.reason && <Muted>Reason: {r.reason}</Muted>}
              <p className="accent-text">{REQUEST_STATUS_LABEL[r.status]}</p>
              {r.staffNote && <Muted>From us: {r.staffNote}</Muted>}
            </Card>
          ))}
        </>
      )}
      {past.length > 0 && (
        <>
          <SectionTitle>Past</SectionTitle>
          {past.map((a) => <AppointmentCard key={a.id} a={a} pendingRequest={false} />)}
        </>
      )}
    </div>
  );
}

const BOOKABLE: ServiceCategory[] = ["PET", "GAMMA", "OPD"];
const SCANS: ServiceCategory[] = ["PET", "GAMMA"];

/**
 * #/book shows everything. #/book/SCAN (Home "Scan request") and a scan type show scans only;
 * #/book/OPD_CONSULT (Home "OPD visit") shows the doctors only.
 */
export function BookScreen({ typeArg }: { typeArg?: string }) {
  const { people } = useApp();
  const initial = typeArg && typeArg in SERVICE_TYPES && SERVICE_TYPES[typeArg as ServiceType].category !== "THERAPY" ? (typeArg as ServiceType) : null;
  const mode: "ALL" | "SCAN" | "OPD" = typeArg === "SCAN" ? "SCAN" : !initial ? "ALL" : SERVICE_TYPES[initial].category === "OPD" ? "OPD" : "SCAN";
  const [category, setCategory] = useState<ServiceCategory>(initial ? SERVICE_TYPES[initial].category : "PET");
  const [type, setType] = useState<ServiceType | null>(initial);
  const [personId, setPersonId] = useState<string | null>(null);
  const person = people.find((p) => p.id === personId) ?? people[0];
  return (
    <div className="screen">
      <div>
        <h1 className="screen-h1">How can we help?</h1>
        <Muted>Therapy is planned with you by your doctor after a consultation.</Muted>
      </div>
      <SectionTitle>Who is this for?</SectionTitle>
      <Chips options={people} value={person} onChange={(p) => setPersonId(p.id)}
        label={(p) => p.name + (p.relation !== "SELF" && p.id ? ` (${RELATION_LABEL[p.relation]})` : "")} />
      <button className="btn-text" onClick={() => go("person/new")}>+ Add another patient</button>
      {mode !== "OPD" && (
        <>
          <SectionTitle>What do you need?</SectionTitle>
          <Chips options={mode === "SCAN" ? SCANS : BOOKABLE} value={category} label={(c) => CATEGORY_LABEL[c]}
            onChange={(c) => { setCategory(c); setType(c === "OPD" ? "OPD_CONSULT" : null); }} />
        </>
      )}
      {!person ? <Muted>Please add the patient's details first.</Muted>
        : category === "OPD" ? <OpdBooking person={person} />
        : (
          <>
            <ScanChips options={typesOf(category)} value={type} onChange={setType} />
            <ScanRequest type={type} person={person} />
          </>
        )}
      {type && type !== "OPD_CONSULT" && (
        <>
          <SectionTitle>What to expect</SectionTitle>
          <p>{PrepGuide.whatToExpect(type)}</p>
          <SectionTitle>How to prepare</SectionTitle>
          <Bullets items={PrepGuide.forType(type)} />
        </>
      )}
    </div>
  );
}

function ScanRequest({ type, person }: { type: ServiceType | null; person: Person }) {
  const { act, run, busy } = useApp();
  const [form, setForm] = useState<LocalFile | null>(null);
  const [notes, setNotes] = useState("");
  const [source, setSource] = useState<Source>("OPD");
  const [priority, setPriority] = useState("");
  const [details, setDetails] = useState<ScanDetails>(NO_SCAN_DETAILS);
  const setD = (k: keyof ScanDetails, v: string) => setDetails((d) => ({ ...d, [k]: v }));
  const pet = !!type && SERVICE_TYPES[type].category === "PET";
  const first = person.name.split(" ")[0];
  const attach = async (accept: string, capture = false) => {
    const f = await pickFile(accept, capture);
    if (!f) return;
    const r = await run(() => toLocalFile(f));
    if (r) setForm(r.value);
  };
  return (
    <div className="stack">
      {(!person.id || person.age <= 0) && (
        <Card highlight onClick={() => go(`person/${person.id || "self"}`)}>
          <Title>Please add {first}'s details first</Title>
          <Muted>Age, sex and service details help us plan the scan. Tap here.</Muted>
        </Card>
      )}
      <Card>
        <Title>How scan booking works</Title>
        <Bullets items={[
          "Send us a photo or PDF of your doctor's requisition form.",
          "We plan the date for you. For some scans we wait until a few patients need the same test, so the medicine can be prepared for everyone together.",
          "We'll tell you the date and time here in the app, with simple steps to prepare.",
          "If a time opens up earlier because someone cancels, we'll offer it to you.",
        ]} />
      </Card>
      <Row>
        <button className="btn" disabled={busy} onClick={() => attach("image/*", true)}>Photo of form</button>
        <button className="btn-outline" disabled={busy} onClick={() => attach("image/*")}>From photos</button>
        <button className="btn-outline" disabled={busy} onClick={() => attach("application/pdf")}>PDF</button>
      </Row>
      {form && <p className="ok-text">Attached: {form.name} ✓</p>}
      <span className="field-label">Where is {first} now?</span>
      <Chips options={["OPD", "WARD", "ICU"] as Source[]} value={source} onChange={setSource}
        label={(s) => (s === "OPD" ? "At home (OPD)" : `Admitted in ${s === "ICU" ? "ICU" : "Ward"}`)} />
      <Field label="Any reason it is urgent? (optional)" hint="For example: surgery planned, chemotherapy due, admitted and waiting.">
        <input value={priority} onChange={(e) => setPriority(e.target.value)} />
      </Field>
      {type && (
        <>
          <h3 className="field-group">About the scan (if you know; you can copy from the doctor's form)</h3>
          {pet && (
            <>
              <span className="field-label">Category</span>
              <Chips options={Object.keys(PET_CATEGORY_LABEL) as Exclude<PetCategory, "">[]} value={details.petCategory || null}
                label={(c) => PET_CATEGORY_LABEL[c]} onChange={(c) => setD("petCategory", details.petCategory === c ? "" : c)} />
            </>
          )}
          <Field label="Diagnosis"><input value={details.diagnosis} onChange={(e) => setD("diagnosis", e.target.value)} /></Field>
          <ComboField label="Indication" value={details.indication} options={pet ? PET_INDICATIONS : GAMMA_INDICATIONS} onChange={(v) => setD("indication", v)} />
          <Field label="Referring doctor"><input value={details.referrerName} onChange={(e) => setD("referrerName", e.target.value)} /></Field>
          <div className="two">
            <ComboField label="Referrer rank" value={details.referrerRank} options={REFERRER_RANKS} onChange={(v) => setD("referrerRank", v)} />
            <Field label="Previous scan ID"><input value={details.previousScanId} onChange={(e) => setD("previousScanId", e.target.value)} /></Field>
          </div>
          <ComboField label="Referrer speciality" value={details.referrerSpeciality} options={SPECIALITIES} onChange={(v) => setD("referrerSpeciality", v)} />
        </>
      )}
      <Field label="Anything else we should know? (optional)">
        <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </Field>
      <button className="btn btn-wide" disabled={busy || !type || !form}
        onClick={async () => {
          if (type && form && await run(() => act.requestScan(person, type, form, notes.trim(), source, priority, details), "Thank you, we have your request. We'll let you know the date here.")) back("visits");
        }}>
        {busy ? "Sending…" : "Send my request"}
      </button>
      {!type ? <Muted>Choose the scan your doctor asked for.</Muted> : !form && <Muted>Please attach the requisition form to continue.</Muted>}
    </div>
  );
}

function OpdBooking({ person }: { person: Person }) {
  const { doctors, holidays, act, run, busy } = useApp();
  const [doctorId, setDoctorId] = useState<string | null>(null);
  const [date, setDate] = useState<number | null>(null);
  const [slot, setSlot] = useState<(typeof SLOTS)[number] | null>(null);
  const [notes, setNotes] = useState("");
  const doctor = doctors.find((d) => d.id === doctorId);
  return (
    <div className="stack">
      <SectionTitle>Which doctor would you like to see?</SectionTitle>
      {!doctors.length && <Muted>Our doctor list is being updated. Please call us to book.</Muted>}
      {doctors.map((d) => (
        <Card key={d.id} highlight={d.id === doctorId} onClick={() => { setDoctorId(d.id); setDate(null); }}>
          <Title>{d.name}</Title>
          {d.designation && <Muted>{d.designation}</Muted>}
          <Muted>OPD: {[...d.opdDays].sort().map((x) => DAY_NAMES[x - 1]).join(", ")} · {d.hours}</Muted>
          {!d.availableToday && d.note && <Muted>{d.note}</Muted>}
        </Card>
      ))}
      {doctor && (
        <>
          <SectionTitle>When would you like to come?</SectionTitle>
          <DayPicker value={date} onChange={setDate}
            selectable={(d) => new Date(d).getDay() !== 0 && doctor.opdDays.includes(isoWeekday(d)) && !holidays.some((h) => Dates.sameDay(h.date, d))} />
          <Muted>Only {doctor.name}'s OPD days can be chosen.</Muted>
          <Chips options={SLOTS} value={slot} label={slotLabel} onChange={setSlot} />
          <Field label="Anything we should know? (optional)">
            <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </Field>
          <button className="btn btn-wide" disabled={busy || date === null || !slot}
            onClick={async () => {
              if (date !== null && slot && await run(() => act.requestOpd(person, Dates.at(date, slot[0], slot[1]), doctor, notes.trim(), holidays),
                "Thank you, we have your request. We'll confirm it here.")) back("visits");
            }}>
            {busy ? "Sending…" : "Send my request"}
          </button>
        </>
      )}
    </div>
  );
}

const KIND_TEXT: Record<RequestKind, string> = { RESCHEDULE: "Reschedule", UNABLE_TO_COME: "Unable to come", CANCEL: "Cancel", CHANGE_DOCTOR: "See another doctor" };

export function ChangeScreen({ id, initial = "RESCHEDULE" }: { id: string; initial?: RequestKind }) {
  const { appointments, doctors, holidays, act, run, busy } = useApp();
  const a = appointments.find((x) => x.id === id);
  const [kind, setKind] = useState<RequestKind>(initial);
  const [newDoctorId, setNewDoctorId] = useState<string | null>(null);
  const [date, setDate] = useState<number | null>(null);
  const [reason, setReason] = useState("");
  if (!a) return <div className="screen"><Muted>Loading…</Muted></div>;
  const planned = a.dateTime > 0;
  const scan = isScanType(a.type);
  const isOpd = a.type === "OPD_CONSULT";
  const kinds: RequestKind[] = planned ? (["RESCHEDULE", "UNABLE_TO_COME", "CANCEL", "CHANGE_DOCTOR"] as RequestKind[]).filter((k) => k !== "CHANGE_DOCTOR" || isOpd) : ["CANCEL"];
  const k = kinds.includes(kind) ? kind : kinds[0];
  const others: Doctor[] = doctors.filter((d) => d.id !== a.doctorId && d.name !== a.doctorName);
  const newDoctor = others.find((d) => d.id === newDoctorId) ?? null;
  const ok = (k !== "RESCHEDULE" || scan || date !== null) && (k !== "CHANGE_DOCTOR" || !!newDoctor);
  return (
    <div className="screen">
      <Card>
        <Title>{serviceLabel(a.type)}</Title>
        <p>{whenText(a)}</p>
      </Card>
      <Muted>Life happens, and that's okay. Let us know what works for you.</Muted>
      <SectionTitle>What would you like to do?</SectionTitle>
      <Chips options={kinds} value={k} label={(x) => KIND_TEXT[x]} onChange={setKind} />
      {k === "RESCHEDULE" && !scan && (
        <>
          <span className="field-label">Preferred new date</span>
          <DayPicker value={date} onChange={setDate} weeks={8}
            selectable={(d) => new Date(d).getDay() !== 0 && !holidays.some((h) => Dates.sameDay(h.date, d))} />
        </>
      )}
      {k === "RESCHEDULE" && scan && <Muted>No problem. We'll plan a new date for you and let you know here.</Muted>}
      {k === "CHANGE_DOCTOR" && (
        <>
          <Muted>Same day and time, with another doctor. If you'd rather not travel, you can also ask for a teleconsultation.</Muted>
          {others.map((d) => (
            <Card key={d.id} highlight={d.id === newDoctorId} onClick={() => setNewDoctorId(d.id)}>
              <Title>{d.name}</Title>
              <Muted>{[d.designation, d.availableToday ? "" : d.note].filter(Boolean).join(" · ")}</Muted>
            </Card>
          ))}
        </>
      )}
      {k === "UNABLE_TO_COME" && <Muted>Thank you for telling us. It lets us offer the slot (and the medicine prepared for it) to someone else, and we'll happily find you another time.</Muted>}
      <Field label="Would you like to tell us why? (optional)">
        <textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
      </Field>
      <button className="btn btn-wide" disabled={busy || !ok}
        onClick={async () => {
          if (await run(() => act.submitChange(a, k, k === "RESCHEDULE" && date !== null ? date : 0, reason.trim(), k === "CHANGE_DOCTOR" ? newDoctor : null),
            "Thank you, we'll look at it soon")) back("visits");
        }}>
        {k === "CHANGE_DOCTOR" ? "Ask to see this doctor" : `Send ${KIND_TEXT[k].toLowerCase()} request`}
      </button>
      <Muted>No need to worry. We'll look at your request soon and let you know here in the app.</Muted>
    </div>
  );
}
