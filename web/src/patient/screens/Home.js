import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { Dates, SERVICE_TYPES, serviceLabel } from "../../model";
import { isActive } from "../actions";
import { addToCalendar } from "../calendar";
import { comfortForToday, PrepGuide } from "../guides";
import { go } from "../router";
import { useApp } from "../store";
import { Card, CareIllustration, Muted, Row, SectionTitle, SoftIcon, StatusChip, Title } from "../ui";
const DAY = 86_400_000;
const greeting = () => {
    const h = new Date().getHours();
    return h >= 4 && h <= 11 ? "Good morning" : h >= 12 && h <= 16 ? "Good afternoon" : "Good evening";
};
const isScan = (a) => ["PET", "GAMMA"].includes(SERVICE_TYPES[a.type]?.category);
const isTherapy = (a) => SERVICE_TYPES[a.type]?.category === "THERAPY";
export const waitingScans = (appts) => appts.filter((a) => isScan(a) && a.dateTime === 0 && a.status === "REQUESTED");
/** Cancelled or missed in the last 3 weeks and not re-booked: we gently offer a new time. */
function needsNewTime(appts, now) {
    return appts.filter((a) => (a.status === "CANCELLED" || a.status === "NO_SHOW") && a.dateTime > now - 21 * DAY &&
        !appts.some((x) => x.type === a.type && isActive(x) && x.createdAt > a.createdAt));
}
export const rebookPath = (a) => (isTherapy(a) ? "contact" : `book/${a.type}`);
export function HomeScreen() {
    const { user, appointments: appts, reports, holidays, loaded } = useApp();
    const now = Date.now();
    const next = appts.find((a) => isActive(a) && a.dateTime >= Dates.today());
    const toRebook = needsNewTime(appts, now);
    const nextHoliday = holidays.find((h) => h.date >= Dates.today());
    const firstName = user.name.split(" ")[0];
    const waiting = waitingScans(appts);
    const fresh = reports.filter((r) => now - r.readyAt < 14 * DAY);
    return (_jsxs("div", { className: "screen", children: [_jsxs("div", { className: "hello", children: [_jsx(CareIllustration, { size: 80 }), _jsxs("div", { children: [_jsxs("p", { className: "hello-greet", children: [greeting(), ","] }), _jsx("p", { className: "hello-name", children: firstName }), _jsx(Muted, { children: "We're glad you're here." })] })] }), _jsx(ConfirmCards, {}), _jsx(ConsultReplies, {}), _jsx(CompleteDetailsCard, {}), _jsx(SlotOffers, {}), waiting.length > 0 && (_jsxs(Card, { onClick: () => go("visits"), children: [_jsxs(Title, { children: ["We're planning your ", waiting.map((a) => serviceLabel(a.type)).join(", ")] }), _jsx(Muted, { children: "We have your request and form. We'll let you know the date here as soon as it's planned." })] })), toRebook.map((a) => (_jsx(Card, { children: _jsxs("div", { className: "with-icon", children: [_jsx(SoftIcon, { name: "heart", tone: "rose" }), _jsxs("div", { className: "stack-sm", children: [_jsx(Title, { children: a.status === "NO_SHOW" ? `We missed you, ${firstName || "friend"}` : `We're sorry about your ${serviceLabel(a.type)}` }), _jsx("p", { children: a.status === "NO_SHOW"
                                        ? "We hope everything is alright. Your health still matters to us, so whenever you're ready, we'll find you a new time."
                                        : `Your visit${a.dateTime ? ` on ${Dates.date(a.dateTime)}` : ""} couldn't go ahead${a.notes ? ` (${a.notes.charAt(0).toLowerCase()}${a.notes.slice(1)})` : ""}. We know plans matter, and we've kept room for you. Pick a time that suits you and we'll take care of the rest.` }), _jsxs(Row, { children: [_jsx("button", { className: "btn", onClick: () => go(rebookPath(a)), children: "Find a new time" }), _jsx("button", { className: "btn-text", onClick: () => go("contact"), children: "Talk to us" })] })] })] }) }, "rb" + a.id))), next ? (_jsxs(Card, { highlight: true, children: [_jsx(Muted, { children: isTherapy(next) ? "Your next therapy" : "We'll see you on" }), _jsx("p", { className: "big-date", children: Dates.date(next.dateTime) }), _jsxs("p", { className: "big-sub", children: [Dates.time(next.dateTime), " \u00B7 ", serviceLabel(next.type)] }), next.doctorName && _jsxs(Muted, { children: ["With ", next.doctorName] }), _jsx(StatusChip, { status: next.status }), next.status === "CHECKED_IN" && next.queueNumber > 0 && (_jsxs("p", { className: "token", children: ["Your token: ", next.queueNumber, ". Please relax, we'll call you soon."] })), _jsx("p", { children: PrepGuide.whatToExpect(next.type) }), _jsxs(Row, { children: [_jsx("button", { className: "btn-text", onClick: () => go(`prep/${next.type}`), children: "How to prepare" }), next.status !== "REQUESTED" && _jsx("button", { className: "btn-text", onClick: () => addToCalendar(next), children: "Add to Calendar" }), _jsx("button", { className: "btn-text", onClick: () => go(`change/${next.id}`), children: "Need to change it?" })] })] })) : loaded && toRebook.length === 0 && (_jsxs(Card, { children: [_jsx(Title, { children: "Nothing booked right now" }), _jsx(Muted, { children: "Whenever you need us, booking takes less than a minute." }), _jsx("button", { className: "btn", onClick: () => go("book"), children: "Book a visit" })] })), fresh.length > 0 && (_jsx(Card, { onClick: () => go("reports"), children: _jsxs("div", { className: "with-icon", children: [_jsx(SoftIcon, { name: "reports", tone: "honey" }), _jsxs("div", { children: [_jsx(Title, { children: "Your report is ready" }), _jsxs(Muted, { children: [fresh.map((r) => r.title).join(", "), ". Tap to read it."] })] })] }) })), _jsx(Card, { children: _jsxs("div", { className: "with-icon", children: [_jsx(SoftIcon, { name: "spa", tone: "sage" }), _jsx("p", { children: comfortForToday() })] }) }), _jsx(SectionTitle, { children: "How can we help?" }), _jsxs("div", { className: "tiles", children: [_jsx(Tile, { label: "Scan request", icon: "scan", to: "book" }), _jsx(Tile, { label: "OPD visit", icon: "doctor", to: "book/OPD_CONSULT" }), _jsx(Tile, { label: "Teleconsult", icon: "chat", to: "consults" }), _jsx(Tile, { label: "My therapy", icon: "spa", to: "therapy" }), _jsx(Tile, { label: "My reports", icon: "reports", to: "reports" }), _jsx(Tile, { label: "Send a document", icon: "upload", to: "documents" }), _jsx(Tile, { label: "Doctors & holidays", icon: "people", to: "doctors" }), _jsx(Tile, { label: "Call or visit us", icon: "phone", to: "contact" })] }), nextHoliday && _jsxs(Muted, { children: ["A small heads-up: we're closed on ", Dates.date(nextHoliday.date), " for ", nextHoliday.name, "."] })] }));
}
function Tile({ label, icon, to }) {
    return (_jsxs("button", { type: "button", className: "tile", onClick: () => go(to), children: [_jsx(SoftIcon, { name: icon }), _jsx("span", { children: label })] }));
}
/** Visits in the next 2 days not yet confirmed: "Can you make it?" (the app's 2-day reminder). */
export function ConfirmCards() {
    const { appointments, act, run, busy } = useApp();
    const today = Dates.today();
    const due = appointments.filter((a) => isActive(a) && a.dateTime > 0 && a.patientConfirmedAt === 0 && a.status !== "REQUESTED" &&
        Dates.startOfDay(a.dateTime) >= today && Dates.startOfDay(a.dateTime) <= Dates.addDays(today, 2));
    return (_jsx(_Fragment, { children: due.map((a) => (_jsxs(Card, { highlight: true, children: [_jsx(Title, { children: "Can you make it?" }), _jsxs("p", { children: [serviceLabel(a.type), a.patientName ? ` for ${a.patientName}` : "", " \u00B7 ", Dates.dateTime(a.dateTime)] }), _jsx(Muted, { children: "Please confirm so we can keep everything ready for you. If the day doesn't work, just ask to reschedule." }), _jsxs(Row, { children: [_jsx("button", { className: "btn", disabled: busy, onClick: () => run(() => act.confirmAttendance(a), "Thank you, we'll see you then"), children: "Yes, I'll come" }), _jsx("button", { className: "btn-outline", onClick: () => go(`change/${a.id}`), children: "Reschedule" })] })] }, "cf" + a.id))) }));
}
function ConsultReplies() {
    const { consults, user } = useApp();
    const replies = consults.filter((c) => c.status === "OPEN" && c.lastMessageBy && c.lastMessageBy !== user.uid);
    return (_jsx(_Fragment, { children: replies.map((c) => (_jsxs(Card, { highlight: true, onClick: () => go(`consult/${c.id}`), children: [_jsxs(Title, { children: [c.doctorName, " replied"] }), _jsxs(Muted, { children: [c.lastMessagePreview, " \u00B7 tap to read"] })] }, "cr" + c.id))) }));
}
function CompleteDetailsCard() {
    const { people } = useApp();
    // Same rule as the Android app: a patient signed up with name and mobile only (age 0) still needs the full details.
    const p = people.find((x) => !x.id || x.age <= 0);
    if (!p)
        return null;
    return (_jsxs(Card, { onClick: () => go(`person/${p.id || "self"}`), children: [_jsxs(Title, { children: ["Please complete ", people.length > 1 ? `${p.name.split(" ")[0]}'s` : "your", " details"] }), _jsx(Muted, { children: "Age, service details and where you're staying, so we can plan your visit well." })] }));
}
/** Freed scan times offered to a patient waiting for the same scan. */
export function SlotOffers() {
    const { user, appointments, openSlots, act, run, busy } = useApp();
    const now = Date.now();
    const waiting = waitingScans(appointments);
    const mine = openSlots.filter((s) => s.status === "CLAIMED" && s.claimedBy === user.uid);
    const offers = openSlots.filter((s) => s.status === "OPEN" && s.dateTime > now && waiting.some((w) => w.type === s.type));
    return (_jsxs(_Fragment, { children: [mine.map((s) => (_jsxs(Card, { children: [_jsx(Title, { children: "We're confirming your time" }), _jsxs("p", { children: [serviceLabel(s.type), " \u00B7 ", Dates.dateTime(s.dateTime)] }), _jsx(Muted, { children: "You asked for this time. We'll confirm it very soon." })] }, "m" + s.id))), offers.map((s) => {
                const w = waiting.find((x) => x.type === s.type);
                return (_jsxs(Card, { highlight: true, children: [_jsx(Title, { children: "A time just opened up for you" }), _jsxs("p", { children: [serviceLabel(s.type), " \u00B7 ", Dates.dateTime(s.dateTime)] }), _jsx(Muted, { children: "Someone couldn't make it, so this time is free. Would you like it? If not, no problem, we'll still plan a date for you." }), _jsx("button", { className: "btn", disabled: busy, onClick: () => run(() => act.claimSlot(s, w), "Lovely, we'll confirm it very soon"), children: "Yes, I'd like this time" })] }, "o" + s.id));
            })] }));
}
