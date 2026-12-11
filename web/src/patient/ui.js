import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useState } from "react";
import { Dates, serviceGroup, serviceLabel, serviceMatches } from "../model";
import { blobOf, shareFile } from "./files";
import { useApp } from "./store";
export const PATIENT_STATUS = {
    REQUESTED: "We've received your request",
    CONFIRMED: "All set, see you soon",
    CHECKED_IN: "You're checked in",
    COMPLETED: "Done, thank you",
    REPORT_READY: "Your report is ready",
    CANCELLED: "Cancelled",
    NO_SHOW: "We missed you",
};
export function StatusChip({ status }) {
    return _jsx("span", { className: `chip st-${status.toLowerCase()}`, children: PATIENT_STATUS[status] });
}
export function Card({ children, highlight, onClick, className = "" }) {
    const cls = `card ${highlight ? "card-hl" : ""} ${onClick ? "card-tap" : ""} ${className}`;
    return onClick
        ? _jsx("button", { type: "button", className: cls, onClick: onClick, children: children })
        : _jsx("div", { className: cls, children: children });
}
export const Muted = ({ children, className = "" }) => _jsx("p", { className: `muted ${className}`, children: children });
export const Title = ({ children }) => _jsx("h3", { className: "card-title", children: children });
export const SectionTitle = ({ children }) => _jsx("h2", { className: "section-title", children: children });
export const Empty = ({ children }) => _jsx("p", { className: "empty", children: children });
export const Row = ({ children, className = "" }) => _jsx("div", { className: `row ${className}`, children: children });
export function Bullets({ items }) {
    return _jsx("ul", { className: "bullets", children: items.map((t) => _jsx("li", { children: t }, t)) });
}
export function Chips({ options, value, label, onChange }) {
    return (_jsx("div", { className: "chips", role: "radiogroup", children: options.map((o, i) => (_jsxs("button", { type: "button", role: "radio", "aria-checked": o === value, className: `pick ${o === value ? "on" : ""}`, onClick: () => onChange(o), children: [o === value && _jsx("span", { "aria-hidden": true, children: "\u2713 " }), label(o)] }, i))) }));
}
export function Field({ label, hint, children }) {
    return (_jsxs("label", { className: "field", children: [_jsx("span", { className: "field-label", children: label }), children, hint && _jsx("span", { className: "field-hint", children: hint })] }));
}
/** The next selectable days as large, thumb-friendly chips (e.g. only a doctor's OPD days). */
export function DayPicker({ value, onChange, selectable, weeks = 6 }) {
    const days = [];
    for (let i = 0; i < weeks * 7; i++) {
        const d = Dates.addDays(Dates.today(), i);
        if (selectable(d))
            days.push(d);
    }
    if (!days.length)
        return _jsx(Muted, { children: "No days are open in the next few weeks. Please call us and we'll help." });
    return (_jsx("div", { className: "days", children: days.map((d) => {
            const dt = new Date(d);
            return (_jsxs("button", { type: "button", className: `day ${value === d ? "on" : ""}`, onClick: () => onChange(d), "aria-pressed": value === d, children: [_jsx("span", { className: "day-wd", children: dt.toLocaleDateString("en-GB", { weekday: "short" }) }), _jsx("span", { className: "day-n", children: dt.getDate() }), _jsx("span", { className: "day-m", children: dt.toLocaleDateString("en-GB", { month: "short" }) })] }, d));
        }) }));
}
export function Sheet({ title, onClose, children }) {
    useEffect(() => {
        document.body.classList.add("noscroll");
        return () => document.body.classList.remove("noscroll");
    }, []);
    return (_jsx("div", { className: "sheet-back", onClick: (e) => e.target === e.currentTarget && onClose(), children: _jsxs("div", { className: "sheet", role: "dialog", "aria-modal": "true", "aria-label": title, children: [_jsxs("div", { className: "sheet-head", children: [_jsx("h2", { children: title }), _jsx("button", { type: "button", className: "icon-btn", onClick: onClose, "aria-label": "Close", children: _jsx(Icon, { name: "close" }) })] }), _jsx("div", { className: "sheet-body", children: children })] }) }));
}
/** Opens a stored file ("fs://id") inside the app: photos and PDFs are shown, anything can be shared or saved. */
export function useFileViewer() {
    const { driver, run } = useApp();
    const [file, setFile] = useState(null);
    const open = async (ref) => {
        const r = await run(() => driver.fetchFile(ref));
        if (r)
            setFile(r.value);
    };
    const view = file && _jsx(FileViewer, { file: file, onClose: () => setFile(null) });
    return { open, view };
}
function FileViewer({ file, onClose }) {
    const [url] = useState(() => URL.createObjectURL(blobOf(file)));
    useEffect(() => () => URL.revokeObjectURL(url), [url]);
    const isImage = file.mime.startsWith("image/");
    const isPdf = file.mime === "application/pdf";
    const isAudio = file.mime.startsWith("audio/");
    return (_jsxs(Sheet, { title: file.name, onClose: onClose, children: [isImage && _jsx("img", { className: "viewer-img", src: url, alt: file.name }), isPdf && _jsx("iframe", { className: "viewer-pdf", src: url, title: file.name }), isAudio && _jsx("audio", { controls: true, src: url }), !isImage && !isPdf && !isAudio && _jsx(Muted, { children: "This file can't be shown here, but you can save or open it below." }), _jsxs("div", { className: "stack", children: [_jsx("button", { type: "button", className: "btn", onClick: () => shareFile(file), children: "Save or share" }), isPdf && _jsx(Muted, { children: "Tip: \u201CSave or share\u201D lets you open the full PDF in Files or Books, or print it." })] })] }));
}
const paths = {
    home: "M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z",
    visits: "M8 2v4M16 2v4M3 9h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z",
    reports: "M9 12h6M9 16h6M17 21H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h7l5 5v11a2 2 0 0 1-2 2zM12 3v5h5",
    more: "M4 6h16M4 12h16M4 18h16",
    bell: "M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0",
    back: "M15 18l-6-6 6-6",
    close: "M18 6 6 18M6 6l12 12",
    heart: "M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1.1L12 21l7.8-7.5 1-1.1a5.5 5.5 0 0 0 0-7.8z",
    spa: "M12 21c-4-2-7-5.5-7-10 3 0 5.5 1.5 7 4 1.5-2.5 4-4 7-4 0 4.5-3 8-7 10zM12 15c-1-3-1-7 0-11 1 4 1 8 0 11",
    scan: "M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2M7 12h10",
    people: "M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM23 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8",
    chat: "M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2zM8 9h8M8 13h5",
    upload: "M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12",
    phone: "M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z",
    doctor: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1",
    mic: "M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3zM19 10v2a7 7 0 0 1-14 0v-2M12 19v3",
    send: "M22 2 11 13M22 2l-7 20-4-9-9-4z",
    clip: "M21.4 11.1 12.2 20.3a6 6 0 0 1-8.5-8.5l9.2-9.2a4 4 0 0 1 5.7 5.7l-9.2 9.2a2 2 0 0 1-2.8-2.8l8.5-8.5",
    play: "M6 4l14 8-14 8z",
    stop: "M6 6h12v12H6z",
    calendar: "M8 2v4M16 2v4M3 9h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM12 13v5M9.5 15.5h5",
    shield: "M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z",
    info: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 16v-4M12 8h.01",
    palette: "M12 22a10 10 0 1 1 10-10c0 2.8-2.2 4-4 4h-2a2 2 0 0 0-1.5 3.3A2 2 0 0 1 12 22zM7.5 11.5h.01M10.5 7.5h.01M15.5 7.5h.01",
    share: "M12 3v13M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6",
    plus: "M12 5v14M5 12h14",
    chev: "M9 18l6-6-6-6",
    logout: "M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9",
};
export function Icon({ name, size = 22 }) {
    return (_jsx("svg", { className: "ico", viewBox: "0 0 24 24", width: size, height: size, "aria-hidden": true, children: _jsx("path", { d: paths[name] ?? paths.info }) }));
}
export function SoftIcon({ name, tone = "accent" }) {
    return _jsx("span", { className: `soft-ico tone-${tone}`, children: _jsx(Icon, { name: name }) });
}
/** Two caring hands holding a heart: the app's mark, in the current theme's colours. */
export function CareIllustration({ size = 84 }) {
    return (_jsxs("svg", { viewBox: "0 0 108 108", width: size, height: size, "aria-hidden": true, className: "care", children: [_jsx("circle", { cx: "54", cy: "54", r: "50", fill: "var(--accent-soft)" }), _jsx("path", { fill: "var(--accent)", opacity: ".45", d: "M28,56C30,54 34,54 36,56L46,66C49,69 52,70 54,70L54,76C48,76 43,74 38,70L28,61C26.5,59.5 26.5,57.5 28,56Z" }), _jsx("path", { fill: "var(--accent)", opacity: ".45", d: "M80,56C78,54 74,54 72,56L62,66C59,69 56,70 54,70L54,76C60,76 65,74 70,70L80,61C81.5,59.5 81.5,57.5 80,56Z" }), _jsx("path", { fill: "var(--accent)", d: "M54,60C54,60 40,51 40,43C40,38.5 43.5,35.5 47.5,35.5C50.5,35.5 53,37.5 54,39.5C55,37.5 57.5,35.5 60.5,35.5C64.5,35.5 68,38.5 68,43C68,51 54,60 54,60Z" }), _jsx("circle", { cx: "41", cy: "30", r: "2", fill: "#E8A33D" }), _jsx("circle", { cx: "69.5", cy: "27.5", r: "2.5", fill: "#E8A33D" }), _jsx("circle", { cx: "54", cy: "28", r: "1.5", fill: "#E8A33D" })] }));
}
/** A text box with a searchable list (▾), like ComboField in the Android app: pick from the list or type your own. */
export function ComboField({ label, value, options, onChange, hint }) {
    const [open, setOpen] = useState(false);
    const [q, setQ] = useState("");
    const shown = options.filter((o) => o.toLowerCase().includes(q.trim().toLowerCase()));
    return (_jsxs(_Fragment, { children: [_jsx(Field, { label: label, hint: hint, children: _jsxs("div", { className: "combo", children: [_jsx("input", { value: value, onChange: (e) => onChange(e.target.value) }), _jsx("button", { type: "button", className: "combo-btn", "aria-label": `Choose ${label.toLowerCase()} from the list`, onClick: (e) => { e.preventDefault(); setQ(""); setOpen(true); }, children: "\u25BE" })] }) }), open && (_jsxs(Sheet, { title: label, onClose: () => setOpen(false), children: [_jsx("input", { placeholder: "Search", value: q, onChange: (e) => setQ(e.target.value), "aria-label": "Search" }), _jsxs("div", { className: "combo-list", children: [shown.map((o) => (_jsxs("button", { type: "button", className: `combo-item ${o === value ? "on" : ""}`, onClick: () => { onChange(o); setOpen(false); }, children: [o === value && _jsx("span", { "aria-hidden": true, children: "\u2713 " }), o] }, o))), !shown.length && _jsx(Muted, { children: "Nothing matches. You can type it in the box instead." })] })] }))] }));
}
/**
 * Scan choice. Gamma scans (long list) get a search box and small body-system headings
 * ("Bone", "Heart"...); search ignores hyphens and also matches the group and keywords (e.g. "MPI").
 */
export function ScanChips({ options, value, onChange }) {
    const [q, setQ] = useState("");
    const grouped = options.some((t) => serviceGroup(t));
    if (!grouped)
        return _jsx(Chips, { options: options, value: value, label: serviceLabel, onChange: onChange });
    const shown = options.filter((t) => serviceMatches(t, q));
    const groups = shown.reduce((acc, t) => {
        const g = serviceGroup(t);
        if (acc.length && acc[acc.length - 1].name === g)
            acc[acc.length - 1].items.push(t);
        else
            acc.push({ name: g, items: [t] });
        return acc;
    }, []);
    return (_jsxs("div", { className: "scan-chips", children: [_jsx("input", { type: "search", placeholder: "Search scans (e.g. bone, MPI, renal)", value: q, onChange: (e) => setQ(e.target.value), "aria-label": "Search scans" }), groups.length === 0 && _jsxs("p", { className: "muted", children: ["Nothing matches \"", q, "\"."] }), groups.map((g) => (_jsxs("div", { children: [_jsx("div", { className: "scan-group", children: g.name }), _jsx(Chips, { options: g.items, value: value, label: serviceLabel, onChange: onChange })] }, g.name)))] }));
}
