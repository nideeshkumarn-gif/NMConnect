import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from "react";
import { useApp, useCollection } from "../data";
import { Dates, SERVICE_TYPES } from "../model";
import { Card, Empty, Modal, Muted, OpenFileButton } from "../ui";
/** Reports published in the app, and whether the ink-signed hard copy has been collected. */
export function Reports() {
    const { staff, run, busy } = useApp();
    const { rows: reports, loading } = useCollection("reports");
    const { rows: appts } = useCollection("appointments");
    const [tab, setTab] = useState("waiting");
    const [query, setQuery] = useState("");
    const [collecting, setCollecting] = useState(null);
    const nameOf = (r) => r.patientName || appts.find((a) => a.id === r.appointmentId)?.patientName || "";
    const q = query.trim().toLowerCase();
    const waiting = reports.filter((r) => !r.collectedAt).sort((a, b) => a.readyAt - b.readyAt);
    const collected = reports.filter((r) => r.collectedAt).sort((a, b) => b.collectedAt - a.collectedAt);
    const shown = (tab === "waiting" ? waiting : collected).filter((r) => !q || nameOf(r).toLowerCase().includes(q) || r.title.toLowerCase().includes(q)).slice(0, 300);
    return (_jsxs(_Fragment, { children: [_jsxs("div", { className: "title-row", children: [_jsx("h1", { children: "Reports" }), _jsxs("div", { className: "seg", children: [_jsxs("button", { className: tab === "waiting" ? "on" : "", onClick: () => setTab("waiting"), children: ["Hard copy to collect (", waiting.length, ")"] }), _jsx("button", { className: tab === "collected" ? "on" : "", onClick: () => setTab("collected"), children: "Collected" })] })] }), _jsx("input", { className: "search", placeholder: "Search patient or scan", value: query, onChange: (e) => setQuery(e.target.value) }), _jsx(Card, { children: loading ? _jsx(Empty, { children: "Loading\u2026" }) : shown.length === 0 ? _jsx(Empty, { children: tab === "waiting" ? "Every hard copy has been collected." : "No collections recorded yet." }) : (_jsxs("table", { className: "table", children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { children: "Patient" }), _jsx("th", { children: "Scan" }), _jsx("th", { children: "Report ready" }), tab === "collected" ? _jsxs(_Fragment, { children: [_jsx("th", { children: "Collected" }), _jsx("th", { children: "By" })] }) : _jsx("th", { children: "Waiting" }), _jsx("th", {})] }) }), _jsx("tbody", { children: shown.map((r) => {
                                const gamma = r.type && SERVICE_TYPES[r.type]?.category === "GAMMA";
                                const days = Math.floor((Dates.today() - Dates.startOfDay(r.readyAt)) / 86_400_000);
                                return (_jsxs("tr", { className: tab === "waiting" && days >= 14 ? "row-hl" : "", children: [_jsx("td", { children: _jsx("b", { children: nameOf(r) }) }), _jsxs("td", { children: [r.title, gamma && _jsx(Muted, { children: "With images" })] }), _jsx("td", { className: "nowrap", children: Dates.date(r.readyAt) }), tab === "collected" ? (_jsxs(_Fragment, { children: [_jsx("td", { className: "nowrap", children: Dates.dateTime(r.collectedAt) }), _jsxs("td", { children: [r.collectedBy, r.collectedByMobile && _jsx(Muted, { children: r.collectedByMobile })] })] })) : (_jsx("td", { className: "nowrap", children: days <= 0 ? "Today" : `${days} day${days > 1 ? "s" : ""}` })), _jsxs("td", { className: "actions", children: [r.fileUrl && _jsx(OpenFileButton, { fileRef: r.fileUrl, label: "PDF" }), tab === "waiting"
                                                    ? _jsx("button", { disabled: busy, onClick: () => setCollecting(r), children: "Mark collected" })
                                                    : _jsx("button", { className: "btn-text", disabled: busy, onClick: () => confirm("Mark this hard copy as not collected?") && run(() => staff.undoCollected(r), "Collection undone."), children: "Undo" })] })] }, r.id));
                            }) })] })) }), collecting && _jsx(Collect, { report: collecting, name: nameOf(collecting), onClose: () => setCollecting(null) })] }));
}
function Collect({ report, name, onClose }) {
    const { staff, run, busy } = useApp();
    const [self, setSelf] = useState(true);
    const [who, setWho] = useState("");
    const [mobile, setMobile] = useState("");
    const ok = self || (who.trim() && mobile.trim().replace(/\D/g, "").length >= 10);
    return (_jsxs(Modal, { title: "Hard copy collected", onClose: onClose, children: [_jsxs("div", { className: "card card-soft", children: [_jsx("b", { children: name }), _jsxs("div", { children: [report.title, " \u00B7 ready ", Dates.date(report.readyAt)] })] }), _jsxs("div", { className: "field", children: [_jsx("span", { children: "Collected by" }), _jsxs("div", { className: "seg", style: { alignSelf: "flex-start" }, children: [_jsx("button", { className: self ? "on" : "", onClick: () => setSelf(true), children: "The patient" }), _jsx("button", { className: !self ? "on" : "", onClick: () => setSelf(false), children: "Someone else" })] })] }), !self && (_jsxs("div", { className: "row", children: [_jsx("input", { placeholder: "Name (and relation)", value: who, onChange: (e) => setWho(e.target.value), style: { flex: 2 }, autoFocus: true }), _jsx("input", { placeholder: "Mobile number", inputMode: "tel", value: mobile, onChange: (e) => setMobile(e.target.value), style: { flex: 1 } })] })), _jsx(Muted, { children: "Today's date and time are recorded automatically." }), _jsxs("div", { className: "modal-actions", children: [_jsx("button", { className: "btn-outline", onClick: onClose, children: "Cancel" }), _jsx("button", { disabled: busy || !ok, onClick: async () => {
                            if (await run(() => staff.markCollected(report, self ? "Self" : who.trim(), self ? "" : mobile.trim()), "Collection recorded."))
                                onClose();
                        }, children: "Save" })] })] }));
}
