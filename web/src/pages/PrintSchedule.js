import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useApp, useCollection } from "../data";
import { Dates, PERSON_CATEGORY_LABEL, PET_CATEGORY_LABEL, RELATION_LABEL, SERVICE_TYPES, SOURCE_LABEL, isScan, serviceLabel } from "../model";
import { Modal } from "../ui";
import { ageSex } from "./PlanList";
import { isFor, usePeople } from "./Patients";
/** Picks a date range and prints the scan schedule as a sheet for the HoD to review. */
export function PrintScheduleDialog({ onClose }) {
    const today = Dates.today();
    const [from, setFrom] = useState(Dates.toInput(Dates.addDays(today, 1)));
    const [to, setTo] = useState(Dates.toInput(Dates.addDays(today, 7)));
    const [kind, setKind] = useState("ALL");
    const [printing, setPrinting] = useState(false);
    return (_jsxs(Modal, { title: "Print appointment schedule", onClose: onClose, children: [_jsxs("div", { className: "row", children: [_jsxs("label", { className: "field", style: { margin: 0 }, children: [_jsx("span", { children: "From" }), _jsx("input", { type: "date", value: from, onChange: (e) => setFrom(e.target.value) })] }), _jsxs("label", { className: "field", style: { margin: 0 }, children: [_jsx("span", { children: "To" }), _jsx("input", { type: "date", value: to, min: from, onChange: (e) => setTo(e.target.value) })] }), _jsxs("label", { className: "field", style: { margin: 0 }, children: [_jsx("span", { children: "Scans" }), _jsxs("select", { value: kind, onChange: (e) => setKind(e.target.value), children: [_jsx("option", { value: "ALL", children: "PET and gamma" }), _jsx("option", { value: "PET", children: "PET only" }), _jsx("option", { value: "GAMMA", children: "Gamma only" })] })] })] }), _jsxs("div", { className: "modal-actions", children: [_jsx("button", { className: "btn-outline", onClick: onClose, children: "Cancel" }), _jsx("button", { disabled: !from || !to, onClick: () => setPrinting(true), children: "Print" })] }), printing && _jsx(Sheet, { from: Dates.fromInput(from), to: Dates.fromInput(to), kind: kind, onDone: () => setPrinting(false) })] }));
}
function Sheet({ from, to, kind, onDone }) {
    const { user } = useApp();
    const { rows: appts } = useCollection("appointments");
    const { people } = usePeople();
    const done = useRef(onDone);
    useEffect(() => {
        const t = setTimeout(() => { window.print(); done.current(); }, 300);
        return () => clearTimeout(t);
    }, []);
    const end = Dates.addDays(to, 1);
    const list = appts
        .filter((a) => a.dateTime >= from && a.dateTime < end && isScan(a.type) && a.status !== "CANCELLED" && a.status !== "NO_SHOW"
        && (kind === "ALL" || SERVICE_TYPES[a.type].category === kind))
        .sort((a, b) => a.dateTime - b.dateTime || serviceLabel(a.type).localeCompare(serviceLabel(b.type)));
    const days = new Map();
    for (const a of list)
        days.set(Dates.startOfDay(a.dateTime), [...(days.get(Dates.startOfDay(a.dateTime)) ?? []), a]);
    const title = kind === "PET" ? "PET-CT" : kind === "GAMMA" ? "Gamma camera" : "PET-CT and gamma";
    return createPortal(_jsxs("div", { className: "print-sheet", children: [_jsxs("header", { children: [_jsx("h1", { children: "Department of Nuclear Medicine" }), _jsxs("h2", { children: [title, " scan schedule \u00B7 ", Dates.date(from), " to ", Dates.date(to)] }), _jsxs("p", { children: [list.length, " patient", list.length === 1 ? "" : "s", " \u00B7 printed ", Dates.dateTime(Date.now()), " by ", user.name || user.email] })] }), list.length === 0 && _jsx("p", { children: "No scans booked in this period." }), [...days.entries()].map(([day, rows]) => (_jsxs("section", { children: [_jsxs("h3", { children: [Dates.date(day), " ", _jsxs("span", { children: ["(", rows.length, ")"] })] }), _jsxs("table", { children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { children: "#" }), _jsx("th", { children: "Time" }), _jsx("th", { children: "Patient" }), _jsx("th", { children: "Age / Sex" }), _jsx("th", { children: "Rank / Ser-Vet \u00B7 relation" }), _jsx("th", { children: "Scan" }), _jsx("th", { children: "Diagnosis" }), _jsx("th", { children: "Referred by" }), _jsx("th", { children: "From" })] }) }), _jsx("tbody", { children: rows.map((a, i) => {
                                    const p = people.find((x) => isFor(a, x));
                                    const pet = SERVICE_TYPES[a.type].category === "PET";
                                    return (_jsxs("tr", { children: [_jsx("td", { children: i + 1 }), _jsx("td", { children: Dates.time(a.dateTime) }), _jsxs("td", { children: [_jsx("b", { children: a.patientName }), p?.mobile ? _jsx("div", { children: p.mobile }) : null] }), _jsx("td", { children: ageSex(p) }), _jsxs("td", { children: [[p?.servingRank, p?.servingName].filter(Boolean).join(" "), p ? _jsxs("div", { children: [PERSON_CATEGORY_LABEL[p.category], " \u00B7 ", RELATION_LABEL[p.relation]] }) : null] }), _jsxs("td", { children: [serviceLabel(a.type), pet && a.petCategory ? _jsx("div", { children: PET_CATEGORY_LABEL[a.petCategory] }) : null] }), _jsx("td", { children: a.diagnosis }), _jsxs("td", { children: [[a.referrerRank, a.referrerName].filter(Boolean).join(" "), a.referrerSpeciality ? _jsx("div", { children: a.referrerSpeciality }) : null] }), _jsxs("td", { children: [SOURCE_LABEL[a.source], a.priorityReason ? _jsx("div", { children: a.priorityReason }) : null] })] }, a.id));
                                }) })] })] }, day))), _jsxs("footer", { children: [_jsx("div", { children: "Prepared by: ______________________" }), _jsx("div", { children: "Reviewed by HoD: ______________________ \u00A0 Date: __________" })] })] }), document.body);
}
