import { useEffect, useState } from "react";
import { useApp, useCollection } from "../data";
import {
  Appointment, CATEGORY_LABEL, isScan, isUnplanned, Dates, MOBILITY_LABEL, PERSON_CATEGORY_LABEL, Person, RELATION_LABEL, Rules, SERVICE_TYPES,
  ServiceCategory, ServiceType, Source, locationText, serviceLabel, shortServiceLabel,
} from "../model";
import { Badge, Card, Chips, IconButton, Sym, Empty, Modal, Muted, PriorityFields, ScanChips, StatusChip, shortDate, DateInput } from "../ui";
import { ageSex } from "./PlanList";
import { EditPersonDialog, ReceptionAddDialog } from "./ScanDetails";
import { LinkBanner, LinkDialog, LinkedNote } from "./Linking";
import { describePlan, nameMatches, type DeletePlan } from "../personDelete";
import { reactivationMail } from "../accountClose";
import { stamp } from "../auditLog";

/**
 * Patient profiles, plus older accounts that have no profile yet. Reception records merged into an app profile
 * (round 16 linking) are left out: their scans and reports now sit under that profile.
 */
export function usePeople() {
  const { rows: all, loading } = useCollection("people");
  const people = all.filter((p) => !p.mergedInto);
  const { rows: users, loading: usersLoading } = useCollection("users");
  const withProfile = new Set(people.map((p) => p.accountId));
  const legacy: Person[] = users.filter((u) => !withProfile.has(u.uid)).map((u) => ({
    id: "", accountId: u.uid, name: u.name, sex: "OTHER", age: 0, mobility: "WALKING", category: "CIVIL",
    servingName: "", servingRank: "", relation: "SELF", mobile: u.phone, hospitalId: u.hospitalId, createdAt: 0, serviceNumber: "", unit: "",
  }));
  return { people: [...people, ...legacy], loading: loading || usersLoading };
}

export const personKey = (p: Person) => p.id || "acct:" + p.accountId;
/** Appointments belonging to a profile (older ones without personId match by account). */
export const isFor = (a: Appointment, p: Person) => (a.personId ? a.personId === p.id : a.patientId === p.accountId && (!p.id || p.relation === "SELF"));

/** "Hav R. Kumar · Service · Son" — who the patient is entitled through, for lists. */
export function servingLine(p: Person | undefined): string {
  if (!p) return "";
  const who = [p.servingRank, p.servingName].filter(Boolean).join(" ");
  return [who, p.category !== "CIVIL" ? PERSON_CATEGORY_LABEL[p.category] : "", p.relation !== "SELF" ? RELATION_LABEL[p.relation] : ""]
    .filter(Boolean).join(" · ");
}

export function MobilityChip({ m, icon }: { m: Person["mobility"]; icon?: boolean }) {
  if (icon && m === "WALKING") return null;
  if (icon) return <Badge sym={m === "BEDRIDDEN" ? "bed" : "wheelchair"} tone={m === "BEDRIDDEN" ? "bad" : "warn"} label={MOBILITY_LABEL[m]} />;
  if (m === "WALKING") return <span className="muted">Walking</span>;
  return <span className={`chip ${m === "BEDRIDDEN" ? "chip-cancelled" : "chip-requested"}`}>{MOBILITY_LABEL[m]}</span>;
}

/** Scan plan state of an appointment, for the colour code used on Patients and Scan planning. */
export type PlanState = "unplanned" | "planned";
export function planState(a: Appointment): PlanState | null {
  if (!isScan(a.type)) return null;
  if (isUnplanned(a)) return "unplanned";
  if (a.dateTime >= Dates.today() && (a.status === "CONFIRMED" || a.status === "REQUESTED" || a.status === "CHECKED_IN")) return "planned";
  return null;
}

/** "Unplanned" (amber) or "Planned 14 Dec" (green) badge. */
export function PlanBadge({ a }: { a: Appointment }) {
  const st = planState(a);
  if (!st) return null;
  return st === "unplanned"
    ? <span className="pl-badge pl-unplanned" title={`Not planned yet · ${serviceLabel(a.type)}`}>Unplanned · {shortServiceLabel(a.type)}</span>
    : <span className="pl-badge pl-planned" title={`${Dates.dateTime(a.dateTime)} · ${serviceLabel(a.type)}`}>{shortDate(a.dateTime)} · {shortServiceLabel(a.type)}</span>;
}

export function Patients() {
  const { people, loading } = usePeople();
  const { rows: appts } = useCollection("appointments");
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [scheduleFor, setScheduleFor] = useState<Person | null>(null);
  const [adding, setAdding] = useState(false);
  const [filter, setFilter] = useState<"ALL" | PlanState>("ALL");
  const [linkFor, setLinkFor] = useState<Person | null>(null);
  const [editFor, setEditFor] = useState<Person | null>(null);
  const [deleteFor, setDeleteFor] = useState<Person | null>(null);
  const [reactivateFor, setReactivateFor] = useState<Person | null>(null);
  const { user } = useApp();
  const { rows: allPeople } = useCollection("people");
  const mergedOf = (p: Person) => (p.id ? allPeople.filter((x) => x.mergedInto === p.id) : []);

  const q = query.trim().toLowerCase();
  const scansOf = (p: Person) => appts.filter((a) => isFor(a, p) && planState(a));
  const shown = [...people]
    .sort((a, b) => a.name.localeCompare(b.name))
    .filter((p) => !q || [p.name, p.hospitalId, p.mobile, p.servingName, p.servingRank, p.serviceNumber, p.unit].some((x) => x.toLowerCase().includes(q)))
    .filter((p) => filter === "ALL" || scansOf(p).some((a) => planState(a) === filter));
  const count = (st: PlanState) => people.filter((p) => scansOf(p).some((a) => planState(a) === st)).length;

  return (
    <>
      <div className="title-row">
        <h1>Patients</h1>
        <button onClick={() => setAdding(true)}>+ Add patient</button>
      </div>
      <LinkBanner onOpen={setLinkFor} />
      <div className="row" style={{ alignItems: "center", marginTop: 0 }}>
        <input className="search" style={{ flex: 1, margin: 0 }} placeholder="Search name, hospital ID, mobile, or serving person" value={query} onChange={(e) => setQuery(e.target.value)} autoFocus />
        <div className="seg seg-sm">
          <button className={filter === "ALL" ? "on" : ""} onClick={() => setFilter("ALL")}>All</button>
          <button className={filter === "unplanned" ? "on" : ""} onClick={() => setFilter("unplanned")}><span className="pl-dot pl-dot-unplanned" />Unplanned {count("unplanned")}</button>
          <button className={filter === "planned" ? "on" : ""} onClick={() => setFilter("planned")}><span className="pl-dot pl-dot-planned" />Planned {count("planned")}</button>
        </div>
      </div>
      <div className="pl-legend pt-legend" aria-label="Key to symbols">
        <span><Badge sym="wheelchair" tone="warn" label="Wheelchair" />Wheelchair</span>
        <span><Badge sym="bed" tone="bad" label="Bed-ridden" />Bed-ridden</span>
        <span><Badge sym="reception" tone="info" label="Added at reception, no app yet" />Added at reception, no app yet</span>
        <span><Badge sym="closed" tone="bad" label="App account closed by the patient" />App account closed</span>
        <span><i className="legend-sym"><Sym name="edit" /></i>Edit details</span>
        <span><i className="legend-sym"><Sym name="link" /></i>Link to app</span>
        {user.admin && <span><i className="legend-sym"><Sym name="trash" /></i>Delete test patient (Admin)</span>}
      </div>
      <Card>
        {loading ? <Empty>Loading…</Empty> : shown.length === 0 ? <Empty>No patients found.</Empty> : (
          <div className="table-scroll"><table className="table dense">
            <thead><tr><th>Name</th><th>Age</th><th>Category</th><th title="Where the patient is staying, and time to reach the hospital">Location</th><th>Mobile / ID</th><th>Scan</th><th>Visits</th><th /></tr></thead>
            <tbody>
              {shown.map((p) => {
                const k = personKey(p);
                const history = appts.filter((a) => isFor(a, p)).sort((a, b) => (b.dateTime || Infinity) - (a.dateTime || Infinity));
                const scans = scansOf(p);
                const tone = scans.some((a) => planState(a) === "unplanned") ? "pl-row-unplanned" : scans.length ? "pl-row-planned" : "";
                const reception = p.addedByStaff && !p.accountId;
                const closed = !!p.accountId && !!p.accountClosedAt;
                const service = p.category !== "CIVIL" ? [p.servingRank, p.relation === "SELF" ? "" : p.servingName].filter(Boolean).join(" ") : "";
                const unit = [p.serviceNumber && `No. ${p.serviceNumber}`, p.unit].filter(Boolean).join(" · ");
                return [
                  <tr key={k} className={tone}>
                    <td className="pt-name">
                      <span className="name-line"><b>{p.name}</b><MobilityChip m={p.mobility} icon />{reception && <Badge sym="reception" tone="info" label="Added at reception, no app yet" />}{closed && <Badge sym="closed" tone="bad" label={`App account closed by the patient on ${stamp(p.accountClosedAt ?? 0)}`} />}</span>
                      {closed && <AccountClosedNote p={p} />}
                      {!closed && !!p.restoredAt && <span className="muted clip">Earlier details brought back to a new login on {stamp(p.restoredAt)}</span>}
                      {p.relation !== "SELF" && <span className="muted clip">{RELATION_LABEL[p.relation]} of {p.servingName || "account holder"}</span>}
                      {p.linkedAccountId && <LinkedNote rec={p} />}
                      {mergedOf(p).map((r) => <LinkedNote key={r.id} rec={r} label={`Reception record "${r.name}" joined`} />)}</td>
                    <td className="nowrap">{ageSex(p)}</td>
                    <td className="pt-cat" title={[PERSON_CATEGORY_LABEL[p.category], service, unit].filter(Boolean).join(" · ")}>
                      <span className="clip">{PERSON_CATEGORY_LABEL[p.category]}{service && <span className="muted"> · {service}</span>}</span>
                      {unit && <span className="muted clip">{unit}</span>}
                    </td>
                    <td className="pt-loc">{locationText(p) ? <span className="clip" title={locationText(p)}>{locationText(p)}</span> : <span className="muted" title="Residence not filled in">—</span>}</td>
                    <td className="nowrap">{p.mobile}{p.hospitalId && <span className="muted clip">{p.hospitalId}</span>}</td>
                    <td className="pt-scan">{scans.map((a) => <div key={a.id}><PlanBadge a={a} /></div>)}</td>
                    <td>
                      <button className="btn-text" onClick={() => setOpen(open === k ? null : k)}>
                        {history.length} {open === k ? "▴" : "▾"}
                      </button>
                    </td>
                    <td className="actions">
                      <IconButton sym="edit" label={`Edit ${p.name}'s details`} onClick={() => setEditFor(p)} />
                      {closed && <IconButton sym="reactivate" label={`Reactivate ${p.name}'s app account`} onClick={() => setReactivateFor(p)} />}
                      {reception && <IconButton sym="link" label="Link to app: the patient has the app now, add these records to it" onClick={() => setLinkFor(p)} />}
                      <button className="btn-sm" onClick={() => setScheduleFor(p)}>Schedule</button>
                      {user.admin && <IconButton sym="trash" label={`Delete ${p.name} (test patient)`} onClick={() => setDeleteFor(p)} />}
                    </td>
                  </tr>,
                  open === k && (
                    <tr key={k + "h"} className="row-sub">
                      <td colSpan={8}>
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
          </table></div>
        )}
      </Card>
      {scheduleFor && <Schedule patient={scheduleFor} onClose={() => setScheduleFor(null)} />}
      {adding && <ReceptionAddDialog onClose={() => setAdding(false)} />}
      {linkFor && <LinkDialog rec={linkFor} onClose={() => setLinkFor(null)} />}
      {editFor && <EditPersonDialog person={editFor} onClose={() => setEditFor(null)} />}
      {deleteFor && <DeletePersonDialog person={deleteFor} onClose={() => setDeleteFor(null)} />}
      {reactivateFor && <ReactivateDialog person={reactivateFor} onClose={() => setReactivateFor(null)} />}
    </>
  );
}

/** Under a closed account's name: closed when, and whether someone reactivated it. */
function AccountClosedNote({ p }: { p: Person }) {
  return (
    <span className="muted clip">
      App account closed {stamp(p.accountClosedAt ?? 0)}
      {p.accountReactivatedAt ? ` · reactivated by ${p.accountReactivatedByName || "staff"} ${stamp(p.accountReactivatedAt)}` : ""}
    </span>
  );
}

/**
 * The patient closed their app account and now asks to use it again. Marks it reactivated (access log), then opens
 * an email to the patient with the app links in the staff member's own mail app. Nothing is sent by NMConnect.
 */
function ReactivateDialog({ person, onClose }: { person: Person; onClose: () => void }) {
  const { staff, run, busy } = useApp();
  const email = (person.accountEmail ?? "").trim();
  const mail = reactivationMail(person.name, email);
  const [copied, setCopied] = useState(false);
  const [done, setDone] = useState(false);
  const go = async () => {
    if (await run(() => staff.reactivateAccount(person), `${person.name}'s app account is marked reactivated.`)) {
      setDone(true);
      if (email) window.location.href = mail.href;
    }
  };
  return (
    <Modal title={`Reactivate ${person.name}'s app account`} onClose={onClose}>
      <Muted>
        {person.name} closed their app account on {stamp(person.accountClosedAt ?? 0)}. Their details and records are all still here.
        Reactivating notes who agreed to it, then opens an email to {email || "the patient"} in your own mail app, with the app links. Check it and press Send there: NMConnect doesn't send anything itself.
      </Muted>
      {!email && <div className="error">This account signed in with a mobile number, so there is no email address. Please share the app with them by phone or WhatsApp (Share app in the menu).</div>}
      <pre className="share-text">{mail.body}</pre>
      <div className="modal-actions">
        <button className="btn-outline" onClick={onClose}>{done ? "Close" : "Cancel"}</button>
        <button className="btn-outline" onClick={async () => { await navigator.clipboard.writeText(mail.body); setCopied(true); }}>{copied ? "Copied ✓" : "Copy message"}</button>
        {done && email
          ? <a className="btn-like" href={mail.href}>Open the email again</a>
          : <button disabled={busy || done} onClick={go}>{email ? "Reactivate and write email" : "Reactivate"}</button>}
      </div>
    </Modal>
  );
}

/**
 * Admin only: removes a test patient and everything that belongs to them. Shows what will go first, and the Admin
 * types the patient's name to confirm. Written to the access log.
 */
function DeletePersonDialog({ person, onClose }: { person: Person; onClose: () => void }) {
  const { staff, run, busy } = useApp();
  const [plan, setPlan] = useState<DeletePlan | null>(null);
  const [error, setError] = useState("");
  const [typed, setTyped] = useState("");
  useEffect(() => {
    let live = true;
    staff.planDeletePerson(person).then((p) => live && setPlan(p), (e: Error) => live && setError(e.message));
    return () => { live = false; };
  }, [staff, person]);
  const del = async () => {
    if (plan && await run(() => staff.deletePerson(plan), `${person.name} deleted.`)) onClose();
  };
  return (
    <Modal title={`Delete test patient: ${person.name}`} onClose={onClose}>
      <Muted>Use this only for patients made while testing. It can't be undone, so real patients' records should be corrected with Edit instead.</Muted>
      {error ? <div className="error">{error}</div> : !plan ? <Empty>Checking what belongs to {person.name}…</Empty> : (
        <>
          <div className="edit-changes">
            <b>This will remove:</b>
            <ul>{describePlan(plan).map((l) => <li key={l}>{l}</li>)}</ul>
          </div>
          {plan.otherProfiles.length > 0 && (
            <Muted>Their app account stays, because it also holds {plan.otherProfiles.join(", ")}.</Muted>
          )}
          {plan.accountUid && (
            <Muted>
              Their app login stays in Firebase until you remove it: Firebase console, Authentication, find {plan.accountEmail || "the account"}, then Delete account.
              Until you do, that email can't be used to sign up afresh.
            </Muted>
          )}
          <label className="field"><span>Type the patient's name to confirm: <b>{person.name}</b></span>
            <input value={typed} onChange={(e) => setTyped(e.target.value)} autoFocus />
          </label>
        </>
      )}
      <div className="modal-actions">
        <button className="btn-outline" onClick={onClose}>Cancel</button>
        <button className="btn-danger" disabled={busy || !plan || !nameMatches(typed, person.name)} onClick={del}>Delete for good</button>
      </div>
    </Modal>
  );
}

function Schedule({ patient, onClose }: { patient: Person; onClose: () => void }) {
  const { staff, run, busy } = useApp();
  const { rows: doctors } = useCollection("doctors");
  const { rows: holidays } = useCollection("holidays");
  const [category, setCategory] = useState<ServiceCategory>("THERAPY");
  const [type, setType] = useState<ServiceType | null>(null);
  const [date, setDate] = useState("");
  const [slot, setSlot] = useState<[number, number] | null>(null);
  const [doctor, setDoctor] = useState<string | null>(null);
  const [notes, setNotes] = useState("");
  const [source, setSource] = useState<Source>("OPD");
  const [reason, setReason] = useState("");

  const types = (Object.keys(SERVICE_TYPES) as ServiceType[]).filter((t) => SERVICE_TYPES[t].category === category);
  const dateError = date ? Rules.validateDate(Dates.fromInput(date), holidays) : null;

  return (
    <Modal title={`Schedule for ${patient.name}`} onClose={onClose}>
      <div className="field"><span>Category</span>
        <Chips options={Object.keys(CATEGORY_LABEL) as ServiceCategory[]} value={category} label={(c) => CATEGORY_LABEL[c]} onChange={(c) => { setCategory(c); setType(null); }} />
      </div>
      <div className="field"><span>Service</span>
        <ScanChips options={types} value={type} onChange={setType} />
      </div>
      <label className="field"><span>Date</span>
        <DateInput min={Dates.toInput(Date.now())} value={date} onChange={setDate} />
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
      <PriorityFields source={source} reason={reason} onSource={setSource} onReason={setReason} />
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
            if (await run(() => staff.schedule(patient, type, when, doctor ?? "", notes.trim(), holidays, source, reason.trim()), "Scheduled. The patient has been told.")) onClose();
          }}
        >
          Schedule and notify patient
        </button>
      </div>
    </Modal>
  );
}
