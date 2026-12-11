import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from "react";
import { useApp, useCollection } from "../data";
import { CATEGORY_LABEL, Dates, Rules, SERVICE_TYPES, byPriority, dayKind, isScan, isUnplanned, isUrgent, scanDayFor, serviceLabel, } from "../model";
import { Card, Empty, Modal, Muted, OpenFileButton, PriorityFields, PriorityTag, Section } from "../ui";
import { PlanningCalendar } from "./Calendar";
import { ToPlanList } from "./PlanList";
import { PrintScheduleDialog } from "./PrintSchedule";
import { MobilityChip, usePeople } from "./Patients";
/** Gamma scans are planned once a few similar requests have come in. */
const GAMMA_BATCH = 2;
export function Planning() {
    const { rows: appts, loading } = useCollection("appointments");
    const { rows: slots } = useCollection("openSlots");
    const [calType, setCalType] = useState("PET_CT_FDG");
    const [dates, setDates] = useState({});
    const [printing, setPrinting] = useState(false);
    const waiting = appts.filter((a) => isUnplanned(a) && isScan(a.type));
    const groups = new Map();
    for (const a of waiting.sort(byPriority))
        groups.set(a.type, [...(groups.get(a.type) ?? []), a]);
    // Groups with ICU / ward / priority patients first, then the biggest groups.
    const ordered = [...groups.entries()].sort((a, b) => Number(!a[1].some(isUrgent)) - Number(!b[1].some(isUrgent)) || b[1].length - a[1].length);
    const liveSlots = slots
        .filter((s) => (s.status === "OPEN" || s.status === "CLAIMED") && s.dateTime >= Dates.today())
        .sort((a, b) => a.dateTime - b.dateTime);
    return (_jsxs(_Fragment, { children: [_jsxs("div", { className: "title-row", children: [_jsx("h1", { children: "Scan planning" }), _jsx("button", { className: "btn-outline", onClick: () => setPrinting(true), children: "Print schedule" })] }), printing && _jsx(PrintScheduleDialog, { onClose: () => setPrinting(false) }), _jsxs("div", { className: "plan-split", children: [_jsx(Section, { title: "Still to be planned", count: waiting.length, children: _jsx(ToPlanList, { onDragType: (a) => setCalType(a.type) }) }), _jsx(Section, { title: "Planning calendar", children: _jsx(PlanningCalendar, { type: calType, onType: setCalType, waiting: groups.get(calType)?.length ?? 0, onPlanOn: (day) => {
                                setDates({ ...dates, [calType]: Dates.toInput(day) });
                                setTimeout(() => document.getElementById("group-" + calType)?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
                            } }) })] }), liveSlots.length > 0 && (_jsx(Section, { title: "Freed slots from cancellations", count: liveSlots.length, children: _jsx(Card, { children: _jsxs("table", { className: "table", children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { children: "When" }), _jsx("th", { children: "Scan" }), _jsx("th", { children: "Doctor" }), _jsx("th", { children: "Status" }), _jsx("th", {})] }) }), _jsx("tbody", { children: liveSlots.map((s) => _jsx(SlotRow, { slot: s, waiting: groups.get(s.type) ?? [] }, s.id)) })] }) }) })), _jsx(Section, { title: "Plan a batch by scan type", count: waiting.length, children: loading ? _jsx(Empty, { children: "Loading\u2026" }) : ordered.length === 0 ? _jsx(Card, { children: _jsx(Empty, { children: "No scan requests waiting. New requests appear here." }) }) : (ordered.map(([type, list]) => (_jsx(Group, { type: type, list: list, date: dates[type] ?? "", setDate: (v) => setDates((d) => ({ ...d, [type]: v })), onCalendar: () => { setCalType(type); window.scrollTo({ top: 0, behavior: "smooth" }); } }, type)))) })] }));
}
function SlotRow({ slot, waiting }) {
    const { staff, run, busy } = useApp();
    const [pick, setPick] = useState("");
    return (_jsxs("tr", { className: slot.status === "CLAIMED" ? "row-hl" : "", children: [_jsx("td", { className: "nowrap", children: Dates.dateTime(slot.dateTime) }), _jsx("td", { children: serviceLabel(slot.type) }), _jsx("td", { children: slot.doctorName }), _jsx("td", { children: slot.status === "CLAIMED"
                    ? _jsxs(_Fragment, { children: [_jsx("span", { className: "chip chip-requested", children: "Asked for" }), " ", _jsx("b", { children: slot.claimedByName })] })
                    : _jsxs("span", { className: "chip chip-confirmed", children: ["Open \u00B7 ", waiting.length, " waiting"] }) }), _jsx("td", { className: "actions", children: slot.status === "CLAIMED" ? (_jsxs(_Fragment, { children: [_jsx("button", { disabled: busy, onClick: () => run(() => staff.fillSlot(slot), `Confirmed for ${slot.claimedByName}. They have been told.`), children: "Confirm" }), _jsx("button", { disabled: busy, className: "btn-outline", onClick: () => run(() => staff.releaseSlot(slot), "Slot is open again."), children: "Release" })] })) : (_jsxs(_Fragment, { children: [waiting.length > 0 && (_jsxs(_Fragment, { children: [_jsxs("select", { value: pick, onChange: (e) => setPick(e.target.value), "aria-label": "Give to a waiting patient", children: [_jsx("option", { value: "", children: "Give to\u2026" }), waiting.map((a) => _jsx("option", { value: a.id, children: a.patientName }, a.id))] }), _jsx("button", { disabled: busy || !pick, onClick: () => {
                                        const a = waiting.find((x) => x.id === pick);
                                        if (a)
                                            run(() => staff.giveSlot(slot, a), `Booked for ${a.patientName}. They have been told.`).then(() => setPick(""));
                                    }, children: "Book" })] })), _jsx("button", { disabled: busy, className: "btn-text", onClick: () => confirm("Stop offering this slot?") && run(() => staff.withdrawSlot(slot), "Slot withdrawn."), children: "Withdraw" })] })) })] }));
}
function Group({ type, list, date, setDate, onCalendar }) {
    const { staff, run, busy } = useApp();
    const { rows: doctors } = useCollection("doctors");
    const { rows: holidays } = useCollection("holidays");
    const { rows: appts } = useCollection("appointments");
    const { rows: scanDays } = useCollection("scanDays");
    const { people } = usePeople();
    const [selected, setSelected] = useState(() => new Set(list.map((a) => a.id)));
    const [editing, setEditing] = useState(null);
    const [slot, setSlot] = useState("");
    const [doctor, setDoctor] = useState("");
    const category = SERVICE_TYPES[type].category;
    const chosen = list.filter((a) => selected.has(a.id));
    const ready = category !== "GAMMA" || list.length >= GAMMA_BATCH;
    const when = date && slot ? Dates.at(Dates.fromInput(date), ...slot.split(":").map(Number)) : 0;
    const dateError = date ? Rules.validateDate(Dates.fromInput(date), holidays) : null;
    const sd = scanDayFor(type, scanDays);
    const day = date ? Dates.fromInput(date) : 0;
    const kind = day ? dayKind(sd, day) : null;
    const already = day ? appts.filter((a) => a.type === type && a.dateTime > 0 && Dates.sameDay(a.dateTime, day) && a.status !== "CANCELLED" && a.status !== "NO_SHOW").length : 0;
    const over = sd.capacity > 0 && already + chosen.length > sd.capacity;
    const toggle = (id) => {
        const next = new Set(selected);
        if (next.has(id))
            next.delete(id);
        else
            next.add(id);
        setSelected(next);
    };
    return (_jsxs(Card, { children: [_jsxs("div", { className: "group-head", id: "group-" + type, children: [_jsxs("h2", { children: [serviceLabel(type), " ", _jsx("span", { className: "count", children: list.length })] }), _jsx("span", { className: "muted", children: CATEGORY_LABEL[category] }), ready
                        ? _jsx("span", { className: "ready", children: "Ready to plan" })
                        : _jsxs("span", { className: "waiting-note", children: ["Waiting for more requests (usually ", GAMMA_BATCH, " to 3)"] }), _jsx("button", { className: "btn-text", onClick: onCalendar, children: "Calendar" })] }), _jsxs("table", { className: "table", style: { marginTop: 10 }, children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { className: "check", children: _jsx("input", { type: "checkbox", "aria-label": "Select all", checked: chosen.length === list.length, onChange: (e) => setSelected(new Set(e.target.checked ? list.map((a) => a.id) : [])) }) }), _jsx("th", { children: "Patient" }), _jsx("th", { children: "Mobility" }), _jsx("th", { children: "Requested" }), _jsx("th", { children: "Requisition form" }), _jsx("th", { children: "Notes" }), _jsx("th", {})] }) }), _jsx("tbody", { children: list.map((a) => (_jsxs("tr", { children: [_jsx("td", { className: "check", children: _jsx("input", { type: "checkbox", checked: selected.has(a.id), onChange: () => toggle(a.id), "aria-label": `Select ${a.patientName}` }) }), _jsxs("td", { children: [_jsx("b", { children: a.patientName }), _jsx(PriorityTag, { a: a })] }), _jsx("td", { children: (() => { const p = people.find((x) => x.id && x.id === a.personId); return p ? _jsx(MobilityChip, { m: p.mobility }) : null; })() }), _jsx("td", { className: "nowrap", children: a.createdAt ? Dates.date(a.createdAt) : "" }), _jsx("td", { children: a.requisitionUrl ? _jsx(OpenFileButton, { fileRef: a.requisitionUrl, label: a.requisitionName ? `Open ${short(a.requisitionName)}` : "Open form" }) : _jsx(Muted, { children: "Not attached" }) }), _jsx("td", { children: a.notes && _jsx(Muted, { children: a.notes }) }), _jsxs("td", { className: "actions", children: [_jsx("button", { className: "btn-text", onClick: () => setEditing(a), children: "Priority" }), _jsx("button", { className: "btn-text", disabled: busy, onClick: () => confirm(`Decline ${a.patientName}'s ${serviceLabel(a.type)} request?`) && run(() => staff.setStatus(a, "CANCELLED"), "Declined. The patient has been told gently."), children: "Decline" })] })] }, a.id))) })] }), _jsxs("div", { className: "plan-bar", children: [_jsx("input", { type: "date", min: Dates.toInput(Date.now()), value: date, onChange: (e) => setDate(e.target.value), "aria-label": "Scan date" }), _jsxs("select", { value: slot, onChange: (e) => setSlot(e.target.value), "aria-label": "Reporting time", children: [_jsx("option", { value: "", children: "Time\u2026" }), Dates.slots.map((s) => _jsx("option", { value: s.join(":"), children: Dates.slotLabel(s) }, s.join(":")))] }), _jsxs("select", { value: doctor, onChange: (e) => setDoctor(e.target.value), "aria-label": "Doctor", children: [_jsx("option", { value: "", children: "Doctor (optional)" }), [...doctors].sort((a, b) => a.name.localeCompare(b.name)).map((d) => _jsx("option", { value: d.name, children: d.name }, d.id))] }), _jsxs("button", { disabled: busy || chosen.length === 0 || !when || !!dateError, onClick: () => run(() => staff.plan(chosen, when, doctor, holidays), `Planned ${chosen.length} for ${Dates.dateTime(when)}. Each patient has been told.`), children: ["Plan ", chosen.length, " and notify"] }), dateError && _jsx("span", { className: "error", style: { margin: 0 }, children: dateError }), !dateError && (kind === "off" || kind === "closed") && _jsxs("span", { className: "waiting-note", children: ["\u26A0 Not a usual ", serviceLabel(type), " day. Open it as an extra day in the calendar, or plan anyway."] }), !dateError && over && _jsxs("span", { className: "waiting-note", children: ["\u26A0 ", already, " already booked; this goes over the limit of ", sd.capacity, "."] }), !dateError && day > 0 && already > 0 && !over && _jsxs("span", { className: "waiting-note", children: [already, " already booked that day."] })] }), editing && _jsx(PriorityEditor, { a: editing, onClose: () => setEditing(null) })] }));
}
const short = (name) => (name.length > 22 ? name.slice(0, 20) + "…" : name);
function PriorityEditor({ a, onClose }) {
    const { staff, run, busy } = useApp();
    const [source, setSource] = useState(a.source);
    const [reason, setReason] = useState(a.priorityReason);
    return (_jsxs(Modal, { title: `Priority: ${a.patientName}`, onClose: onClose, children: [_jsx(PriorityFields, { source: source, reason: reason, onSource: setSource, onReason: setReason }), _jsxs("div", { className: "modal-actions", children: [_jsx("button", { className: "btn-outline", onClick: onClose, children: "Cancel" }), _jsx("button", { disabled: busy, onClick: async () => { if (await run(() => staff.setPriority(a, source, reason.trim()), "Priority saved."))
                            onClose(); }, children: "Save" })] })] }));
}
