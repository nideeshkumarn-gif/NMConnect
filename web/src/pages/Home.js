import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useApp, useCollection, useMyConsults } from "../data";
import { Icon } from "../theme";
import { awaitingReply } from "./Teleconsult";
import { Dates, SERVICE_TYPES, byPriority, dayKind, isScan, isUnplanned, isUrgent, scanDayFor, serviceLabel, } from "../model";
import { Card, Empty, Muted, PriorityTag, Section, StatusChip } from "../ui";
import { useFollowUpsDue } from "./FollowUps";
import { MobilityChip, usePeople } from "./Patients";
function Tile({ n, label, sub, href, tone }) {
    return (_jsxs("a", { className: `tile ${tone ? "tile-" + tone : ""}`, href: href, children: [_jsx("b", { children: n }), _jsx("span", { children: label }), sub && _jsx("small", { children: sub })] }));
}
const live = (a) => a.status !== "CANCELLED" && a.status !== "NO_SHOW";
export function Home() {
    const { user } = useApp();
    const { rows: appts } = useCollection("appointments");
    const { rows: reqs } = useCollection("changeRequests");
    const { rows: docs } = useCollection("documents");
    const { rows: reports } = useCollection("reports");
    const { rows: slots } = useCollection("openSlots");
    const { rows: scanDays } = useCollection("scanDays");
    const { rows: holidays } = useCollection("holidays");
    const { due } = useFollowUpsDue();
    const { people } = usePeople();
    const today = Dates.today();
    const todays = appts.filter((a) => a.dateTime > 0 && Dates.sameDay(a.dateTime, today) && live(a)).sort((a, b) => a.dateTime - b.dateTime);
    const waitingIn = todays.filter((a) => a.status === "CHECKED_IN").length;
    const doneToday = todays.filter((a) => a.status === "COMPLETED" || a.status === "REPORT_READY").length;
    const toCome = todays.filter((a) => a.status === "CONFIRMED" || a.status === "REQUESTED");
    const scanReqs = appts.filter((a) => isUnplanned(a) && isScan(a.type));
    const urgent = scanReqs.filter(isUrgent).sort(byPriority);
    const claimed = slots.filter((s) => s.status === "CLAIMED").length;
    const opd = appts.filter((a) => a.status === "REQUESTED" && a.dateTime > 0).length;
    const changes = reqs.filter((r) => r.status === "PENDING").length;
    const newDocs = docs.filter((d) => !d.reviewed).length;
    const toPublish = appts.filter((a) => a.status === "COMPLETED").length;
    const toCollect = reports.filter((r) => !r.collectedAt).length;
    const soon = appts
        .filter((a) => a.status === "CONFIRMED" && a.dateTime >= Dates.addDays(today, 1) && a.dateTime < Dates.addDays(today, 3) && !a.patientConfirmedAt)
        .sort((a, b) => a.dateTime - b.dateTime);
    const week = Array.from({ length: 7 }, (_, i) => Dates.addDays(today, i));
    const load = (day, cat) => appts.filter((a) => a.dateTime > 0 && live(a) && Dates.sameDay(a.dateTime, day) && SERVICE_TYPES[a.type]?.category === cat).length;
    /** Patients per day for the scans of a kind that run that day (0 = no limit set). */
    const capacity = (day, cat) => {
        if (holidays.some((h) => Dates.sameDay(h.date, day)))
            return 0;
        return Object.keys(SERVICE_TYPES)
            .filter((t) => SERVICE_TYPES[t].category === cat)
            .map((t) => scanDayFor(t, scanDays))
            .filter((sd) => sd.capacity > 0 && ["regular", "extra"].includes(dayKind(sd, day)))
            .reduce((sum, sd) => sum + sd.capacity, 0);
    };
    const maxLoad = Math.max(1, ...week.flatMap((d) => [load(d, "PET"), load(d, "GAMMA"), capacity(d, "PET"), capacity(d, "GAMMA")]));
    const personOf = (a) => people.find((p) => p.id && p.id === a.personId);
    const hour = new Date().getHours();
    const { rows: consults } = useMyConsults();
    const { rows: plans } = useCollection("therapyPlans");
    const waitingConsults = consults.filter((c) => awaitingReply(c, user.uid)).length;
    const active = plans.filter((p) => p.active);
    const therapySoon = active.flatMap((p) => p.cycles).filter((c) => c.status === "PLANNED" && c.date >= today && c.date < Dates.addDays(today, 7)).length;
    const therapyUnset = active.filter((p) => { const nx = p.cycles.find((c) => c.status === "PLANNED" || c.status === "POSTPONED"); return nx && !nx.date; }).length;
    return (_jsxs(_Fragment, { children: [_jsxs("h1", { children: [hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening", user.name ? `, ${user.name}` : ""] }), _jsx("p", { className: "muted", style: { marginTop: -12, marginBottom: 20 }, children: Dates.date(today) }), _jsx("nav", { className: "quick", "aria-label": "Go to", children: [
                    ["today", "Appointments", "Day list, check-in"],
                    ["planning", "Scan planning", "PET and gamma requests"],
                    ["teleconsult", "Teleconsult", "Patients asking for advice"],
                    ["requests", "OPD bookings", "OPD and change requests"],
                    ["therapy", "Therapy planning", "Lu-177 and I-131 cycles"],
                    ["reports", "Reports", "Hard copy collection"],
                    ["followups", "Follow-ups", "Histopathology, condition"],
                    ["patients", "Patients", "Profiles and history"],
                ].map(([k, label, sub]) => (_jsxs("a", { href: `#${k}`, className: "quick-btn", children: [_jsx("span", { className: "quick-ic", children: _jsx(Icon, { name: k }) }), _jsxs("span", { children: [_jsx("b", { children: label }), _jsx("small", { children: sub })] })] }, k))) }), _jsxs("div", { className: "tiles", children: [_jsx(Tile, { n: todays.length, label: "Booked today", sub: `${waitingIn} waiting · ${doneToday} done`, href: "#today" }), _jsx(Tile, { n: scanReqs.length, label: "Scan requests to plan", sub: urgent.length ? `${urgent.length} ward / ICU / priority` : undefined, href: "#planning", tone: urgent.length ? "bad" : undefined }), _jsx(Tile, { n: waitingConsults, label: "Teleconsults waiting for you", href: "#teleconsult", tone: waitingConsults ? "warn" : undefined }), _jsx(Tile, { n: therapySoon, label: "Therapy cycles in 7 days", sub: therapyUnset ? `${therapyUnset} next cycle without a date` : undefined, href: "#therapy" }), _jsx(Tile, { n: claimed, label: "Freed slots asked for", href: "#planning", tone: claimed ? "warn" : undefined }), _jsx(Tile, { n: opd + changes, label: "Requests", sub: `${opd} OPD · ${changes} changes`, href: "#requests", tone: opd + changes ? "warn" : undefined }), _jsx(Tile, { n: toPublish, label: "Reports to publish", href: "#today", tone: toPublish ? "warn" : undefined }), _jsx(Tile, { n: toCollect, label: "Hard copies to collect", href: "#reports" }), _jsx(Tile, { n: due.length, label: "Follow-ups due", href: "#followups", tone: due.length ? "warn" : undefined }), _jsx(Tile, { n: newDocs, label: "New documents", href: "#documents", tone: newDocs ? "warn" : undefined })] }), _jsxs("div", { className: "two-col", style: { marginTop: 26 }, children: [_jsxs("div", { children: [_jsx(Section, { title: "Still to come today", count: toCome.length, children: _jsxs(Card, { children: [toCome.length === 0 ? _jsx(Empty, { children: "Everyone booked for today has arrived." }) : (_jsx("table", { className: "table", children: _jsx("tbody", { children: toCome.slice(0, 8).map((a) => {
                                                    const p = personOf(a);
                                                    return (_jsxs("tr", { children: [_jsx("td", { className: "nowrap", children: Dates.time(a.dateTime) }), _jsxs("td", { children: [_jsx("b", { children: a.patientName }), _jsx(PriorityTag, { a: a })] }), _jsx("td", { children: serviceLabel(a.type) }), _jsx("td", { children: p && p.mobility !== "WALKING" ? _jsx(MobilityChip, { m: p.mobility }) : _jsx(StatusChip, { status: a.status }) })] }, a.id));
                                                }) }) })), toCome.length > 8 && _jsxs(Muted, { children: ["and ", toCome.length - 8, " more on the ", _jsx("a", { href: "#today", children: "Day list" }), "."] })] }) }), _jsx(Section, { title: "Not yet confirmed by patient", count: soon.length, children: _jsx(Card, { children: soon.length === 0 ? _jsx(Empty, { children: "Everyone due in the next two days has confirmed." }) : (_jsx("table", { className: "table", children: _jsx("tbody", { children: soon.map((a) => (_jsxs("tr", { children: [_jsx("td", { className: "nowrap", children: Dates.dateTime(a.dateTime) }), _jsx("td", { children: _jsx("b", { children: a.patientName }) }), _jsx("td", { children: serviceLabel(a.type) }), _jsx("td", { className: "nowrap", children: personOf(a)?.mobile })] }, a.id))) }) })) }) })] }), _jsxs("div", { children: [_jsx(Section, { title: "Scan load, next 7 days", children: _jsx(Card, { children: _jsxs("div", { className: "load", children: [_jsxs("div", { className: "load-legend", children: [_jsxs("span", { children: [_jsx("i", { className: "lg lg-pet" }), "PET"] }), _jsxs("span", { children: [_jsx("i", { className: "lg lg-gamma" }), "Gamma"] })] }), week.map((d) => (_jsxs("div", { className: "load-row", children: [_jsx("span", { className: "load-day", children: d === today ? "Today" : new Date(d).toLocaleDateString("en-GB", { weekday: "short", day: "numeric" }) }), _jsxs("div", { className: "load-bars", children: [_jsx(LoadBar, { kind: "pet", n: load(d, "PET"), cap: capacity(d, "PET"), max: maxLoad }), _jsx(LoadBar, { kind: "gamma", n: load(d, "GAMMA"), cap: capacity(d, "GAMMA"), max: maxLoad })] })] }, d))), _jsx(Muted, { children: "Booked / patients per day. Set the daily limit for each scan in Scan planning." })] }) }) }), _jsx(Section, { title: "Ward, ICU and priority requests", count: urgent.length, children: _jsxs(Card, { children: [urgent.length === 0 ? _jsx(Empty, { children: "No urgent scan requests waiting." }) : (_jsx("table", { className: "table", children: _jsx("tbody", { children: urgent.slice(0, 8).map((a) => (_jsxs("tr", { children: [_jsxs("td", { children: [_jsx("b", { children: a.patientName }), _jsx(PriorityTag, { a: a })] }), _jsx("td", { children: serviceLabel(a.type) }), _jsx("td", { className: "nowrap muted", children: Dates.date(a.createdAt) })] }, a.id))) }) })), urgent.length > 0 && _jsx("div", { className: "row", children: _jsx("a", { className: "btn-link", href: "#planning", children: "Plan them" }) })] }) })] })] })] }));
}
/** One bar: booked out of the day's capacity, with any overbooking in red. */
function LoadBar({ kind, n, cap, max }) {
    const over = cap > 0 && n > cap ? n - cap : 0;
    const label = cap > 0 ? `${n}/${cap}${over ? ` · ${over} over` : n === cap ? " · full" : ""}` : n ? `${n} booked` : "";
    const name = kind === "pet" ? "PET" : "Gamma";
    return (_jsxs("div", { className: "lbar", title: `${name}: ${cap > 0 ? `${n} of ${cap} booked${over ? `, ${over} over capacity` : ""}` : `${n} booked, no daily limit set`}`, children: [_jsxs("div", { className: "lbar-track", style: { width: `${(Math.max(cap, n) / max) * 100}%` }, children: [cap > 0 && _jsx("div", { className: "lbar-cap", style: { width: `${(cap / Math.max(cap, n)) * 100}%` } }), _jsx("div", { className: `lbar-fill bar-${kind}`, style: { width: `${((n - over) / Math.max(cap, n, 1)) * 100}%` } }), over > 0 && _jsx("div", { className: "lbar-over", style: { width: `${(over / n) * 100}%` } })] }), _jsx("span", { className: `lbar-label ${over ? "bad" : ""}`, children: label })] }));
}
