import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from "react";
import { useApp, useCollection } from "../data";
import { DAY_NAMES, Dates } from "../model";
import { Card, Empty, Muted, Section } from "../ui";
import { ThemePicker } from "../theme";
export function Manage() {
    const { staff, run, busy } = useApp();
    const { rows: doctors } = useCollection("doctors");
    const { rows: holidays } = useCollection("holidays");
    const [hDate, setHDate] = useState("");
    const [hName, setHName] = useState("");
    const upcoming = [...holidays].filter((h) => h.date >= Dates.today()).sort((a, b) => a.date - b.date);
    const past = holidays.length - upcoming.length;
    return (_jsxs(_Fragment, { children: [_jsx("h1", { children: "Settings" }), _jsxs("div", { className: "two-col", children: [_jsxs(Section, { title: "Doctor availability", children: [doctors.length === 0 && _jsx(Empty, { children: "No doctors yet. Add them below so patients can see who is in." }), [...doctors].sort((a, b) => a.name.localeCompare(b.name)).map((d, _i, all) => _jsx(DoctorCard, { d: d, all: all }, d.id)), _jsx(DoctorForm, { title: "Add a doctor", onSave: (d) => run(() => staff.saveDoctor(d), "Doctor added.") })] }), _jsxs(Section, { title: "Holidays", children: [_jsxs(Card, { children: [_jsx("b", { children: "Add a holiday" }), _jsxs("div", { className: "row", children: [_jsx("input", { type: "date", min: Dates.toInput(Date.now()), value: hDate, onChange: (e) => setHDate(e.target.value), "aria-label": "Holiday date" }), _jsx("input", { placeholder: "Name, e.g. Onam", value: hName, onChange: (e) => setHName(e.target.value), style: { flex: 1 } })] }), _jsx(Muted, { children: "Every patient gets a short heads-up when you add one." }), _jsx("div", { className: "row", children: _jsx("button", { disabled: busy || !hDate || !hName.trim(), onClick: async () => {
                                                if (await run(() => staff.addHoliday(Dates.fromInput(hDate), hName.trim()), "Holiday added and patients told.")) {
                                                    setHDate("");
                                                    setHName("");
                                                }
                                            }, children: "Add and notify patients" }) })] }), _jsxs(Card, { children: [upcoming.length === 0 ? _jsx(Empty, { children: "No upcoming holidays." }) : (_jsx("table", { className: "table", children: _jsx("tbody", { children: upcoming.map((h) => (_jsxs("tr", { children: [_jsx("td", { className: "nowrap", children: Dates.date(h.date) }), _jsx("td", { children: h.name }), _jsx("td", { className: "actions", children: _jsx("button", { className: "btn-text", disabled: busy, onClick: () => confirm(`Remove ${h.name}?`) && run(() => staff.removeHoliday(h.id), "Holiday removed."), children: "Remove" }) })] }, h.id))) }) })), past > 0 && _jsxs(Muted, { children: [past, " past holiday", past > 1 ? "s" : "", " hidden."] })] })] })] }), _jsx(Section, { title: "Appearance", children: _jsxs(Card, { children: [_jsx(ThemePicker, {}), _jsx(Muted, { children: "Saved on this computer only." })] }) })] }));
}
function DoctorCard({ d, all }) {
    const { staff, run, busy, user } = useApp();
    const [note, setNote] = useState(d.note);
    const [editing, setEditing] = useState(false);
    if (editing) {
        return _jsx(DoctorForm, { title: `Edit ${d.name}`, initial: d, onCancel: () => setEditing(false), onSave: async (x) => { if (await run(() => staff.saveDoctor(x), "Saved."))
                setEditing(false); return true; } });
    }
    return (_jsxs(Card, { highlight: !d.availableToday, children: [_jsxs("div", { className: "row between", children: [_jsxs("div", { children: [_jsx("b", { children: d.name }), _jsx(Muted, { children: [d.designation, `${d.opdDays.slice().sort().map((n) => DAY_NAMES[n - 1]).join(", ")} · ${d.hours}`].filter(Boolean).join(" · ") })] }), _jsxs("label", { className: "switch", title: "Available today", children: [_jsx("input", { type: "checkbox", checked: d.availableToday, disabled: busy, onChange: (e) => run(() => staff.saveDoctor({ ...d, availableToday: e.target.checked, note })) }), _jsx("span", { children: d.availableToday ? "Available" : "Not available" })] })] }), _jsxs("div", { className: "row", children: [_jsx("input", { placeholder: "Note shown to patients (e.g. on leave till Monday)", value: note, onChange: (e) => setNote(e.target.value), style: { flex: 1 } }), _jsx("button", { className: "btn-outline", disabled: busy || note === d.note, onClick: () => run(() => staff.saveDoctor({ ...d, note: note.trim() }), "Note saved."), children: "Save note" })] }), _jsxs("div", { className: "row", children: [d.uid === user.uid
                        ? _jsx("span", { className: "chip chip-completed", title: "Teleconsultations with this doctor come to your login", children: "Linked to your login" })
                        : d.uid ? _jsx("span", { className: "chip", title: "Teleconsultations with this doctor go to another staff login", children: "Linked to a login" }) : null, d.uid !== user.uid && _jsx("button", { className: "btn-text", disabled: busy, onClick: () => confirm(`Link ${d.name} to your login (${user.email})? Their teleconsultations will come to you.`) && run(() => staff.linkDoctor(d, user.uid, all), "Linked. Teleconsultations with this doctor now come to you."), children: "This is me" }), d.uid === user.uid && _jsx("button", { className: "btn-text", disabled: busy, onClick: () => run(() => staff.linkDoctor(d, "", all), "Unlinked."), children: "Unlink" }), _jsx("button", { className: "btn-text", onClick: () => setEditing(true), children: "Edit details" }), _jsx("button", { className: "btn-text", disabled: busy, onClick: () => confirm(`Remove ${d.name} from the list patients see?`) && run(() => staff.removeDoctor(d.id), "Doctor removed."), children: "Remove" })] })] }));
}
function DoctorForm({ title, initial, onSave, onCancel }) {
    const { busy } = useApp();
    const [name, setName] = useState(initial?.name ?? "");
    const [designation, setDesignation] = useState(initial?.designation ?? "");
    const [hours, setHours] = useState(initial?.hours ?? "9:00 AM – 1:00 PM");
    const [days, setDays] = useState(initial?.opdDays ?? []);
    return (_jsxs(Card, { children: [_jsx("b", { children: title }), _jsxs("div", { className: "row", children: [_jsx("input", { placeholder: "Name (e.g. Dr. A. Kumar)", value: name, onChange: (e) => setName(e.target.value), style: { flex: 1 } }), _jsx("input", { placeholder: "Designation", value: designation, onChange: (e) => setDesignation(e.target.value), style: { flex: 1 } })] }), _jsx("div", { className: "row", children: _jsx("input", { placeholder: "OPD hours", value: hours, onChange: (e) => setHours(e.target.value), style: { flex: 1 } }) }), _jsxs("div", { className: "chips", children: [_jsx(Muted, { children: "OPD days" }), DAY_NAMES.map((label, i) => (_jsx("button", { type: "button", className: `choice ${days.includes(i + 1) ? "on" : ""}`, onClick: () => setDays(days.includes(i + 1) ? days.filter((x) => x !== i + 1) : [...days, i + 1]), children: label }, label)))] }), _jsxs("div", { className: "row", children: [onCancel && _jsx("button", { className: "btn-outline", onClick: onCancel, children: "Cancel" }), _jsx("button", { disabled: busy || !name.trim() || days.length === 0, onClick: async () => {
                            const ok = await onSave({
                                id: initial?.id ?? "", name: name.trim(), designation: designation.trim(), opdDays: [...days].sort(),
                                hours: hours.trim(), availableToday: initial?.availableToday ?? true, note: initial?.note ?? "", uid: initial?.uid ?? "",
                            });
                            if (ok && !initial) {
                                setName("");
                                setDesignation("");
                                setDays([]);
                            }
                        }, children: initial ? "Save" : "Add doctor" })] })] }));
}
