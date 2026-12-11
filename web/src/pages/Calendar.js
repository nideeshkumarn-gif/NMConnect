import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from "react";
import { useApp, useCollection } from "../data";
import { DAY_NAMES, Dates, Messages, Rules, SERVICE_TYPES, dayKind, isScan, scanDayFor, serviceGroup, serviceLabel, } from "../model";
import { Card, Modal, Muted, OpenFileButton, PriorityTag, StatusChip } from "../ui";
import { downloadText, worklistCsv, worklistFileName } from "../worklist";
import { AddPatientDialog, DetailsDialog, MissingTag } from "./ScanDetails";
import { isFor, servingLine, usePeople } from "./Patients";
/** Drag data type for an appointment id (from the planning list or a calendar day). */
export const DRAG_TYPE = "application/x-nm-appointment";
export function dragAppt(e, a) {
    e.dataTransfer.setData(DRAG_TYPE, a.id);
    e.dataTransfer.effectAllowed = "move";
}
export const SCAN_TYPES = Object.keys(SERVICE_TYPES).filter(isScan);
/** Scan types under a heading: "PET-CT", then the gamma body-system groups, in list order. */
const SCAN_GROUPS = SCAN_TYPES.reduce((acc, t) => {
    const g = serviceGroup(t) || "PET-CT";
    if (acc.length && acc[acc.length - 1][0] === g)
        acc[acc.length - 1][1].push(t);
    else
        acc.push([g, [t]]);
    return acc;
}, []);
const counted = (a) => a.dateTime > 0 && a.status !== "CANCELLED" && a.status !== "NO_SHOW";
/**
 * Month view of the days a scan runs: the usual weekdays (FDG: Mon, Wed, Fri), extra days opened
 * for load, and closed days, with how many are booked on each.
 */
export function PlanningCalendar({ type, onType, waiting, onPlanOn }) {
    const { staff, run, busy } = useApp();
    const { rows: appts } = useCollection("appointments");
    const { rows: scanDays } = useCollection("scanDays");
    const { rows: holidays } = useCollection("holidays");
    const { people } = usePeople();
    const [month, setMonth] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1).getTime(); });
    const [picked, setPicked] = useState(null);
    const [moving, setMoving] = useState(null);
    const [editing, setEditing] = useState(null);
    const [adding, setAdding] = useState(false);
    const [dropOn, setDropOn] = useState(null);
    const [planning, setPlanning] = useState(null);
    const [moveTo, setMoveTo] = useState(0);
    /** A patient dropped on a day: plan an unplanned request, or move a planned one. */
    const dropped = (id, day) => {
        const a = appts.find((x) => x.id === id);
        if (!a)
            return;
        setPicked(day);
        if (a.dateTime === 0)
            setPlanning({ a, day });
        else if (!Dates.sameDay(a.dateTime, day)) {
            setMoveTo(day);
            setMoving(a);
        }
    };
    const personOf = (a) => people.find((p) => isFor(a, p));
    const sd = scanDayFor(type, scanDays);
    const booked = appts.filter((a) => a.type === type && counted(a));
    const m = new Date(month);
    const first = new Date(m.getFullYear(), m.getMonth(), 1);
    const lead = (first.getDay() + 6) % 7;
    const daysIn = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate();
    const cells = [...Array(lead).fill(null), ...Array.from({ length: daysIn }, (_, i) => new Date(m.getFullYear(), m.getMonth(), i + 1).getTime())];
    while (cells.length % 7)
        cells.push(null);
    const shiftMonth = (n) => setMonth(new Date(m.getFullYear(), m.getMonth() + n, 1).getTime());
    const save = (patch, done) => run(() => staff.saveScanDay({ ...sd, ...patch }), done);
    const pickedKind = picked ? dayKind(sd, picked) : null;
    const pickedList = picked ? booked.filter((a) => Dates.sameDay(a.dateTime, picked)).sort((a, b) => a.dateTime - b.dateTime) : [];
    const pickedHoliday = picked ? holidays.find((h) => Dates.sameDay(h.date, picked)) : undefined;
    return (_jsxs(Card, { children: [_jsxs("div", { className: "cal-head", children: [_jsx("select", { value: type, onChange: (e) => { onType(e.target.value); setPicked(null); }, "aria-label": "Scan", children: SCAN_GROUPS.map(([g, ts]) => (_jsx("optgroup", { label: g, children: ts.map((t) => _jsx("option", { value: t, children: serviceLabel(t) }, t)) }, g))) }), _jsxs("div", { className: "cal-nav", children: [_jsx("button", { className: "btn-outline icon", onClick: () => shiftMonth(-1), "aria-label": "Previous month", children: "\u2039" }), _jsx("b", { children: m.toLocaleDateString("en-GB", { month: "long", year: "numeric" }) }), _jsx("button", { className: "btn-outline icon", onClick: () => shiftMonth(1), "aria-label": "Next month", children: "\u203A" })] }), _jsxs("div", { className: "cal-legend", children: [_jsxs("span", { children: [_jsx("i", { className: "lg lg-regular" }), "Scan day"] }), _jsxs("span", { children: [_jsx("i", { className: "lg lg-extra" }), "Extra day"] }), _jsxs("span", { children: [_jsx("i", { className: "lg lg-closed" }), "Closed"] })] })] }), _jsxs("div", { className: "cal", children: [DAY_NAMES.map((d) => _jsx("div", { className: "cal-dow", children: d }, d)), cells.map((day, i) => {
                        if (!day)
                            return _jsx("div", {}, "e" + i);
                        const kind = dayKind(sd, day);
                        const holiday = holidays.find((h) => Dates.sameDay(h.date, day));
                        const n = booked.filter((a) => Dates.sameDay(a.dateTime, day)).length;
                        const past = day < Dates.today();
                        const full = sd.capacity > 0 && n === sd.capacity;
                        const over = sd.capacity > 0 && n > sd.capacity;
                        return (_jsxs("button", { type: "button", onDragOver: (e) => { if (!past && e.dataTransfer.types.includes(DRAG_TYPE)) {
                                e.preventDefault();
                                e.dataTransfer.dropEffect = "move";
                                setDropOn(day);
                            } }, onDragLeave: () => setDropOn((d) => (d === day ? null : d)), onDrop: (e) => { e.preventDefault(); setDropOn(null); const id = e.dataTransfer.getData(DRAG_TYPE); if (id)
                                dropped(id, day); }, className: `cal-day k-${holiday ? "closed" : kind} ${past ? "past" : ""} ${picked === day ? "sel" : ""} ${day === Dates.today() ? "today" : ""} ${dropOn === day ? "drop" : ""}`, onClick: () => setPicked(day), children: [_jsx("span", { className: "cal-num", children: new Date(day).getDate() }), holiday ? _jsx("small", { children: holiday.name }) : kind === "extra" ? _jsx("small", { children: "Extra" }) : kind === "closed" ? _jsx("small", { children: "Closed" }) : null, n > 0 && _jsxs("span", { className: `cal-count ${full ? "full" : ""} ${over ? "over" : ""}`, title: sd.capacity ? `${n} of ${sd.capacity} booked` : `${n} booked`, children: [n, sd.capacity ? `/${sd.capacity}` : ""] })] }, day));
                    })] }), picked && (_jsxs("div", { className: "cal-panel", children: [_jsxs("div", { className: "row between", children: [_jsxs("div", { children: [_jsx("b", { children: Dates.date(picked) }), _jsxs(Muted, { children: [pickedHoliday ? `Holiday: ${pickedHoliday.name}` : pickedKind === "regular" ? `Usual ${serviceLabel(type)} day` : pickedKind === "extra" ? "Extra day opened" : pickedKind === "closed" ? "Closed for this scan" : `Not a usual ${serviceLabel(type)} day`, " · ", pickedList.length, " booked", sd.capacity ? ` of ${sd.capacity}` : "", sd.capacity > 0 && pickedList.length > sd.capacity && _jsxs("b", { className: "bad-text", children: [" \u00B7 ", pickedList.length - sd.capacity, " over capacity"] })] })] }), picked >= Dates.today() && !pickedHoliday && (_jsxs("div", { className: "row", style: { marginTop: 0 }, children: [pickedKind === "off" && _jsx("button", { className: "btn-outline", disabled: busy, onClick: () => save({ extraDates: [...sd.extraDates, picked] }, "Extra day opened."), children: "Open as extra day" }), pickedKind === "extra" && _jsx("button", { className: "btn-outline", disabled: busy, onClick: () => save({ extraDates: sd.extraDates.filter((d) => !Dates.sameDay(d, picked)) }, "Extra day removed."), children: "Remove extra day" }), pickedKind === "regular" && _jsx("button", { className: "btn-outline", disabled: busy, onClick: () => save({ closedDates: [...sd.closedDates, picked] }, "Day closed for this scan."), children: "Close this day" }), pickedKind === "closed" && _jsx("button", { className: "btn-outline", disabled: busy, onClick: () => save({ closedDates: sd.closedDates.filter((d) => !Dates.sameDay(d, picked)) }, "Day reopened."), children: "Reopen" }), _jsx("button", { className: "btn-outline", onClick: () => setAdding(true), children: "Add patient" }), pickedList.length > 0 && (_jsx("button", { className: "btn-outline", onClick: () => downloadText(worklistFileName(type, picked), worklistCsv(type, pickedList, personOf)), children: "Export worklist" })), (pickedKind === "regular" || pickedKind === "extra") && waiting > 0 && (_jsxs("button", { onClick: () => onPlanOn(picked), children: ["Plan ", waiting, " waiting on this day"] }))] }))] }), pickedList.length > 0 && (_jsx("table", { className: "table", style: { marginTop: 8 }, children: _jsx("tbody", { children: pickedList.map((a) => (_jsxs("tr", { draggable: a.status === "CONFIRMED" && a.dateTime >= Date.now(), onDragStart: (e) => dragAppt(e, a), className: a.status === "CONFIRMED" && a.dateTime >= Date.now() ? "draggable" : "", children: [_jsx("td", { className: "nowrap", children: Dates.time(a.dateTime) }), _jsxs("td", { children: [_jsx("b", { children: a.patientName }), _jsx(PriorityTag, { a: a }), " ", _jsx(MissingTag, { a: a, p: personOf(a) }), servingLine(personOf(a)) && _jsx(Muted, { children: servingLine(personOf(a)) })] }), _jsx("td", { children: a.doctorName }), _jsx("td", { children: _jsx(StatusChip, { status: a.status }) }), _jsx("td", { className: "nowrap", children: a.requisitionUrl ? _jsx(OpenFileButton, { fileRef: a.requisitionUrl, label: "Requisition" }) : _jsx("span", { className: "muted", children: "No form" }) }), _jsxs("td", { className: "nowrap actions", children: [_jsx("button", { className: "btn-outline", onClick: () => setEditing(a), children: "Details" }), a.dateTime >= Date.now() && a.status === "CONFIRMED" && _jsx("button", { className: "btn-outline", onClick: () => setMoving(a), children: "Move" })] })] }, a.id))) }) }))] })), moving && _jsx(MoveDialog, { a: moving, day: moveTo, onClose: () => { setMoving(null); setMoveTo(0); } }), planning && _jsx(PlanDropDialog, { a: planning.a, day: planning.day, onClose: () => setPlanning(null) }), editing && _jsx(DetailsDialog, { a: editing, onClose: () => setEditing(null) }), adding && picked && _jsx(AddPatientDialog, { type: type, day: picked, onClose: () => setAdding(false) }), _jsx(WeeklySettings, { type: type }, type)] }));
}
function WeeklySettings({ type }) {
    const { staff, run, busy } = useApp();
    const { rows: scanDays } = useCollection("scanDays");
    const sd = scanDayFor(type, scanDays);
    const [days, setDays] = useState(null);
    const [cap, setCap] = useState(null);
    const shownDays = days ?? sd.weekdays;
    const shownCap = cap ?? String(sd.capacity || "");
    const dirty = days !== null || cap !== null;
    return (_jsxs("div", { className: "plan-bar", children: [_jsxs(Muted, { children: ["Usual ", serviceLabel(type), " days"] }), _jsx("div", { className: "chips", style: { marginTop: 0 }, children: DAY_NAMES.map((label, i) => (_jsx("button", { type: "button", className: `choice ${shownDays.includes(i + 1) ? "on" : ""}`, onClick: () => setDays(shownDays.includes(i + 1) ? shownDays.filter((x) => x !== i + 1) : [...shownDays, i + 1]), children: label }, label))) }), _jsxs("label", { className: "row", style: { marginTop: 0 }, children: [_jsx(Muted, { children: "Patients per day" }), _jsx("input", { type: "number", min: 0, style: { width: 80 }, placeholder: "No limit", value: shownCap, onChange: (e) => setCap(e.target.value) })] }), _jsx("button", { disabled: busy || !dirty, onClick: async () => {
                    if (await run(() => staff.saveScanDay({ ...sd, weekdays: shownDays, capacity: Math.max(0, Number(shownCap) || 0) }), "Scan days saved.")) {
                        setDays(null);
                        setCap(null);
                    }
                }, children: "Save" })] }));
}
/** Moves one planned patient to another day; the patient is told gently, with the reason if given. */
function MoveDialog({ a, day: initialDay = 0, onClose }) {
    const { staff, run, busy } = useApp();
    const { rows: holidays } = useCollection("holidays");
    const { rows: scanDays } = useCollection("scanDays");
    const sd = scanDayFor(a.type, scanDays);
    const old = new Date(a.dateTime);
    const p = (n) => String(n).padStart(2, "0");
    const [day, setDay] = useState(initialDay ? Dates.toInput(initialDay) : "");
    const [time, setTime] = useState(`${p(old.getHours())}:${p(old.getMinutes())}`);
    const [reason, setReason] = useState("");
    const dayMs = day ? Dates.fromInput(day) : 0;
    const kind = dayMs ? dayKind(sd, dayMs) : null;
    const [hh, mm] = time.split(":").map(Number);
    const newAt = dayMs ? Dates.at(dayMs, hh || 0, mm || 0) : 0;
    return (_jsxs(Modal, { title: `Move ${a.patientName}`, onClose: onClose, children: [_jsxs(Muted, { children: [serviceLabel(a.type), " \u00B7 now ", Dates.dateTime(a.dateTime)] }), _jsxs("div", { className: "row", children: [_jsxs("label", { className: "field", style: { margin: 0 }, children: [_jsx("span", { children: "New date" }), _jsx("input", { type: "date", min: Dates.toInput(Date.now()), value: day, onChange: (e) => setDay(e.target.value) })] }), _jsxs("label", { className: "field", style: { margin: 0 }, children: [_jsx("span", { children: "Time" }), _jsx("input", { type: "time", value: time, onChange: (e) => setTime(e.target.value) })] })] }), kind && kind !== "regular" && kind !== "extra" && _jsx("div", { className: "notice", style: { marginTop: 10 }, children: kind === "closed" ? "This day is closed for this scan." : `Not a usual ${serviceLabel(a.type)} day.` }), _jsxs("label", { className: "field", children: [_jsx("span", { children: "Reason (optional, shown to the patient)" }), _jsx("input", { value: reason, onChange: (e) => setReason(e.target.value), placeholder: "e.g. tracer delivery delayed" })] }), newAt > 0 && _jsxs(Muted, { children: ["The patient will be told: \u201C", Messages.appointmentMoved(a, newAt, reason)[1], "\u201D"] }), _jsxs("div", { className: "modal-actions", children: [_jsx("button", { className: "btn-outline", onClick: onClose, children: "Cancel" }), _jsx("button", { disabled: busy || !newAt, onClick: async () => { if (await run(() => staff.moveAppointment(a, newAt, reason, holidays), `Moved. ${a.patientName} has been told.`))
                            onClose(); }, children: "Move and tell patient" })] })] }));
}
/** A waiting request dropped on a calendar day: pick a time and plan it. */
function PlanDropDialog({ a, day, onClose }) {
    const { staff, run, busy } = useApp();
    const { rows: holidays } = useCollection("holidays");
    const { rows: doctors } = useCollection("doctors");
    const { rows: appts } = useCollection("appointments");
    const { rows: scanDays } = useCollection("scanDays");
    const sd = scanDayFor(a.type, scanDays);
    const [slot, setSlot] = useState(Dates.slots[0].join(":"));
    const [doctor, setDoctor] = useState("");
    const [hh, mm] = slot.split(":").map(Number);
    const when = Dates.at(day, hh, mm);
    const kind = dayKind(sd, day);
    const err = Rules.validateDate(day, holidays);
    const booked = appts.filter((x) => x.type === a.type && x.dateTime > 0 && Dates.sameDay(x.dateTime, day) && x.status !== "CANCELLED" && x.status !== "NO_SHOW").length;
    return (_jsxs(Modal, { title: `Plan ${a.patientName}`, onClose: onClose, children: [_jsxs(Muted, { children: [serviceLabel(a.type), " on ", Dates.date(day), " \u00B7 ", booked, sd.capacity ? `/${sd.capacity}` : "", " booked"] }), _jsxs("div", { className: "row", children: [_jsx("select", { value: slot, onChange: (e) => setSlot(e.target.value), "aria-label": "Reporting time", children: Dates.slots.map((t) => _jsx("option", { value: t.join(":"), children: Dates.slotLabel(t) }, t.join(":"))) }), _jsxs("select", { value: doctor, onChange: (e) => setDoctor(e.target.value), "aria-label": "Doctor", children: [_jsx("option", { value: "", children: "Doctor (optional)" }), [...doctors].sort((x, y) => x.name.localeCompare(y.name)).map((d) => _jsx("option", { value: d.name, children: d.name }, d.id))] })] }), err && _jsx("div", { className: "error", children: err }), !err && (kind === "off" || kind === "closed") && _jsxs("div", { className: "notice", style: { marginTop: 10 }, children: ["Not a usual ", serviceLabel(a.type), " day."] }), !err && sd.capacity > 0 && booked >= sd.capacity && _jsxs("div", { className: "notice", style: { marginTop: 10 }, children: ["This goes over the limit of ", sd.capacity, "."] }), _jsxs("div", { className: "modal-actions", children: [_jsx("button", { className: "btn-outline", onClick: onClose, children: "Cancel" }), _jsx("button", { disabled: busy || !!err, onClick: async () => { if (await run(() => staff.plan([a], when, doctor, holidays), `Planned for ${Dates.dateTime(when)}. ${a.patientName} has been told.`))
                            onClose(); }, children: "Plan and notify" })] })] }));
}
