import { useEffect, useState } from "react";
import { useApp, useCollection } from "../data";
import {
  Appointment, CATEGORY_LABEL, Dates, OpenSlot, Rules, SERVICE_TYPES, ServiceType, Source, byPriority, dayKind, isScan, isUnplanned,
  isUrgent, locationText, scanDayFor, serviceLabel, slotRecipients,
} from "../model";
import { Badge, Card, Empty, IconButton, Modal, Muted, OpenFileButton, PriorityFields, PriorityTag, ScanKindTag, Section, Sym, TimeSelect, shortDate , ask, DateInput } from "../ui";
import { PlanningCalendar } from "./Calendar";
import { PatientBoard } from "./PlanList";
import { ReceptionAddDialog } from "./ScanDetails";
import { PrintScheduleDialog } from "./PrintSchedule";
import { MobilityChip, usePeople } from "./Patients";
import { FdgSuggestions, useFdgSuggestions } from "./Suggest";

/** Gamma scans are planned once a few similar requests have come in. */
const GAMMA_BATCH = 2;

export function Planning() {
  const { rows: appts, loading } = useCollection("appointments");
  const { rows: slots } = useCollection("openSlots");
  const [calType, setCalType] = useState<ServiceType>("PET_CT_FDG");
  const [dates, setDates] = useState<Partial<Record<ServiceType, string>>>({});
  const [printing, setPrinting] = useState(false);
  const [adding, setAdding] = useState(false);

  const waiting = appts.filter((a) => isUnplanned(a) && isScan(a.type));
  const fdgCount = useFdgSuggestions().list.length;
  useDragAutoScroll();
  const groups = new Map<ServiceType, Appointment[]>();
  for (const a of waiting.sort(byPriority)) groups.set(a.type, [...(groups.get(a.type) ?? []), a]);
  // Groups with ICU / ward / priority patients first, then the biggest groups.
  const ordered = [...groups.entries()].sort((a, b) => Number(!a[1].some(isUrgent)) - Number(!b[1].some(isUrgent)) || b[1].length - a[1].length);
  const liveSlots = slots
    .filter((s) => (s.status === "NEW" || s.status === "OPEN" || s.status === "CLAIMED") && s.dateTime >= Dates.today())
    .sort((a, b) => a.dateTime - b.dateTime);

  return (
    <>
      <div className="title-row">
        <h1>Scan planning</h1>
        <div className="row" style={{ marginTop: 0 }}>
          <button className="btn-outline" onClick={() => setAdding(true)}>+ Add patient</button>
          <button className="btn-outline" onClick={() => setPrinting(true)}>Print schedule</button>
        </div>
      </div>
      {printing && <PrintScheduleDialog onClose={() => setPrinting(false)} />}
      {adding && <ReceptionAddDialog onClose={() => setAdding(false)} />}

      <PlanLegend />

      <Section title="Patients" count={waiting.length}>
        <PatientBoard onDragType={(a) => setCalType(a.type)} />
      </Section>
      <Section title="Suggested FDG dates" count={fdgCount}>
        <FdgSuggestions onDragType={(a) => setCalType(a.type)} />
      </Section>
      <Section title="Planning calendar">
        <PlanningCalendar
          type={calType}
          onType={setCalType}
          waiting={groups.get(calType)?.length ?? 0}
          onPlanOn={(day) => {
            setDates({ ...dates, [calType]: Dates.toInput(day) });
            setTimeout(() => document.getElementById("group-" + calType)?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
          }}
        />
      </Section>

      {liveSlots.length > 0 && (
        <Section title="Freed slots from cancellations" count={liveSlots.length}>
          <Card>
            <Muted>When a planned scan is cancelled, moved or unplanned, its time appears here. Patients are not told until you press Notify: then everyone with the app waiting for the same scan gets “A time has opened up for you”. If a patient asks for it, give it to them or turn it down. You can also give a free time to a waiting patient yourself.</Muted>
            <table className="table">
              <thead><tr><th>When</th><th>Scan</th><th>Status</th><th /></tr></thead>
              <tbody>
                {liveSlots.map((s) => <SlotRow key={s.id} slot={s} waiting={groups.get(s.type) ?? []} appts={appts} />)}
              </tbody>
            </table>
          </Card>
        </Section>
      )}

      <Section title="Plan a batch by scan type" count={waiting.length}>
        {loading ? <Empty>Loading…</Empty> : ordered.length === 0 ? <Card><Empty>No scan requests waiting. New requests appear here.</Empty></Card> : (
          ordered.map(([type, list]) => (
            <Group key={type} type={type} list={list} date={dates[type] ?? ""} setDate={(v) => setDates((d) => ({ ...d, [type]: v }))} onCalendar={() => { setCalType(type); document.getElementById("plan-cal")?.scrollIntoView({ behavior: "smooth", block: "start" }); }} />
          ))
        )}
      </Section>
    </>
  );
}

/** One short key to the colours and symbols on the patient list. Each symbol also explains itself on hover. */
function PlanLegend() {
  // Open on a computer; folded on a phone, where it would push the list down.
  return (
    <details className="pl-key" open={typeof window === "undefined" || window.innerWidth > 700}>
    <summary>Key to colours and symbols</summary>
    <div className="pl-legend" aria-label="Key to colours and symbols">
      <span title="Unplanned: waiting for a date"><i className="pl-dot pl-dot-unplanned" />Unplanned</span>
      <span title="Planned: has a date"><i className="pl-dot pl-dot-planned" />Planned</span>
      <span title="Suggested FDG date, not booked until you confirm"><i className="pl-dot pl-dot-suggested" />✦ Suggested</span>
      <span><i className="kind-tag kind-pet">PET</i><i className="kind-tag kind-gamma">Gamma</i></span>
      <span title="The patient you last clicked"><i className="sel-swatch" />Selected</span>
      <span><Badge sym="icu" tone="bad" label="ICU patient" />ICU</span>
      <span><Badge sym="ward" tone="warn" label="Ward patient" />Ward</span>
      <span><Badge sym="flag" tone="bad" label="Priority reason" />Priority</span>
      <span><Badge sym="warn" tone="warn" count={2} label="Details missing" />Missing details</span>
      <span><Badge sym="wheelchair" tone="warn" label="Wheelchair" /><Badge sym="bed" tone="bad" label="Bed-ridden" />Wheelchair / bed-ridden</span>
      <span><Badge sym="calendar" tone="info" label="Planning limits set" />Limits set</span>
      <span><i className="legend-sym"><Sym name="form" /></i>Form</span>
      <span><i className="legend-sym"><Sym name="note" /></i>Notes</span>
      <span><i className="legend-sym"><Sym name="unplan" /></i>Unplan</span>
      <span><i className="legend-sym"><Sym name="limits" /></i>Limits</span>
      <span><i className="legend-sym"><Sym name="x" /></i>Decline</span>
    </div>
    </details>
  );
}

function SlotRow({ slot, waiting, appts }: { slot: OpenSlot; waiting: Appointment[]; appts: Appointment[] }) {
  const { staff, run, busy } = useApp();
  const [pick, setPick] = useState("");
  const [asking, setAsking] = useState(false);
  const isNew = slot.status === "NEW";
  return (
    <tr className={slot.status === "CLAIMED" ? "row-hl" : ""}>
      <td className="nowrap" title={Dates.dateTime(slot.dateTime)}>{shortDate(slot.dateTime)} · {Dates.time(slot.dateTime)}</td>
      <td style={{ minWidth: 130 }}>{serviceLabel(slot.type)}</td>
      <td>
        {slot.status === "CLAIMED"
          ? <><b>{slot.claimedByName}</b> would like this time</>
          : isNew
            ? <><span className="chip chip-requested">Free · not notified yet</span> <span className="muted nowrap">{waiting.length} waiting</span></>
            : <><span className="chip chip-confirmed">Open</span> <span className="muted nowrap">{waiting.length} waiting</span></>}
        {slot.notifiedAt > 0 && <div><Muted>Notified by {slot.notifiedByName || "staff"} at {Dates.time(slot.notifiedAt)}, {Dates.date(slot.notifiedAt)} · {slot.notifiedCount} told</Muted></div>}
      </td>
      <td className="actions">
        {asking && <NotifyDialog slot={slot} appts={appts} waiting={waiting} onClose={() => setAsking(false)} />}
        {slot.status === "CLAIMED" ? (
          <>
            <button disabled={busy} onClick={() => run(() => staff.fillSlot(slot), `Confirmed for ${slot.claimedByName}. They have been told.`)}>Give it to {slot.claimedByName.split(" ")[0]}</button>
            <button disabled={busy} className="btn-outline" onClick={() => run(() => staff.releaseSlot(slot), "Turned down. The time is open for others again.")} title="Say no to this request; the time stays open for other waiting patients">Turn down</button>
          </>
        ) : (
          <>
            {isNew && <button disabled={busy} onClick={() => setAsking(true)} title="Tell the waiting patients that this time is free">Notify…</button>}
            {waiting.length > 0 && (
              <>
                <select value={pick} onChange={(e) => setPick(e.target.value)} aria-label="Give to a waiting patient">
                  <option value="">Give to…</option>
                  {waiting.map((a) => <option key={a.id} value={a.id}>{a.patientName}</option>)}
                </select>
                <button
                  disabled={busy || !pick}
                  className={isNew ? "btn-outline" : undefined}
                  onClick={() => {
                    const a = waiting.find((x) => x.id === pick);
                    if (a) run(() => staff.giveSlot(slot, a), `Booked for ${a.patientName}. They have been told.`).then(() => setPick(""));
                  }}
                >
                  Book
                </button>
              </>
            )}
            <button disabled={busy} className="btn-text" onClick={() => ask({ title: isNew ? "Remove this free time?" : "Stop offering this time?", text: isNew ? "No one is told." : undefined, ok: "Withdraw", danger: true }).then((y) => y && run(() => staff.withdrawSlot(slot), "Slot withdrawn."))}>Withdraw</button>
          </>
        )}
      </td>
    </tr>
  );
}

/** Asks before telling patients about a free slot, and shows exactly who will be told. */
function NotifyDialog({ slot, appts, waiting, onClose }: { slot: OpenSlot; appts: Appointment[]; waiting: Appointment[]; onClose: () => void }) {
  const { staff, run, busy } = useApp();
  const to = slotRecipients(slot, appts);
  const noApp = waiting.filter((a) => !a.patientId).length;
  return (
    <Modal title="Tell waiting patients about this time?" onClose={onClose}>
      <p><b>{serviceLabel(slot.type)}</b> on <b>{Dates.dateTime(slot.dateTime)}</b></p>
      {to.length ? (
        <>
          <p>These {to.length} patient{to.length === 1 ? "" : "s"} will get “A time has opened up for you” in the app, and can ask for it:</p>
          <ul className="notify-list">{to.map((a) => <li key={a.id}>{a.patientName}{a.source && a.source !== "OPD" ? <span className="muted"> · {a.source === "WARD" ? "Ward" : a.source}</span> : null}</li>)}</ul>
        </>
      ) : (
        <p>No one waiting for this scan has the app, so no message will go out. The time will still show as open.</p>
      )}
      {noApp > 0 && <Muted>{noApp} waiting patient{noApp === 1 ? " has" : "s have"} no app login and won't be told; use “Give to…” to book them yourself.</Muted>}
      <p><Muted>This can be sent only once for this slot.</Muted></p>
      <div className="row">
        <button
          disabled={busy}
          onClick={() => run(async () => { const n = await staff.notifySlot(slot); onClose(); return n; }, to.length ? `Patients told. They can now ask for this time.` : "The time is now open.")}
        >
          {to.length ? `Notify ${to.length} patient${to.length === 1 ? "" : "s"}` : "Open the time"}
        </button>
        <button className="btn-outline" onClick={onClose}>Cancel</button>
      </div>
    </Modal>
  );
}

function Group({ type, list, date, setDate, onCalendar }: {
  type: ServiceType; list: Appointment[]; date: string; setDate: (v: string) => void; onCalendar: () => void;
}) {
  const { staff, run, busy } = useApp();
  const { rows: doctors } = useCollection("doctors");
  const { rows: holidays } = useCollection("holidays");
  const { rows: appts } = useCollection("appointments");
  const { rows: scanDays } = useCollection("scanDays");
  const { people } = usePeople();
  const [selected, setSelected] = useState<Set<string>>(() => new Set(list.map((a) => a.id)));
  const [editing, setEditing] = useState<Appointment | null>(null);
  const [slot, setSlot] = useState("");
  const [doctor, setDoctor] = useState("");

  const category = SERVICE_TYPES[type].category;
  const chosen = list.filter((a) => selected.has(a.id));
  const ready = category !== "GAMMA" || list.length >= GAMMA_BATCH;
  const when = date && slot ? Dates.at(Dates.fromInput(date), ...(slot.split(":").map(Number) as [number, number])) : 0;
  const dateError = date ? Rules.validateDate(Dates.fromInput(date), holidays) : null;
  const sd = scanDayFor(type, scanDays);
  const day = date ? Dates.fromInput(date) : 0;
  const kind = day ? dayKind(sd, day) : null;
  const already = day ? appts.filter((a) => a.type === type && a.dateTime > 0 && Dates.sameDay(a.dateTime, day) && a.status !== "CANCELLED" && a.status !== "NO_SHOW").length : 0;
  const over = sd.capacity > 0 && already + chosen.length > sd.capacity;
  const toggle = (id: string) => {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id); else next.add(id);
    setSelected(next);
  };

  return (
    <Card>
      <div className="group-head" id={"group-" + type}>
        <h2 title={CATEGORY_LABEL[category]}><ScanKindTag type={type} />{serviceLabel(type)} <span className="count">{list.length}</span></h2>
        {ready
          ? <span className="ready" title="Enough requests to plan a batch">✓ Ready</span>
          : <span className="waiting-note" title={`Gamma scans are usually planned once ${GAMMA_BATCH} to 3 similar requests are waiting`}>Waiting for more</span>}
        <IconButton sym="calendar" label="Show this scan in the planning calendar" onClick={onCalendar} />
      </div>
      <table className="table one-line-rows group-table" style={{ marginTop: 10 }}>
        <thead>
          <tr>
            <th className="check">
              <input
                type="checkbox"
                aria-label="Select all"
                checked={chosen.length === list.length}
                onChange={(e) => setSelected(new Set(e.target.checked ? list.map((a) => a.id) : []))}
              />
            </th>
            <th>Patient</th><th title="Where the patient is staying, and time to reach the hospital">Location</th><th>Requested</th><th>Notes</th><th />
          </tr>
        </thead>
        <tbody>
          {list.map((a) => (
            <tr key={a.id}>
              <td className="check"><input type="checkbox" checked={selected.has(a.id)} onChange={() => toggle(a.id)} aria-label={`Select ${a.patientName}`} /></td>
              <td className="pl-name">
                <b>{a.patientName}</b>
                <PriorityTag a={a} icons />
                {(() => { const p = people.find((x) => x.id && x.id === a.personId); return p ? <MobilityChip m={p.mobility} icon /> : null; })()}
              </td>
              <td>{(() => { const loc = locationText(people.find((x) => x.id && x.id === a.personId)); return loc ? <span className="one-line loc-cell" title={loc}>{loc}</span> : <span className="muted" title="Residence not filled in">—</span>; })()}</td>
              <td className="nowrap">{a.createdAt ? shortDate(a.createdAt) : ""}</td>
              <td>{a.notes ? <span className="one-line muted" title={a.notes}>{a.notes}</span> : null}</td>
              <td className="actions nowrap icon-actions">
                {a.requisitionUrl ? <OpenFileButton fileRef={a.requisitionUrl} icon label={`Open requisition form${a.requisitionName ? `: ${a.requisitionName}` : ""}`} /> : <span className="icon-gap" title="No requisition form attached" />}
                <IconButton sym="flag" label="Priority: ICU / ward and urgent reason" onClick={() => setEditing(a)} />
                <IconButton sym="x" label="Decline this request (the patient is told gently)" disabled={busy} onClick={() => ask({ title: `Decline ${a.patientName}'s ${serviceLabel(a.type)} request?`, text: "The patient is told gently.", ok: "Decline", cancel: "Keep", danger: true }).then((y) => y && run(() => staff.setStatus(a, "CANCELLED"), "Declined. The patient has been told gently."))} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="plan-bar">
        <DateInput min={Dates.toInput(Date.now())} value={date} onChange={setDate} label="Scan date" />
        <TimeSelect value={slot} onChange={setSlot} allowEmpty />
        <select value={doctor} onChange={(e) => setDoctor(e.target.value)} aria-label="Doctor">
          <option value="">Doctor (optional)</option>
          {[...doctors].sort((a, b) => a.name.localeCompare(b.name)).map((d) => <option key={d.id} value={d.name}>{d.name}</option>)}
        </select>
        <button
          disabled={busy || chosen.length === 0 || !when || !!dateError}
          onClick={() => run(() => staff.plan(chosen, when, doctor, holidays), `Planned ${chosen.length} for ${Dates.dateTime(when)}. Each patient has been told.`)}
        >
          Plan {chosen.length} and notify
        </button>
        {dateError && <span className="error" style={{ margin: 0 }}>{dateError}</span>}
        {!dateError && (kind === "off" || kind === "closed") && <span className="waiting-note">⚠ Not a usual {serviceLabel(type)} day. Open it as an extra day in the calendar, or plan anyway.</span>}
        {!dateError && over && <span className="waiting-note">⚠ {already} already booked; this goes over the limit of {sd.capacity}.</span>}
        {!dateError && day > 0 && already > 0 && !over && <span className="waiting-note">{already} already booked that day.</span>}
      </div>
      {editing && <PriorityEditor a={editing} onClose={() => setEditing(null)} />}
    </Card>
  );
}


function PriorityEditor({ a, onClose }: { a: Appointment; onClose: () => void }) {
  const { staff, run, busy } = useApp();
  const [source, setSource] = useState<Source>(a.source);
  const [reason, setReason] = useState(a.priorityReason);
  return (
    <Modal title={`Priority: ${a.patientName}`} onClose={onClose}>
      <PriorityFields source={source} reason={reason} onSource={setSource} onReason={setReason} />
      <div className="modal-actions">
        <button className="btn-outline" onClick={onClose}>Cancel</button>
        <button disabled={busy} onClick={async () => { if (await run(() => staff.setPriority(a, source, reason.trim()), "Priority saved.")) onClose(); }}>Save</button>
      </div>
    </Modal>
  );
}

/**
 * While a patient is being dragged, scroll the page when the pointer is near the top or bottom edge,
 * so the calendar can be reached even when it is below the screen. Faster the closer to the edge.
 */
function useDragAutoScroll() {
  useEffect(() => {
    const EDGE = 90;
    let speed = 0;
    let frame = 0;
    const step = () => {
      if (speed) { window.scrollBy(0, speed); frame = requestAnimationFrame(step); } else frame = 0;
    };
    const over = (e: DragEvent) => {
      const y = e.clientY;
      const h = window.innerHeight;
      speed = y < EDGE ? -Math.ceil((EDGE - y) / 4) : y > h - EDGE ? Math.ceil((y - (h - EDGE)) / 4) : 0;
      if (speed && !frame) frame = requestAnimationFrame(step);
    };
    const stop = () => { speed = 0; };
    document.addEventListener("dragover", over);
    document.addEventListener("dragend", stop);
    document.addEventListener("drop", stop);
    return () => {
      document.removeEventListener("dragover", over);
      document.removeEventListener("dragend", stop);
      document.removeEventListener("drop", stop);
      cancelAnimationFrame(frame);
    };
  }, []);
}
