import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useState } from "react";
import { DAY_NAMES, DOC_KIND_LABEL, Dates, SERVICE_TYPES, serviceLabel } from "../../model";
import { personSummary } from "../actions";
import { isIos, isStandalone, pickFile, toLocalFile } from "../files";
import { DepartmentInfo, PrepGuide, RadiationSafety } from "../guides";
import { emptyPerson, PersonFields, personFormHint, usePersonForm } from "../PersonForm";
import { back, go } from "../router";
import { useApp } from "../store";
import { loadTheme, MODE_LABEL, PALETTES, saveTheme } from "../theme";
import { Bullets, Card, Chips, Empty, Field, Icon, Muted, Row, SectionTitle, SoftIcon, Title } from "../ui";
const ENTRIES = [
    ["family", "people", "Patients on this account", "Yourself, spouse, parents or children"],
    ["consults", "chat", "Teleconsultation", "Ask a doctor from home with your latest reports"],
    ["therapy", "spa", "My therapy", "Cycle dates, what to send, how you're feeling"],
    ["documents", "upload", "Send documents", "Therapy documents, follow-up reports, old scans"],
    ["doctors", "doctor", "Doctors & holidays", "OPD days, availability, department holidays"],
    ["prep", "info", "Scan preparation", "Fasting, hydration and medicines before your scan"],
    ["safety", "shield", "Radiation safety", "Precautions after a scan or therapy"],
    ["contact", "phone", "Contact & directions", "Phone, email, timings, map"],
    ["notifications", "bell", "Notifications", "Messages from the department"],
    ["reminders", "calendar", "Reminders on iPhone", "Add to Home Screen and Calendar alerts"],
    ["appearance", "palette", "Settings: appearance", "Light or dark, colour theme"],
];
export function MoreScreen() {
    const { driver, user } = useApp();
    return (_jsxs("div", { className: "screen", children: [_jsx("div", { className: "list", children: ENTRIES.map(([to, icon, title, sub]) => (_jsxs("button", { className: "list-item", onClick: () => go(to), children: [_jsx(SoftIcon, { name: icon }), _jsxs("span", { className: "list-text", children: [_jsx("b", { children: title }), _jsx("span", { children: sub })] }), _jsx(Icon, { name: "chev", size: 18 })] }, to))) }), _jsxs(Muted, { children: ["Signed in as ", user.email, driver.isDemo ? " (demo)" : ""] }), _jsxs("button", { className: "btn-outline btn-wide", onClick: () => driver.signOut(), children: [_jsx(Icon, { name: "logout", size: 18 }), " Sign out"] })] }));
}
const DOC_KINDS = Object.keys(DOC_KIND_LABEL).filter((k) => k !== "CONDITION_UPDATE");
export function DocumentsScreen({ kindArg }) {
    const { documents, act, run, busy, loaded } = useApp();
    const [kind, setKind] = useState(kindArg && DOC_KINDS.includes(kindArg) ? kindArg : "FOLLOW_UP_REPORT");
    const [note, setNote] = useState("");
    const upload = async (accept, capture = false) => {
        const f = await pickFile(accept, capture);
        if (!f)
            return;
        if (await run(async () => {
            const file = await toLocalFile(f);
            await act.uploadDocument(kind, file, note.trim());
        }, "Sent. Thank you, only our care team can see it."))
            setNote("");
    };
    return (_jsxs("div", { className: "screen", children: [_jsx(Muted, { children: "Send us PDFs or photos of your documents (up to 5 MB each; large photos are shrunk for you). Only our care team can see them." }), _jsx(Chips, { options: DOC_KINDS, value: kind, label: (k) => DOC_KIND_LABEL[k], onChange: setKind }), _jsx(Field, { label: "Note (optional)", children: _jsx("input", { value: note, onChange: (e) => setNote(e.target.value) }) }), _jsxs(Row, { children: [_jsx("button", { className: "btn", disabled: busy, onClick: () => upload("application/pdf"), children: "Choose PDF" }), _jsx("button", { className: "btn-outline", disabled: busy, onClick: () => upload("image/*"), children: "Choose photo" }), _jsx("button", { className: "btn-outline", disabled: busy, onClick: () => upload("image/*", true), children: "Take photo" })] }), busy && _jsx(Muted, { children: "Sending\u2026 please keep this screen open." }), _jsx(SectionTitle, { children: "Sent" }), loaded && !documents.length && _jsx(Empty, { children: "You haven't sent anything yet." }), documents.map((d) => (_jsxs(Card, { children: [_jsx(Title, { children: d.fileName }), _jsxs(Muted, { children: [DOC_KIND_LABEL[d.kind], " \u00B7 ", Dates.dateTime(d.uploadedAt)] }), d.note && _jsx(Muted, { children: d.note }), _jsx("p", { className: "accent-text", children: d.reviewed ? "We have it, thank you" : "We'll look at it soon" })] }, d.id)))] }));
}
export function DoctorsScreen() {
    const { doctors, holidays } = useApp();
    const today = ((new Date().getDay() + 6) % 7) + 1;
    const upcoming = holidays.filter((h) => h.date >= Dates.today());
    return (_jsxs("div", { className: "screen", children: [_jsx(SectionTitle, { children: "Doctors" }), doctors.map((d) => (_jsxs(Card, { highlight: d.availableToday && d.opdDays.includes(today), children: [_jsx(Title, { children: d.name }), _jsx(Muted, { children: d.designation }), _jsxs("p", { children: ["OPD: ", [...d.opdDays].sort().map((x) => DAY_NAMES[x - 1]).join(", "), " \u00B7 ", d.hours] }), _jsx("p", { className: "accent-text", children: !d.availableToday ? "Not available today" : d.opdDays.includes(today) ? "In OPD today" : "No OPD today" }), d.note && _jsx(Muted, { children: d.note })] }, d.id))), _jsx(SectionTitle, { children: "Department holidays" }), !upcoming.length && _jsx(Empty, { children: "No upcoming holidays listed." }), upcoming.map((h) => _jsxs(Card, { children: [_jsx(Title, { children: h.name }), _jsx(Muted, { children: Dates.date(h.date) })] }, h.id)), _jsx(Muted, { children: DepartmentInfo.hours })] }));
}
export function PrepScreen({ typeArg }) {
    const types = Object.keys(SERVICE_TYPES);
    const [type, setType] = useState(typeArg && typeArg in SERVICE_TYPES ? typeArg : "PET_CT_FDG");
    return (_jsxs("div", { className: "screen", children: [_jsx(Chips, { options: types, value: type, label: serviceLabel, onChange: setType }), _jsx(SectionTitle, { children: serviceLabel(type) }), _jsx("p", { children: PrepGuide.whatToExpect(type) }), _jsx(Bullets, { items: PrepGuide.forType(type) }), _jsx(Muted, { children: "General guidance. Always follow the specific instructions given by your department." })] }));
}
export function SafetyScreen() {
    return (_jsxs("div", { className: "screen", children: [_jsx(SectionTitle, { children: "After a diagnostic scan" }), _jsx(Bullets, { items: RadiationSafety.afterScan }), _jsx(SectionTitle, { children: "After radionuclide therapy" }), _jsx(Bullets, { items: RadiationSafety.afterTherapy }), _jsx(Muted, { children: "Your discharge sheet has the exact precautions for your dose. Contact the department if you are unsure." })] }));
}
export function ContactScreen() {
    return (_jsxs("div", { className: "screen", children: [_jsxs(Card, { children: [_jsx(Title, { children: DepartmentInfo.name }), _jsx("p", { children: DepartmentInfo.hospital }), _jsx(Muted, { children: DepartmentInfo.address }), _jsx(Muted, { children: DepartmentInfo.hours })] }), _jsx("a", { className: "btn btn-wide", href: `tel:${DepartmentInfo.phone}`, children: "Call the department" }), _jsx("a", { className: "btn-outline btn-wide", href: `mailto:${DepartmentInfo.email}`, children: "Email" }), _jsx("a", { className: "btn-outline btn-wide", target: "_blank", rel: "noopener", href: `https://maps.apple.com/?q=${encodeURIComponent(DepartmentInfo.mapsQuery)}`, children: "Directions" }), _jsx(Muted, { children: DepartmentInfo.emergency })] }));
}
export function NotificationsScreen() {
    const { notifications, act, loaded } = useApp();
    // Opening the list marks your own messages as read (notices for everyone stay as they are).
    useEffect(() => {
        notifications.filter((n) => !n.read && n.userId).forEach((n) => void act.markRead(n.id));
    }, [notifications, act]);
    return (_jsxs("div", { className: "screen", children: [loaded && !notifications.length && _jsx(Empty, { children: "No messages yet. We'll let you know here when something changes." }), notifications.map((n) => (_jsxs(Card, { highlight: !n.read && !!n.userId, children: [_jsx(Title, { children: n.title }), _jsx("p", { children: n.body }), _jsx(Muted, { children: Dates.dateTime(n.createdAt) })] }, n.id)))] }));
}
export function AppearanceScreen() {
    const [t, setT] = useState(loadTheme);
    const update = (next) => { setT(next); saveTheme(next); };
    return (_jsxs("div", { className: "screen", children: [_jsx(SectionTitle, { children: "Light or dark" }), _jsx(Chips, { options: Object.keys(MODE_LABEL), value: t.mode, label: (m) => MODE_LABEL[m], onChange: (mode) => update({ ...t, mode }) }), _jsx(SectionTitle, { children: "Colour theme" }), _jsx("div", { className: "palettes", children: Object.keys(PALETTES).map((k) => {
                    const p = PALETTES[k];
                    return (_jsxs("button", { className: `palette ${t.palette === k ? "on" : ""}`, "aria-pressed": t.palette === k, onClick: () => update({ ...t, palette: k }), children: [_jsxs("span", { className: "swatch-pair", children: [_jsx("i", { style: { background: p.light[0] } }), _jsx("i", { style: { background: p.light[2] } }), _jsx("i", { style: { background: p.light[1] } })] }), _jsx("span", { children: p.label }), t.palette === k && _jsx("span", { className: "tick", children: "\u2713" })] }, k));
                }) }), _jsx(Muted, { children: "Saved on this phone. You can change it any time." })] }));
}
export function RemindersScreen() {
    const ios = isIos();
    const installed = isStandalone();
    return (_jsxs("div", { className: "screen", children: [_jsxs(Card, { highlight: !installed, children: [_jsx(Title, { children: installed ? "NMConnect is on your Home Screen ✓" : "Put NMConnect on your Home Screen" }), installed
                        ? _jsx(Muted, { children: "It opens like an app, keeps you signed in, and shows a badge when we have news for you." })
                        : ios
                            ? _jsx(Bullets, { items: ["In Safari, tap the Share button (the square with an arrow).", "Scroll down and tap “Add to Home Screen”.", "Tap “Add”. Open NMConnect from the new icon from now on."] })
                            : _jsx(Muted, { children: "In your browser menu, choose \u201CAdd to Home Screen\u201D or \u201CInstall app\u201D." })] }), _jsx(SectionTitle, { children: "Reminders for your visits" }), _jsxs(Card, { children: [_jsx(Title, { children: "Add each visit to your Calendar" }), _jsx(Muted, { children: "On a confirmed visit, tap \u201CAdd to Calendar\u201D. Your iPhone will remind you the day before and two hours before, even when NMConnect is closed and without internet." }), _jsx("button", { className: "btn-outline", onClick: () => go("visits"), children: "Go to my visits" })] }), _jsxs(Card, { children: [_jsx(Title, { children: "Messages from us" }), _jsx(Muted, { children: "When you open NMConnect, you'll see anything new from the department: a date being set, a report being ready, or your doctor replying. Visits in the next two days ask \u201CCan you make it?\u201D on the Home screen." })] }), _jsx(Muted, { children: "Pop-up alerts sent from the hospital to a closed web app need a small server, which isn't set up yet. Until then, Calendar alerts are the most reliable way to be reminded." })] }));
}
export function FamilyScreen() {
    const { people } = useApp();
    return (_jsxs("div", { className: "screen", children: [_jsx(Muted, { children: "You can look after the whole family from this one login. Add each person once, then choose them when you book." }), people.map((p) => (_jsxs(Card, { onClick: () => go(`person/${p.id || "self"}`), children: [_jsx(Title, { children: p.name }), _jsx(Muted, { children: p.id ? personSummary(p) : "Tap to add age, condition and service details" }), p.mobile && _jsx(Muted, { children: p.mobile })] }, p.id || "self"))), _jsx("button", { className: "btn btn-wide", onClick: () => go("person/new"), children: "Add another patient" })] }));
}
export function PersonScreen({ id }) {
    const { people, user, act, run, busy, loaded } = useApp();
    const existing = id === "new" ? undefined : id === "self" ? people.find((p) => !p.id) : people.find((p) => p.id === id);
    if (!loaded)
        return _jsx("div", { className: "screen", children: _jsx(Muted, { children: "Loading\u2026" }) });
    const self = people.find((p) => p.relation === "SELF");
    const initial = existing ?? emptyPerson({
        category: self?.category ?? "SERVICE", servingName: self?.servingName ?? "", servingRank: self?.servingRank ?? "",
        serviceNumber: self?.serviceNumber ?? "", unit: self?.unit ?? "", relation: "SPOUSE", mobile: user.phone,
    });
    return _jsx(PersonEditor, { initial: initial, isNew: id === "new", save: (p) => run(() => act.savePerson(p), p.id ? "Saved" : `Added ${p.name.split(" ")[0]}`), busy: busy }, id);
}
function PersonEditor({ initial, isNew, save, busy }) {
    const f = usePersonForm(initial);
    return (_jsxs("div", { className: "screen", children: [_jsx(PersonFields, { f: f }), _jsx("button", { className: "btn btn-wide", disabled: busy || !f.valid, onClick: async () => { if (await save(f.build()))
                    back("family"); }, children: isNew ? "Add patient" : "Save" }), !f.valid && _jsx(Muted, { children: personFormHint(f.military) })] }));
}
