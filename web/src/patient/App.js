import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useCallback, useEffect, useRef, useState } from "react";
import { isIos, isStandalone } from "./files";
import { back, go, tab, useRoute } from "./router";
import { AuthScreen } from "./screens/Auth";
import { ConsultChat, ConsultsScreen, NewConsultScreen } from "./screens/Consult";
import { HomeScreen } from "./screens/Home";
import { AppearanceScreen, ContactScreen, DoctorsScreen, DocumentsScreen, FamilyScreen, MoreScreen, NotificationsScreen, PersonScreen, PrepScreen, RemindersScreen, SafetyScreen, } from "./screens/More";
import { ReportsScreen } from "./screens/Reports";
import { TherapyScreen } from "./screens/Therapy";
import { BookScreen, ChangeScreen, VisitsScreen } from "./screens/Visits";
import { DataProvider, useApp } from "./store";
import { Card, CareIllustration, Icon, Muted, Title } from "./ui";
import { applyUpdate, useUpdateReady } from "./update";
const TABS = [
    ["home", "Home", "home"],
    ["visits", "Visits", "visits"],
    ["reports", "Reports", "reports"],
    ["more", "More", "more"],
];
const TITLES = {
    home: "NMConnect", visits: "Your visits", reports: "Your reports", more: "More for you", book: "Book a visit", change: "Change your visit",
    otherdoctor: "See another doctor", therapy: "Your therapy", documents: "Send us documents", doctors: "Our doctors", prep: "Getting ready",
    safety: "Staying safe after", contact: "Reach us", notifications: "Messages for you", appearance: "Appearance", family: "Patients on this account",
    person: "Patient details", consults: "Teleconsultation", newconsult: "Ask a doctor", consult: "Teleconsultation", reminders: "Reminders on iPhone",
};
export function App({ driver }) {
    const [user, setUser] = useState(undefined);
    const [toastText, setToastText] = useState("");
    const timer = useRef(0);
    const toast = useCallback((t) => {
        setToastText(t);
        clearTimeout(timer.current);
        timer.current = window.setTimeout(() => setToastText(""), 4200);
    }, []);
    useEffect(() => driver.onAuth((u) => setUser(u)), [driver]);
    const toastEl = toastText && _jsx("div", { className: "toast", role: "status", onClick: () => setToastText(""), children: toastText });
    if (user === undefined)
        return _jsx(Splash, {});
    if (!user)
        return _jsxs(_Fragment, { children: [_jsx("div", { className: "auth-update", children: _jsx(UpdateCard, {}) }), _jsx(AuthScreen, { driver: driver, onSignedIn: (u) => { tab("home"); setUser(u); } }), toastEl] });
    return (_jsxs(DataProvider, { driver: driver, user: user, toast: toast, children: [_jsx(Shell, {}), toastEl] }));
}
function Splash() {
    return _jsx("div", { className: "splash", children: _jsx(CareIllustration, { size: 110 }) });
}
function Shell() {
    const route = useRoute();
    const [page, arg] = route;
    const { notifications, driver } = useApp();
    const unread = notifications.filter((n) => !n.read && n.userId).length;
    const isTab = TABS.some(([p]) => p === page);
    // The number on the Home Screen icon (iPhone 16.4+ when added to the Home Screen).
    useEffect(() => {
        const nav = navigator;
        if (unread > 0)
            nav.setAppBadge?.(unread).catch(() => undefined);
        else
            nav.clearAppBadge?.().catch(() => undefined);
    }, [unread]);
    let screen;
    switch (page) {
        case "home":
            screen = _jsx(HomeScreen, {});
            break;
        case "visits":
            screen = _jsx(VisitsScreen, {});
            break;
        case "reports":
            screen = _jsx(ReportsScreen, {});
            break;
        case "more":
            screen = _jsx(MoreScreen, {});
            break;
        case "book":
            screen = _jsx(BookScreen, { typeArg: arg }, arg ?? "");
            break;
        case "change":
            screen = _jsx(ChangeScreen, { id: arg ?? "" }, arg);
            break;
        case "otherdoctor":
            screen = _jsx(ChangeScreen, { id: arg ?? "", initial: "CHANGE_DOCTOR" }, "d" + arg);
            break;
        case "consults":
            screen = _jsx(ConsultsScreen, {});
            break;
        case "newconsult":
            screen = _jsx(NewConsultScreen, {});
            break;
        case "consult":
            screen = _jsx(ConsultChat, { id: arg ?? "" }, arg);
            break;
        case "therapy":
            screen = _jsx(TherapyScreen, {});
            break;
        case "documents":
            screen = _jsx(DocumentsScreen, { kindArg: arg }, arg ?? "");
            break;
        case "doctors":
            screen = _jsx(DoctorsScreen, {});
            break;
        case "prep":
            screen = _jsx(PrepScreen, { typeArg: arg }, arg ?? "");
            break;
        case "safety":
            screen = _jsx(SafetyScreen, {});
            break;
        case "contact":
            screen = _jsx(ContactScreen, {});
            break;
        case "notifications":
            screen = _jsx(NotificationsScreen, {});
            break;
        case "appearance":
            screen = _jsx(AppearanceScreen, {});
            break;
        case "reminders":
            screen = _jsx(RemindersScreen, {});
            break;
        case "family":
            screen = _jsx(FamilyScreen, {});
            break;
        case "person":
            screen = _jsx(PersonScreen, { id: arg ?? "new" }, arg);
            break;
        default: screen = _jsx(HomeScreen, {});
    }
    return (_jsxs("div", { className: `app ${page === "consult" ? "app-chat" : ""}`, children: [_jsxs("header", { className: "topbar", children: [isTab ? _jsx("span", { className: "topbar-spacer" }) : (_jsx("button", { className: "icon-btn", "aria-label": "Back", onClick: () => back(), children: _jsx(Icon, { name: "back" }) })), _jsx("h1", { className: "topbar-title", children: TITLES[page] ?? "NMConnect" }), _jsxs("button", { className: "icon-btn bell", "aria-label": `Messages${unread ? `, ${unread} new` : ""}`, onClick: () => go("notifications"), children: [_jsx(Icon, { name: "bell" }), unread > 0 && _jsx("span", { className: "badge", children: unread > 9 ? "9+" : unread })] })] }), driver.isDemo && page === "home" && _jsx("div", { className: "demo-strip", children: "Demo mode: sample data, nothing is saved." }), page === "home" && _jsx(InstallHint, {}), _jsxs("main", { className: "content", children: [page !== "consult" && _jsx(UpdateCard, {}), screen] }), page !== "consult" && (_jsx("nav", { className: "tabbar", "aria-label": "Main", children: TABS.map(([p, label, icon]) => (_jsxs("button", { className: page === p ? "on" : "", "aria-current": page === p ? "page" : undefined, onClick: () => tab(p), children: [_jsx(Icon, { name: icon }), _jsx("span", { children: label })] }, p))) }))] }));
}
/** Like the Android app's update banner: a new version is live, one tap loads it. You stay signed in. */
export function UpdateCard() {
    const ready = useUpdateReady();
    const [later, setLater] = useState(false);
    const [busy, setBusy] = useState(false);
    if (!ready || later)
        return null;
    return (_jsxs(Card, { highlight: true, className: "update-card", children: [_jsx(Title, { children: "A new version of NMConnect is ready" }), _jsx(Muted, { children: "It has small improvements and takes just a moment. You'll stay signed in." }), _jsxs("div", { className: "row", children: [_jsx("button", { className: "btn", disabled: busy, onClick: () => { setBusy(true); void applyUpdate(); }, children: busy ? "Updating…" : "Update now" }), _jsx("button", { className: "btn-text", onClick: () => setLater(true), children: "Later" })] })] }));
}
/** A gentle, dismissible hint on iPhone Safari: add NMConnect to the Home Screen. */
function InstallHint() {
    const [hidden, setHidden] = useState(() => localStorage.getItem("nmp.installHint") === "off");
    if (hidden || !isIos() || isStandalone())
        return null;
    return (_jsxs("div", { className: "install", children: [_jsxs("span", { children: ["Tip: tap ", _jsx("b", { children: "Share" }), " then ", _jsx("b", { children: "Add to Home Screen" }), " to keep NMConnect one tap away."] }), _jsx("button", { className: "btn-text", onClick: () => go("reminders"), children: "How" }), _jsx("button", { className: "icon-btn", "aria-label": "Hide tip", onClick: () => { localStorage.setItem("nmp.installHint", "off"); setHidden(true); }, children: _jsx(Icon, { name: "close", size: 18 }) })] }));
}
