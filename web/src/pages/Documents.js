import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from "react";
import { useApp, useCollection } from "../data";
import { DOC_KIND_LABEL, Dates } from "../model";
import { Card, Empty, Muted, OpenFileButton } from "../ui";
export function Documents() {
    const { staff, run, busy } = useApp();
    const { rows: docs, loading } = useCollection("documents");
    const [showAll, setShowAll] = useState(false);
    const sorted = [...docs].sort((a, b) => b.uploadedAt - a.uploadedAt);
    const unreviewed = sorted.filter((d) => !d.reviewed);
    const shown = showAll ? sorted.slice(0, 200) : unreviewed;
    return (_jsxs(_Fragment, { children: [_jsxs("div", { className: "title-row", children: [_jsx("h1", { children: "Documents from patients" }), _jsxs("div", { className: "seg", children: [_jsxs("button", { className: !showAll ? "on" : "", onClick: () => setShowAll(false), children: ["New (", unreviewed.length, ")"] }), _jsx("button", { className: showAll ? "on" : "", onClick: () => setShowAll(true), children: "All" })] })] }), _jsx(Card, { children: loading ? _jsx(Empty, { children: "Loading\u2026" }) : shown.length === 0 ? _jsx(Empty, { children: showAll ? "No documents received." : "All caught up. No new documents." }) : (_jsxs("table", { className: "table", children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { children: "Received" }), _jsx("th", { children: "Patient" }), _jsx("th", { children: "Type" }), _jsx("th", { children: "File" }), _jsx("th", {})] }) }), _jsx("tbody", { children: shown.map((d) => (_jsxs("tr", { className: !d.reviewed ? "row-hl" : "", children: [_jsx("td", { className: "nowrap", children: Dates.dateTime(d.uploadedAt) }), _jsx("td", { children: _jsx("b", { children: d.patientName }) }), _jsx("td", { children: DOC_KIND_LABEL[d.kind] }), _jsxs("td", { children: [d.fileName, d.note && _jsx(Muted, { children: d.note })] }), _jsxs("td", { className: "actions", children: [d.fileUrl && _jsx(OpenFileButton, { fileRef: d.fileUrl }), d.reviewed ? _jsx("span", { className: "chip chip-completed", children: "Reviewed" }) : (_jsx("button", { disabled: busy, onClick: () => run(() => staff.markReviewed(d), "Marked reviewed. The patient has been thanked."), children: "Mark reviewed" }))] })] }, d.id))) })] })) })] }));
}
