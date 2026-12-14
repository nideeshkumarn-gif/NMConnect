import { useState } from "react";
import { useCollection } from "../data";
import {
  Appointment, Dates, PET_CATEGORY_LABEL, RELATION_LABEL, Person, SERVICE_TYPES, SEX_LABEL, byPriority, isScan,
} from "../model";
import { Card, Empty, Muted, OpenFileButton, PriorityTag, ScanName, StatusChip } from "../ui";
import { UnplanDialog, dragAppt } from "./Calendar";
import { PlanState, isFor, planState, usePeople } from "./Patients";
import { DetailsDialog, MissingTag } from "./ScanDetails";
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
  // Compact: one line per patient. Remembered on this computer. A row can be opened on its own.
  const [compact, setCompactState] = useState(() => localStorage.getItem("nm.planCompact") === "1");
  const setCompact = (v: boolean) => { setCompactState(v); localStorage.setItem("nm.planCompact", v ? "1" : "0"); setOpenRows(new Set()); };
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
        <button className="btn-outline btn-sm" onClick={() => setCompact(!compact)} aria-pressed={compact}>{compact ? "Show full details" : "One line each"}</button>
        <Muted>Drag a patient onto a day in the calendar below to give them a date, or to move their date. The page scrolls down while you drag near the bottom edge.</Muted>
      </div>
      {loading ? <Empty>Loading…</Empty> : list.length === 0 ? <Empty>{show === "unplanned" ? "Nobody waiting for a date." : show === "planned" ? "No upcoming planned scans." : "No scan patients."}</Empty> : (
        <div className="plan-list">
          <table className={`table zebra ${compact ? "compact" : ""}`}>
            <thead>
              <tr><th /><th>Patient</th><th>Age / Sex</th><th>Diagnosis</th><th>Scan</th><th>Category</th><th>Date</th><th>Priority</th><th>Form</th><th /></tr>
            </thead>
            <tbody>
              {list.map((a) => {
                const p = personOf(a);
                const st = planState(a);
                const pet = SERVICE_TYPES[a.type].category === "PET";
                const rankName = [p?.servingRank, p?.relation === "SELF" ? "" : p?.servingName].filter(Boolean).join(" ");
                const canDrag = st === "unplanned" || (st === "planned" && a.status !== "CHECKED_IN");
                const short = compact && !openRows.has(a.id);
                return (
                  <tr key={a.id} draggable={canDrag} className={`pl-row-${st} ${canDrag ? "draggable" : ""} ${selected === a.id ? "row-sel" : ""}`} aria-selected={selected === a.id}
                    onClick={() => setSelected(a.id)} onDragStart={(e) => { setSelected(a.id); dragAppt(e, a); onDragType(a); }}>
                    <td className="drag-handle" aria-hidden>{canDrag ? "⠿" : ""}</td>
                    <td>
                      {compact && <button className="btn-text row-fold" onClick={() => toggleRow(a.id)} aria-label={short ? "Show details" : "Hide details"}>{short ? "▸" : "▾"}</button>}
                      <button className="link-btn" onClick={() => setEditing(a)}><b>{a.patientName}</b></button> {!short && <MissingTag a={a} p={p} />}
                      {!short && <><Muted>{[p && p.relation !== "SELF" ? `${RELATION_LABEL[p.relation]} of` : "", rankName].filter(Boolean).join(" ")}</Muted>
                      <Muted>{[p ? SERVICE_SHORT[p.category] : "", p?.relation === "SELF" ? "Self" : "", p?.addedByStaff ? "Added at reception" : ""].filter(Boolean).join(" · ")}</Muted></>}
                    </td>
                    <td className="nowrap">{ageSex(p) || <Muted>—</Muted>}</td>
                    <td>{short ? <span className="one-line" title={a.diagnosis}>{a.diagnosis || "—"}</span> : a.diagnosis || <Muted>—</Muted>}</td>
                    <td><ScanName type={a.type} /></td>
                    <td>{pet ? (a.petCategory ? <span className="cat-tag">{PET_CATEGORY_LABEL[a.petCategory]}</span> : <span className="muted">Not set</span>) : <span className="muted">—</span>}</td>
                    <td className="nowrap">
                      {st === "unplanned"
                        ? (short && suggested.has(a.id) ? <SuggestedBadge s={suggested.get(a.id)} /> : <><span className="pl-badge pl-unplanned">Unplanned</span>{suggested.has(a.id) && <div><SuggestedBadge s={suggested.get(a.id)} /></div>}</>)
                        : <><span className="pl-badge pl-planned">{Dates.date(a.dateTime)}</span>{!short && <Muted>{Dates.time(a.dateTime)} · <StatusChip status={a.status} /></Muted>}</>}
                    </td>
                    <td><PriorityTag a={a} />{a.source === "OPD" && !a.priorityReason && <Muted>OPD</Muted>}</td>
                    <td>{a.requisitionUrl ? <OpenFileButton fileRef={a.requisitionUrl} label="View" /> : <Muted>None</Muted>}</td>
                    <td className="actions nowrap">
                      <NotesButton a={a} />
                      {st === "planned" && a.status !== "CHECKED_IN" && <button className="btn-outline" onClick={() => setUnplanning(a)}>Unplan</button>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {editing && <DetailsDialog a={editing} onClose={() => setEditing(null)} />}
      {unplanning && <UnplanDialog a={unplanning} onClose={() => setUnplanning(null)} />}
      {list.length > 0 && <Muted>{unplanned.length} waiting for a date · {planned.length} planned ahead. Tap a name to fill in details.</Muted>}
    </Card>
  );
}
