import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from "react";
import { useApp, useCollection } from "../data";
import { CATEGORY_LABEL, Dates, MOBILITY_LABEL, PERSON_CATEGORY_LABEL, RELATION_LABEL, Rules, SERVICE_TYPES, SEX_LABEL, serviceLabel, } from "../model";
import { Card, Chips, Empty, Modal, Muted, PriorityFields, StatusChip } from "../ui";
/** Patient profiles, plus older accounts that have no profile yet. */
export function usePeople() {
    const { rows: people, loading } = useCollection("people");
    const { rows: users, loading: usersLoading } = useCollection("users");
    const withProfile = new Set(people.map((p) => p.accountId));
    const legacy = users.filter((u) => !withProfile.has(u.uid)).map((u) => ({
        id: "", accountId: u.uid, name: u.name, sex: "OTHER", age: 0, mobility: "WALKING", category: "CIVIL",
        servingName: "", servingRank: "", relation: "SELF", mobile: u.phone, hospitalId: u.hospitalId, createdAt: 0, serviceNumber: "", unit: "",
    }));
    return { people: [...people, ...legacy], loading: loading || usersLoading };
}
export const personKey = (p) => p.id || "acct:" + p.accountId;
/** Appointments belonging to a profile (older ones without personId match by account). */
export const isFor = (a, p) => (a.personId ? a.personId === p.id : a.patientId === p.accountId && (!p.id || p.relation === "SELF"));
/** "Hav R. Kumar · Service · Son" — who the patient is entitled through, for lists. */
export function servingLine(p) {
    if (!p)
        return "";
    const who = [p.servingRank, p.servingName].filter(Boolean).join(" ");
    return [who, p.category !== "CIVIL" ? PERSON_CATEGORY_LABEL[p.category] : "", p.relation !== "SELF" ? RELATION_LABEL[p.relation] : ""]
        .filter(Boolean).join(" · ");
}
export function MobilityChip({ m }) {
    if (m === "WALKING")
        return _jsx("span", { className: "muted", children: "Walking" });
    return _jsx("span", { className: `chip ${m === "BEDRIDDEN" ? "chip-cancelled" : "chip-requested"}`, children: MOBILITY_LABEL[m] });
}
export function Patients() {
    const { people, loading } = usePeople();
    const { rows: appts } = useCollection("appointments");
    const [query, setQuery] = useState("");
    const [open, setOpen] = useState(null);
    const [scheduleFor, setScheduleFor] = useState(null);
    const q = query.trim().toLowerCase();
    const shown = [...people]
        .sort((a, b) => a.name.localeCompare(b.name))
        .filter((p) => !q || [p.name, p.hospitalId, p.mobile, p.servingName, p.servingRank, p.serviceNumber, p.unit].some((x) => x.toLowerCase().includes(q)));
    return (_jsxs(_Fragment, { children: [_jsx("h1", { children: "Patients" }), _jsx("input", { className: "search", placeholder: "Search name, hospital ID, mobile, or serving person", value: query, onChange: (e) => setQuery(e.target.value), autoFocus: true }), _jsx(Card, { children: loading ? _jsx(Empty, { children: "Loading\u2026" }) : shown.length === 0 ? _jsx(Empty, { children: "No patients found." }) : (_jsxs("table", { className: "table", children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { children: "Name" }), _jsx("th", { children: "Sex / age" }), _jsx("th", { children: "Mobility" }), _jsx("th", { children: "Category" }), _jsx("th", { children: "Mobile" }), _jsx("th", { children: "Hospital ID" }), _jsx("th", { children: "Visits" }), _jsx("th", {})] }) }), _jsx("tbody", { children: shown.map((p) => {
                                const k = personKey(p);
                                const history = appts.filter((a) => isFor(a, p)).sort((a, b) => (b.dateTime || Infinity) - (a.dateTime || Infinity));
                                return [
                                    _jsxs("tr", { children: [_jsxs("td", { children: [_jsx("b", { children: p.name }), p.relation !== "SELF" && _jsxs(Muted, { children: [RELATION_LABEL[p.relation], " of ", p.servingName || "account holder"] })] }), _jsxs("td", { className: "nowrap", children: [p.sex !== "OTHER" ? SEX_LABEL[p.sex] : "", p.age ? ` · ${p.age}` : ""] }), _jsx("td", { children: _jsx(MobilityChip, { m: p.mobility }) }), _jsxs("td", { children: [PERSON_CATEGORY_LABEL[p.category], p.servingRank && _jsxs(Muted, { children: [p.servingRank, " ", p.servingName] }), (p.serviceNumber || p.unit) && _jsx(Muted, { children: [p.serviceNumber && `No. ${p.serviceNumber}`, p.unit].filter(Boolean).join(" · ") })] }), _jsx("td", { className: "nowrap", children: p.mobile }), _jsx("td", { children: p.hospitalId }), _jsx("td", { children: _jsxs("button", { className: "btn-text", onClick: () => setOpen(open === k ? null : k), children: [history.length, " ", open === k ? "▴" : "▾"] }) }), _jsx("td", { className: "actions", children: _jsx("button", { onClick: () => setScheduleFor(p), children: "Schedule" }) })] }, k),
                                    open === k && (_jsx("tr", { className: "row-sub", children: _jsx("td", { colSpan: 8, children: history.length === 0 ? _jsx(Muted, { children: "No appointments yet." }) : history.map((a) => (_jsxs("div", { className: "hist", children: [_jsx("span", { className: "nowrap", children: a.dateTime ? Dates.dateTime(a.dateTime) : "Date not planned yet" }), _jsx("span", { children: serviceLabel(a.type) }), _jsx(StatusChip, { status: a.status })] }, a.id))) }) }, k + "h")),
                                ];
                            }) })] })) }), scheduleFor && _jsx(Schedule, { patient: scheduleFor, onClose: () => setScheduleFor(null) })] }));
}
function Schedule({ patient, onClose }) {
    const { staff, run, busy } = useApp();
    const { rows: doctors } = useCollection("doctors");
    const { rows: holidays } = useCollection("holidays");
    const [category, setCategory] = useState("THERAPY");
    const [type, setType] = useState(null);
    const [date, setDate] = useState("");
    const [slot, setSlot] = useState(null);
    const [doctor, setDoctor] = useState(null);
    const [notes, setNotes] = useState("");
    const [source, setSource] = useState("OPD");
    const [reason, setReason] = useState("");
    const types = Object.keys(SERVICE_TYPES).filter((t) => SERVICE_TYPES[t].category === category);
    const dateError = date ? Rules.validateDate(Dates.fromInput(date), holidays) : null;
    return (_jsxs(Modal, { title: `Schedule for ${patient.name}`, onClose: onClose, children: [_jsxs("div", { className: "field", children: [_jsx("span", { children: "Category" }), _jsx(Chips, { options: Object.keys(CATEGORY_LABEL), value: category, label: (c) => CATEGORY_LABEL[c], onChange: (c) => { setCategory(c); setType(null); } })] }), _jsxs("div", { className: "field", children: [_jsx("span", { children: "Service" }), _jsx(Chips, { options: types, value: type, label: serviceLabel, onChange: setType })] }), _jsxs("label", { className: "field", children: [_jsx("span", { children: "Date" }), _jsx("input", { type: "date", min: Dates.toInput(Date.now()), value: date, onChange: (e) => setDate(e.target.value) })] }), dateError && _jsx("div", { className: "error", children: dateError }), _jsxs("div", { className: "field", children: [_jsx("span", { children: "Time" }), _jsx(Chips, { options: Dates.slots, value: slot, label: Dates.slotLabel, onChange: setSlot })] }), doctors.length > 0 && (_jsxs("div", { className: "field", children: [_jsx("span", { children: "Doctor (optional)" }), _jsx(Chips, { options: [...doctors].sort((a, b) => a.name.localeCompare(b.name)).map((d) => d.name), value: doctor, label: (d) => d, onChange: (d) => setDoctor(d === doctor ? null : d) })] })), _jsx(PriorityFields, { source: source, reason: reason, onSource: setSource, onReason: setReason }), _jsxs("label", { className: "field", children: [_jsx("span", { children: "Instructions for patient (e.g. admission, isolation, dose)" }), _jsx("textarea", { rows: 3, value: notes, onChange: (e) => setNotes(e.target.value) })] }), _jsxs("div", { className: "modal-actions", children: [_jsx("button", { className: "btn-outline", onClick: onClose, children: "Cancel" }), _jsx("button", { disabled: busy || !type || !date || !slot || !!dateError, onClick: async () => {
                            if (!type || !slot)
                                return;
                            const when = Dates.at(Dates.fromInput(date), slot[0], slot[1]);
                            if (await run(() => staff.schedule(patient, type, when, doctor ?? "", notes.trim(), holidays, source, reason.trim()), "Scheduled. The patient has been told."))
                                onClose();
                        }, children: "Schedule and notify patient" })] })] }));
}
