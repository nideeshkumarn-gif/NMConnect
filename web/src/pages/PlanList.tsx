import { useState } from "react";
import { useCollection } from "../data";
import {
  Appointment, Dates, PET_CATEGORY_LABEL, RELATION_LABEL, Person, SERVICE_TYPES, SEX_LABEL, STATUS_LABEL, byPriority, isScan, locationText, serviceLabel,
} from "../model";
import { Card, Empty, IconButton, Muted, OpenFileButton, PriorityTag, ScanName, StatusChip, shortDate } from "../ui";
import { TimeEdit, UnplanDialog, dragAppt } from "./Calendar";
import { PlanState, isFor, planState, usePeople } from "./Patients";
import { DetailsDialog, MissingTag, missingDetails } from "./ScanDetails";
import { NotesButton } from "./Team";
import { SuggestedBadge, useFdgSuggestions } from "./Suggest";

const SERVICE_SHORT = { SERVICE: "Serving", VETERAN: "Veteran", CIVIL: "Civilian" } as const;

export function ageSex(p: Person | undefined): string {
  if (!p) return "";
  const sex = p.sex === "OTHER" ? "" : SEX_LABEL[p.sex][0];
  return [p.age ? `${p.age}` : "", sex].filter(Boolean).join(" / ");
}

type Show = "ALL" | PlanState;

/**
 * Every scan patient on one list, colour coded: amber = still to be planned, green = has a date.
 * Drag a row onto a day in the calendar below: an unplanned patient gets that date, a planned one moves.
 */
export function PatientBoard({ onDragType }: { onDragType: (a: Appointment) => void }) {
  const { rows: appts, loading } = useCollection("appointments");
  const { people } = usePeople();
  const [show, setShow] = useState<Show>("unplanned");
  const [filter, setFilter] = useState<"ALL" | "PET" | "GAMMA">("ALL");
  const [editing, setEditing] = useState<Appointment | null>(null);
  const [unplanning, setUnplanning] = useState<Appointment | null>(null);
  // One line per patient; ▸ opens a row's details underneath. "Show all details" opens every row (remembered on this computer).
  const [full, setFullState] = useState(() => localStorage.getItem("nm.planFull") === "1");
  const setFull = (v: boolean) => { setFullState(v); localStorage.setItem("nm.planFull", v ? "1" : "0"); setOpenRows(new Set()); };
  // The row staff last clicked stays highlighted (accent tint + outline), so it never looks like the grey alternate rows.
  const [selected, setSelected] = useState<string | null>(null);
  const [openRows, setOpenRows] = useState<Set<string>>(new Set());
  const toggleRow = (id: string) => setOpenRows((o) => { const n = new Set(o); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const scans = appts.filter((a) => isScan(a.type) && planState(a) && (filter === "ALL" || SERVICE_TYPES[a.type].category === filter));
  const unplanned = scans.filter((a) => planState(a) === "unplanned").sort(byPriority);
  const planned = scans.filter((a) => planState(a) === "planned").sort((a, b) => a.dateTime - b.dateTime);
  const list = show === "unplanned" ? unplanned : show === "planned" ? planned : [...unplanned, ...planned];
  const personOf = (a: Appointment) => people.find((p) => isFor(a, p));
  const suggested = useFdgSuggestions().byId;

  return (
    <Card>
      <div className="board-head">
        <div className="seg seg-sm" role="tablist" aria-label="Which patients">
          <button className={show === "unplanned" ? "on" : ""} onClick={() => setShow("unplanned")}><span className="pl-dot pl-dot-unplanned" />Unplanned <b>{unplanned.length}</b></button>
          <button className={show === "planned" ? "on" : ""} onClick={() => setShow("planned")}><span className="pl-dot pl-dot-planned" />Planned <b>{planned.length}</b></button>
          <button className={show === "ALL" ? "on" : ""} onClick={() => setShow("ALL")}>All</button>
        </div>
        <div className="seg seg-sm" aria-label="Scan kind">
          {(["ALL", "PET", "GAMMA"] as const).map((f) => (
            <button key={f} className={filter === f ? "on" : ""} onClick={() => setFilter(f)}>{f === "ALL" ? "All scans" : f === "PET" ? "PET" : "Gamma"}</button>
          ))}
        </div>
        <button className="btn-outline btn-sm" onClick={() => setFull(!full)} aria-pressed={full}>{full ? "Hide details" : "Show all details"}</button>
        <span className="muted board-hint" title="Drag a patient onto a day in the calendar below to give them a date, or to move their date. The page scrolls down while you drag near the bottom edge.">Drag a row onto a calendar day to plan or move it.</span>
      </div>
      {loading ? <Empty>Loading…</Empty> : list.length === 0 ? <Empty>{show === "unplanned" ? "Nobody waiting for a date." : show === "planned" ? "No upcoming planned scans." : "No scan patients."}</Empty> : (
        <div className="plan-list">
          <table className="table zebra-rows one-line-rows">
            <thead>
              <tr><th /><th>Patient</th><th title="Age / Sex">Age</th><th>Diagnosis</th><th>Scan</th><th>Category</th><th title="Where the patient is staying, and time to reach the hospital">Location</th><th>Date</th><th title="ICU, ward, priority reason">Priority</th><th /></tr>
            </thead>
            <tbody>
              {list.flatMap((a, i) => {
                const p = personOf(a);
                const st = planState(a);
                const pet = SERVICE_TYPES[a.type].category === "PET";
                const rankName = [p?.servingRank, p?.relation === "SELF" ? "" : p?.servingName].filter(Boolean).join(" ");
                const canDrag = st === "unplanned" || (st === "planned" && a.status !== "CHECKED_IN");
                const open = full || openRows.has(a.id);
                const sug = suggested.get(a.id);
                const who = [
                  p && p.relation !== "SELF" ? `${RELATION_LABEL[p.relation]} of ${rankName}`.trim() : rankName,
                  p ? SERVICE_SHORT[p.category] : "", p?.relation === "SELF" ? "Self" : "",
                ].filter(Boolean).join(" · ");
                const miss = missingDetails(a, p);
                const loc = locationText(p);
                const cls = `pl-row-${st} ${i % 2 ? "alt" : ""}`;
                const rows = [
                  <tr key={a.id} draggable={canDrag} className={`${cls} ${canDrag ? "draggable" : ""} ${selected === a.id ? "row-sel" : ""}`} aria-selected={selected === a.id}
                    onClick={() => setSelected(a.id)} onDragStart={(e) => { setSelected(a.id); dragAppt(e, a); onDragType(a); }}>
                    <td className="drag-handle" aria-hidden>{canDrag ? "⠿" : ""}</td>
                    <td className="pl-name">
                      <button className="btn-text row-fold" onClick={(e) => { e.stopPropagation(); setSelected(a.id); toggleRow(a.id); }} aria-expanded={open} aria-label={open ? "Hide details" : "Show details"} title={open ? "Hide details" : "Show details"}>{open ? "▾" : "▸"}</button>
                      <button className="link-btn" onClick={() => setEditing(a)} title={[who, p?.addedByStaff ? "Added at reception" : "", "Click to fill in details"].filter(Boolean).join(" · ")}><b>{a.patientName}</b></button>
                      <MissingTag a={a} p={p} icon />
                    </td>
                    <td className="nowrap">{ageSex(p).replace(" / ", "") || <span className="muted">—</span>}</td>
                    <td><span className="one-line" title={a.diagnosis}>{a.diagnosis || <span className="muted">—</span>}</span></td>
                    <td><span className="one-line scan-cell" title={serviceLabel(a.type)}><ScanName type={a.type} short /></span></td>
                    <td>{pet ? (a.petCategory ? <span className="cat-tag">{PET_CATEGORY_LABEL[a.petCategory]}</span> : <span className="muted" title="PET category not set">?</span>) : null}</td>
                    <td>{loc ? <span className="one-line loc-cell" title={loc}>{loc}</span> : <span className="muted" title="Residence not filled in">—</span>}</td>
                    <td className="nowrap">
                      {st === "unplanned"
                        ? (sug ? <SuggestedBadge s={sug} short /> : <span className="pl-dot pl-dot-unplanned" role="img" aria-label="Unplanned: waiting for a date" title="Unplanned: waiting for a date" />)
                        : <span className="pl-badge pl-planned" title={`${Dates.dateTime(a.dateTime)} · ${STATUS_LABEL[a.status]}`}>{shortDate(a.dateTime)}</span>}
                    </td>
                    <td><PriorityTag a={a} icons /></td>
                    <td className="actions nowrap icon-actions">
                      {a.requisitionUrl ? <OpenFileButton fileRef={a.requisitionUrl} label="View requisition form" icon /> : <span className="icon-gap" title="No requisition form" />}
                      <NotesButton a={a} icon />
                      {st === "planned" && a.status !== "CHECKED_IN" && <IconButton sym="unplan" label="Unplan: back to the unplanned list" onClick={() => setUnplanning(a)} />}
                    </td>
                  </tr>,
                ];
                if (open) rows.push(
                  <tr key={a.id + "-d"} className={`${cls} pl-detail ${selected === a.id ? "row-sel" : ""}`} onClick={() => setSelected(a.id)}>
                    <td />
                    <td colSpan={9}>
                      <div className="pl-detail-grid">
                        {who && <span>{who}</span>}
                        {p?.addedByStaff && <span>Added at reception</span>}
                        {a.diagnosis && <span>Diagnosis: {a.diagnosis}</span>}
                        {loc && <span>Location: {loc}</span>}
                        <span>{serviceLabel(a.type)}</span>
                        {pet && <span>Category: {a.petCategory ? PET_CATEGORY_LABEL[a.petCategory] : "not set"}</span>}
                        {st === "planned" ? <span>{Dates.date(a.dateTime)} · {a.status === "CHECKED_IN" ? Dates.time(a.dateTime) : <TimeEdit a={a} />} · <StatusChip status={a.status} /></span> : sug ? <span>{sug.day ? `Suggested ${Dates.date(sug.day)} (not booked yet)` : `No suggested date fits: ${sug.problem}`}</span> : <span>Unplanned: waiting for a date</span>}
                        {a.source !== "OPD" && <span>{a.source === "ICU" ? "ICU" : "Ward"} patient</span>}
                        {a.priorityReason && <span className="prio-reason">⚑ {a.priorityReason}</span>}
                        {miss.length > 0 && <span className="warn-text">Missing: {miss.join(", ")}</span>}
                        {!a.requisitionUrl && <span className="muted">No requisition form</span>}
                      </div>
                    </td>
                  </tr>,
                );
                return rows;
              })}
            </tbody>
          </table>
        </div>
      )}
      {editing && <DetailsDialog a={editing} onClose={() => setEditing(null)} />}
      {unplanning && <UnplanDialog a={unplanning} onClose={() => setUnplanning(null)} />}
      {list.length > 0 && <Muted>{unplanned.length} waiting for a date · {planned.length} planned ahead. Tap a name to fill in details, ▸ to see more. Hover a symbol to see what it means.</Muted>}
    </Card>
  );
}
