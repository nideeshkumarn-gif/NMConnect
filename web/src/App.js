import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Staff } from "./backend";
import { AppCtx, useApp, useCollection, useMyConsults } from "./data";
import { isScan, isUnplanned } from "./model";
import { DayList } from "./pages/DayList";
import { Documents } from "./pages/Documents";
import { Manage } from "./pages/Manage";
import { Patients } from "./pages/Patients";
import { FollowUps, useFollowUpsDue } from "./pages/FollowUps";
import { Home } from "./pages/Home";
import { Planning } from "./pages/Planning";
import { Reports } from "./pages/Reports";
import { Teleconsult, awaitingReply } from "./pages/Teleconsult";
import { Therapy } from "./pages/Therapy";
import { Requests } from "./pages/Requests";
import { Icon } from "./theme";
const PAGES = {
    home: { label: "Home", Page: Home },
    today: { label: "Day list", Page: DayList },
    planning: { label: "Scan planning", Page: Planning },
    teleconsult: { label: "Teleconsult", Page: Teleconsult },
    therapy: { label: "Therapy planning", Page: Therapy },
    requests: { label: "OPD & requests", Page: Requests },
    reports: { label: "Reports", Page: Reports },
    followups: { label: "Follow-ups", Page: FollowUps },
    patients: { label: "Patients", Page: Patients },
    documents: { label: "Documents", Page: Documents },
    manage: { label: "Settings", Page: Manage },
};
/** Signs out after this long without mouse or keyboard use, for shared hospital computers. */
const IDLE_MS = 30 * 60 * 1000;
function pageFromHash() {
    const h = location.hash.replace("#", "");
    return h in PAGES ? h : "home";
}
export function App({ driver }) {
    const [user, setUser] = useState(undefined);
    useEffect(() => driver.onAuth(setUser), [driver]);
    if (user === undefined)
        return _jsx("div", { className: "splash", children: "Loading\u2026" });
    if (!user)
        return _jsx(Login, { driver: driver });
    return _jsx(Shell, { driver: driver, user: user });
}
function Logo() {
    return (_jsxs("div", { className: "logo", children: [_jsx("span", { className: "logo-mark", "aria-hidden": true, children: _jsx("svg", { viewBox: "0 0 24 24", children: _jsx("path", { d: "M12 21s-8-4.9-8-10.3A4.3 4.3 0 0 1 12 8.5a4.3 4.3 0 0 1 8 2.2C20 16.1 12 21 12 21z" }) }) }), _jsxs("div", { children: [_jsx("b", { children: "NMConnect" }), _jsx("small", { children: "Nuclear Medicine \u00B7 Staff" })] })] }));
}
function Login({ driver }) {
    const [email, setEmail] = useState(driver.isDemo ? "staff@demo" : "");
    const [password, setPassword] = useState("");
    const [showPw, setShowPw] = useState(false);
    const [error, setError] = useState("");
    const [info, setInfo] = useState("");
    const [busy, setBusy] = useState(false);
    const submit = async (e) => {
        e.preventDefault();
        setBusy(true);
        setError("");
        setInfo("");
        try {
            await driver.signIn(email, password);
        }
        catch (err) {
            setError(friendly(err));
        }
        finally {
            setBusy(false);
        }
    };
    return (_jsx("div", { className: "login-wrap", children: _jsxs("form", { className: "login", onSubmit: submit, children: [_jsx(Logo, {}), _jsx("h1", { children: "Welcome back" }), driver.isDemo && _jsxs("div", { className: "notice", children: ["Demo: ", _jsx("b", { children: "staff@demo" }), ", any password."] }), _jsxs("label", { className: "field", children: [_jsx("span", { children: "Email" }), _jsx("input", { type: "email", autoComplete: "username", value: email, onChange: (e) => setEmail(e.target.value), required: true, autoFocus: true })] }), _jsxs("label", { className: "field", children: [_jsx("span", { children: "Password" }), _jsxs("span", { className: "pw", children: [_jsx("input", { type: showPw ? "text" : "password", autoComplete: "current-password", value: password, onChange: (e) => setPassword(e.target.value), required: !driver.isDemo }), _jsx("button", { type: "button", className: "btn-text", onClick: () => setShowPw(!showPw), "aria-pressed": showPw, children: showPw ? "Hide" : "Show" })] })] }), error && _jsx("div", { className: "error", children: error }), info && _jsx("div", { className: "notice", children: info }), _jsx("button", { type: "submit", disabled: busy, children: busy ? "Signing in…" : "Sign in" }), !driver.isDemo && (_jsx("button", { type: "button", className: "btn-text", onClick: async () => {
                        setError("");
                        setInfo("");
                        if (!email.trim())
                            return setError("Type your email first, then tap Forgot password.");
                        try {
                            await driver.sendPasswordReset(email);
                            setInfo("We've emailed you a link to set a new password.");
                        }
                        catch (err) {
                            setError(friendly(err));
                        }
                    }, children: "Forgot password?" }))] }) }));
}
function friendly(err) {
    const code = err.code ?? "";
    if (code.includes("invalid-credential") || code.includes("wrong-password") || code.includes("user-not-found"))
        return "That email and password don't match. Please try again.";
    if (code.includes("too-many-requests"))
        return "Too many attempts. Please wait a few minutes and try again.";
    if (code.includes("network"))
        return "No internet connection. Please check and try again.";
    if (code.includes("permission-denied"))
        return "You don't have permission to do that. Is this account set up as staff?";
    return err.message || "Something went wrong.";
}
function Shell({ driver, user }) {
    const [page, setPage] = useState(pageFromHash);
    const [busy, setBusy] = useState(false);
    const [toast, setToast] = useState(null);
    const staff = useMemo(() => new Staff(driver), [driver]);
    useEffect(() => {
        const onHash = () => setPage(pageFromHash());
        window.addEventListener("hashchange", onHash);
        return () => window.removeEventListener("hashchange", onHash);
    }, []);
    useEffect(() => {
        if (!toast)
            return;
        const t = setTimeout(() => setToast(null), toast.error ? 8000 : 4000);
        return () => clearTimeout(t);
    }, [toast]);
    useEffect(() => {
        let timer = setTimeout(() => driver.signOut(), IDLE_MS);
        const reset = () => { clearTimeout(timer); timer = setTimeout(() => driver.signOut(), IDLE_MS); };
        const events = ["mousemove", "keydown", "mousedown", "touchstart"];
        events.forEach((e) => window.addEventListener(e, reset, { passive: true }));
        return () => { clearTimeout(timer); events.forEach((e) => window.removeEventListener(e, reset)); };
    }, [driver]);
    const run = useCallback(async (action, done) => {
        setBusy(true);
        try {
            await action();
            if (done)
                setToast({ text: done });
            return true;
        }
        catch (err) {
            setToast({ text: friendly(err), error: true });
            return false;
        }
        finally {
            setBusy(false);
        }
    }, []);
    const { Page } = PAGES[page];
    return (_jsx(AppCtx.Provider, { value: { driver, staff, user, run, busy }, children: _jsxs("div", { className: "shell", children: [_jsxs("aside", { className: "side", children: [_jsx(Logo, {}), _jsx(Nav, { page: page }), _jsxs("div", { className: "side-foot", children: [_jsxs("div", { className: "who", children: [_jsx("b", { children: user.name || user.email }), _jsx("small", { children: user.email })] }), _jsx("button", { className: "btn-outline", onClick: () => driver.signOut(), children: "Sign out" })] })] }), _jsxs("main", { className: "main", children: [driver.isDemo && _jsx("div", { className: "notice", children: "Demo mode: sample data, nothing is saved." }), _jsx(Page, {})] }), toast && _jsx("div", { className: `toast ${toast.error ? "toast-err" : ""}`, role: "status", children: toast.text })] }) }));
}
function Nav({ page }) {
    const { rows: appts } = useCollection("appointments");
    const { rows: reqs } = useCollection("changeRequests");
    const { rows: docs } = useCollection("documents");
    const { rows: slots } = useCollection("openSlots");
    const { due } = useFollowUpsDue();
    const { rows: consults } = useMyConsults();
    const { user } = useApp();
    const badges = {
        planning: appts.filter((a) => isUnplanned(a) && isScan(a.type)).length + slots.filter((x) => x.status === "CLAIMED").length,
        requests: appts.filter((a) => a.status === "REQUESTED" && a.dateTime > 0).length + reqs.filter((r) => r.status === "PENDING").length,
        documents: docs.filter((d) => !d.reviewed).length,
        followups: due.length,
        teleconsult: consults.filter((c) => awaitingReply(c, user.uid)).length,
    };
    return (_jsx("nav", { children: Object.keys(PAGES).map((k) => (_jsxs("a", { href: `#${k}`, className: k === page ? "on" : "", children: [_jsx(Icon, { name: k }), PAGES[k].label, !!badges[k] && _jsx("span", { className: "badge", children: badges[k] })] }, k))) }));
}
