import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from "react";
import { useCollection } from "../data";
import { PET_CATEGORY_LABEL, RELATION_LABEL, SERVICE_TYPES, SEX_LABEL, byPriority, isScan, isUnplanned, serviceLabel, } from "../model";
import { Card, Empty, Muted, OpenFileButton, PriorityTag } from "../ui";
import { dragAppt } from "./Calendar";
import { isFor, usePeople } from "./Patients";
import { DetailsDialog } from "./ScanDetails";
const SERVICE_SHORT = { SERVICE: "Serving", VETERAN: "Veteran", CIVIL: "Civilian" };
export function ageSex(p) {
    if (!p)
        return "";
    const sex = p.sex === "OTHER" ? "" : SEX_LABEL[p.sex][0];
    return [p.age ? `${p.age}` : "", sex].filter(Boolean).join(" / ");
}
/**
 * Every scan request still waiting for a date, one row each, with what's needed to decide.
 * Drag a row onto a day in the calendar to plan it.
 */
export function ToPlanList({ onDragType }) {
    const { rows: appts, loading } = useCollection("appointments");
    const { people } = usePeople();
    const [filter, setFilter] = useState("ALL");
    const [editing, setEditing] = useState(null);
    const list = appts
        .filter((a) => isUnplanned(a) && isScan(a.type) && (filter === "ALL" || SERVICE_TYPES[a.type].category === filter))
        .sort(byPriority);
    const personOf = (a) => people.find((p) => isFor(a, p));
    return (_jsxs(Card, { children: [_jsxs("div", { className: "row between", style: { alignItems: "center" }, children: [_jsx(Muted, { children: "Drag a patient onto a day in the calendar to give them a date." }), _jsx("div", { className: "seg seg-sm", children: ["ALL", "PET", "GAMMA"].map((f) => (_jsx("button", { className: filter === f ? "on" : "", onClick: () => setFilter(f), children: f === "ALL" ? "All" : f === "PET" ? "PET" : "Gamma" }, f))) })] }), loading ? _jsx(Empty, { children: "Loading\u2026" }) : list.length === 0 ? _jsx(Empty, { children: "Nobody waiting for a date." }) : (_jsx("div", { className: "plan-list", children: _jsxs("table", { className: "table", children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", {}), _jsx("th", { children: "Patient" }), _jsx("th", { children: "Age / Sex" }), _jsx("th", { children: "Diagnosis" }), _jsx("th", { children: "Scan" }), _jsx("th", { children: "Priority" }), _jsx("th", { children: "Form" })] }) }), _jsx("tbody", { children: list.map((a) => {
                                const p = personOf(a);
                                const pet = SERVICE_TYPES[a.type].category === "PET";
                                const rankName = [p?.servingRank, p?.relation === "SELF" ? "" : p?.servingName].filter(Boolean).join(" ");
                                return (_jsxs("tr", { draggable: true, className: "draggable", onDragStart: (e) => { dragAppt(e, a); onDragType(a); }, children: [_jsx("td", { className: "drag-handle", "aria-hidden": true, children: "\u283F" }), _jsxs("td", { children: [_jsx("button", { className: "link-btn", onClick: () => setEditing(a), children: _jsx("b", { children: a.patientName }) }), _jsx(Muted, { children: [p && p.relation !== "SELF" ? `${RELATION_LABEL[p.relation]} of` : "", rankName].filter(Boolean).join(" ") }), _jsx(Muted, { children: [p ? SERVICE_SHORT[p.category] : "", p?.relation === "SELF" ? "Self" : ""].filter(Boolean).join(" · ") })] }), _jsx("td", { className: "nowrap", children: ageSex(p) || _jsx(Muted, { children: "\u2014" }) }), _jsx("td", { children: a.diagnosis || _jsx(Muted, { children: "\u2014" }) }), _jsxs("td", { children: [serviceLabel(a.type), pet && _jsx(Muted, { children: a.petCategory ? PET_CATEGORY_LABEL[a.petCategory] : "Category not set" })] }), _jsxs("td", { children: [_jsx(PriorityTag, { a: a }), a.source === "OPD" && !a.priorityReason && _jsx(Muted, { children: "OPD" })] }), _jsx("td", { children: a.requisitionUrl ? _jsx(OpenFileButton, { fileRef: a.requisitionUrl, label: "View" }) : _jsx(Muted, { children: "None" }) })] }, a.id));
                            }) })] }) })), editing && _jsx(DetailsDialog, { a: editing, onClose: () => setEditing(null) }), list.length > 0 && _jsxs(Muted, { children: [list.length, " waiting. Tap a name to fill in details."] })] }));
}
