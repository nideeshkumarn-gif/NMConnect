import { useState } from "react";
import { useCollection } from "../data";
import {
  Appointment, PET_CATEGORY_LABEL, RELATION_LABEL, Person, SERVICE_TYPES, SEX_LABEL, byPriority, isScan, isUnplanned, serviceLabel,
} from "../model";
import { Card, Empty, Muted, OpenFileButton, PriorityTag } from "../ui";
import { dragAppt } from "./Calendar";
import { isFor, usePeople } from "./Patients";
import { DetailsDialog } from "./ScanDetails";

const SERVICE_SHORT = { SERVICE: "Serving", VETERAN: "Veteran", CIVIL: "Civilian" } as const;

export function ageSex(p: Person | undefined): string {
  if (!p) return "";
  const sex = p.sex === "OTHER" ? "" : SEX_LABEL[p.sex][0];
  return [p.age ? `${p.age}` : "", sex].filter(Boolean).join(" / ");
}

/**
 * Every scan request still waiting for a date, one row each, with what's needed to decide.
 * Drag a row onto a day in the calendar to plan it.
 */
export function ToPlanList({ onDragType }: { onDragType: (a: Appointment) => void }) {
  const { rows: appts, loading } = useCollection("appointments");
  const { people } = usePeople();
  const [filter, setFilter] = useState<"ALL" | "PET" | "GAMMA">("ALL");
  const [editing, setEditing] = useState<Appointment | null>(null);
  const list = appts
    .filter((a) => isUnplanned(a) && isScan(a.type) && (filter === "ALL" || SERVICE_TYPES[a.type].category === filter))
    .sort(byPriority);
  const personOf = (a: Appointment) => people.find((p) => isFor(a, p));

  return (
    <Card>
      <div className="row between" style={{ alignItems: "center" }}>
        <Muted>Drag a patient onto a day in the calendar to give them a date.</Muted>
        <div className="seg seg-sm">
          {(["ALL", "PET", "GAMMA"] as const).map((f) => (
            <button key={f} className={filter === f ? "on" : ""} onClick={() => setFilter(f)}>{f === "ALL" ? "All" : f === "PET" ? "PET" : "Gamma"}</button>
          ))}
        </div>
      </div>
      {loading ? <Empty>Loading…</Empty> : list.length === 0 ? <Empty>Nobody waiting for a date.</Empty> : (
        <div className="plan-list">
          <table className="table">
            <thead>
              <tr><th /><th>Patient</th><th>Age / Sex</th><th>Diagnosis</th><th>Scan</th><th>Priority</th><th>Form</th></tr>
            </thead>
            <tbody>
              {list.map((a) => {
                const p = personOf(a);
                const pet = SERVICE_TYPES[a.type].category === "PET";
                const rankName = [p?.servingRank, p?.relation === "SELF" ? "" : p?.servingName].filter(Boolean).join(" ");
                return (
                  <tr key={a.id} draggable className="draggable" onDragStart={(e) => { dragAppt(e, a); onDragType(a); }}>
                    <td className="drag-handle" aria-hidden>⠿</td>
                    <td>
                      <button className="link-btn" onClick={() => setEditing(a)}><b>{a.patientName}</b></button>
                      <Muted>{[p && p.relation !== "SELF" ? `${RELATION_LABEL[p.relation]} of` : "", rankName].filter(Boolean).join(" ")}</Muted>
                      <Muted>{[p ? SERVICE_SHORT[p.category] : "", p?.relation === "SELF" ? "Self" : ""].filter(Boolean).join(" · ")}</Muted>
                    </td>
                    <td className="nowrap">{ageSex(p) || <Muted>—</Muted>}</td>
                    <td>{a.diagnosis || <Muted>—</Muted>}</td>
                    <td>
                      {serviceLabel(a.type)}
                      {pet && <Muted>{a.petCategory ? PET_CATEGORY_LABEL[a.petCategory] : "Category not set"}</Muted>}
                    </td>
                    <td><PriorityTag a={a} />{a.source === "OPD" && !a.priorityReason && <Muted>OPD</Muted>}</td>
                    <td>{a.requisitionUrl ? <OpenFileButton fileRef={a.requisitionUrl} label="View" /> : <Muted>None</Muted>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {editing && <DetailsDialog a={editing} onClose={() => setEditing(null)} />}
      {list.length > 0 && <Muted>{list.length} waiting. Tap a name to fill in details.</Muted>}
    </Card>
  );
}
