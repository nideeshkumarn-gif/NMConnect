import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useState } from "react";
import { useApp } from "./data";
import { MAX_FILE_BYTES, SOURCE_LABEL, STATUS_LABEL, serviceGroup, serviceLabel, serviceMatches } from "./model";
export function StatusChip({ status }) {
    return _jsx("span", { className: `chip chip-${status.toLowerCase()}`, children: STATUS_LABEL[status] });
}
export function Card({ children, highlight, className = "" }) {
    return _jsx("div", { className: `card ${highlight ? "card-hl" : ""} ${className}`, children: children });
}
export function Section({ title, count, children, actions }) {
    return (_jsxs("section", { className: "section", children: [_jsxs("div", { className: "section-head", children: [_jsxs("h2", { children: [title, count !== undefined && _jsx("span", { className: "count", children: count })] }), actions] }), children] }));
}
export function Empty({ children }) {
    return _jsx("div", { className: "empty", children: children });
}
export function Muted({ children }) {
    return _jsx("div", { className: "muted", children: children });
}
export function Modal({ title, onClose, children }) {
    useEffect(() => {
        const k = (e) => e.key === "Escape" && onClose();
        window.addEventListener("keydown", k);
        return () => window.removeEventListener("keydown", k);
    }, [onClose]);
    return (_jsx("div", { className: "modal-back", onMouseDown: (e) => e.target === e.currentTarget && onClose(), children: _jsxs("div", { className: "modal", role: "dialog", "aria-modal": "true", "aria-label": title, children: [_jsxs("div", { className: "modal-head", children: [_jsx("h2", { children: title }), _jsx("button", { className: "btn-text", onClick: onClose, "aria-label": "Close", children: "\u2715" })] }), children] }) }));
}
export function Chips({ options, value, label, onChange }) {
    return (_jsx("div", { className: "chips", children: options.map((o) => (_jsx("button", { type: "button", className: `choice ${o === value ? "on" : ""}`, onClick: () => onChange(o), children: label(o) }, label(o)))) }));
}
export async function readFile(f) {
    if (f.size > MAX_FILE_BYTES)
        throw new Error("Files can be up to 5 MB.");
    return { name: f.name, mime: f.type || "application/octet-stream", bytes: new Uint8Array(await f.arrayBuffer()) };
}
/** Opens a downloaded file in a new tab (PDFs and images show in the browser). */
export function openLocalFile(file, win) {
    const url = URL.createObjectURL(new Blob([file.bytes], { type: file.mime }));
    if (win)
        win.location.href = url;
    else {
        const a = document.createElement("a");
        a.href = url;
        a.download = file.name;
        a.click();
    }
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
/** Downloads a file stored in Firestore and opens it in a new tab. */
export function OpenFileButton({ fileRef, label = "Open" }) {
    const { driver, run } = useApp();
    return (_jsx("button", { className: "btn-outline", onClick: () => {
            // Open the tab now so the browser doesn't block it as a pop-up.
            const win = window.open("", "_blank");
            run(async () => openLocalFile(await driver.fetchFile(fileRef), win)).then((ok) => !ok && win?.close());
        }, children: label }));
}
export function PriorityFields({ source, reason, onSource, onReason }) {
    return (_jsxs(_Fragment, { children: [_jsxs("div", { className: "field", children: [_jsx("span", { children: "Patient is from" }), _jsx(Chips, { options: ["OPD", "WARD", "ICU"], value: source, label: (s) => SOURCE_LABEL[s], onChange: onSource })] }), _jsxs("label", { className: "field", children: [_jsx("span", { children: "Reason for priority (optional)" }), _jsx("input", { value: reason, onChange: (e) => onReason(e.target.value), placeholder: "e.g. pre-surgery staging, surgery on Monday" })] })] }));
}
/** Ward / ICU and priority reason, shown next to a patient's name. */
export function PriorityTag({ a }) {
    if (a.source === "OPD" && !a.priorityReason)
        return null;
    return (_jsxs("span", { className: "prio", children: [a.source !== "OPD" && _jsx("span", { className: `chip ${a.source === "ICU" ? "chip-cancelled" : "chip-requested"}`, children: SOURCE_LABEL[a.source] }), a.priorityReason && _jsxs("span", { className: "prio-reason", title: a.priorityReason, children: ["\u2691 ", a.priorityReason] })] }));
}
/**
 * Scan choice. Gamma scans (long list) get a search box and small body-system headings
 * ("Bone", "Heart"...); search ignores hyphens and also matches the group and keywords (e.g. "MPI").
 */
export function ScanChips({ options, value, onChange }) {
    const [q, setQ] = useState("");
    const grouped = options.some((t) => serviceGroup(t));
    if (!grouped)
        return _jsx(Chips, { options: options, value: value ?? null, label: serviceLabel, onChange: onChange });
    const shown = options.filter((t) => serviceMatches(t, q));
    const groups = shown.reduce((acc, t) => {
        const g = serviceGroup(t);
        if (acc.length && acc[acc.length - 1].name === g)
            acc[acc.length - 1].items.push(t);
        else
            acc.push({ name: g, items: [t] });
        return acc;
    }, []);
    return (_jsxs("div", { className: "scan-chips", children: [_jsx("input", { type: "search", placeholder: "Search scans (e.g. bone, MPI, renal)", value: q, onChange: (e) => setQ(e.target.value), "aria-label": "Search scans" }), groups.length === 0 && _jsxs("p", { className: "muted", children: ["Nothing matches \"", q, "\"."] }), groups.map((g) => (_jsxs("div", { children: [_jsx("div", { className: "scan-group", children: g.name }), _jsx(Chips, { options: g.items, value: value ?? null, label: serviceLabel, onChange: onChange })] }, g.name)))] }));
}
