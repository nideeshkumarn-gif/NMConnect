import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from "react";
import { emptyPerson } from "../PersonForm";
import { friendly } from "../store";
import { Card, CareIllustration, Field, Muted, Sheet } from "../ui";
export function AuthScreen({ driver, onSignedIn }) {
    const [registering, setRegistering] = useState(false);
    const [email, setEmail] = useState(driver.isDemo ? "patient@demo" : "");
    const [password, setPassword] = useState("");
    const [consent, setConsent] = useState(false);
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState("");
    const [reset, setReset] = useState(false);
    const [name, setName] = useState("");
    const [mobile, setMobile] = useState("");
    const mobileOk = (mobile.match(/\d/g)?.length ?? 0) >= 10;
    const canCreate = consent && !!name.trim() && mobileOk && !!email.trim() && password.length >= 6;
    const go = async (job, done) => {
        setBusy(true);
        setMessage("");
        try {
            const u = await job();
            if (u) {
                window.scrollTo(0, 0);
                onSignedIn(u);
            }
            if (done)
                setMessage(done);
        }
        catch (e) {
            setMessage(friendly(e));
        }
        finally {
            setBusy(false);
        }
    };
    return (_jsxs("main", { className: "auth", children: [_jsx(CareIllustration, { size: 124 }), _jsx("h1", { children: registering ? "Lovely to meet you" : "Welcome, we're glad you're here" }), _jsx("p", { className: "lead", children: registering
                    ? "Just a few details to start. They stay with our care team."
                    : "Your Nuclear Medicine care team, right in your pocket. Appointments, reports and answers, all in one gentle place." }), driver.isDemo && (_jsxs(Card, { highlight: true, children: [_jsx("b", { children: "Just trying it out?" }), _jsx(Muted, { children: "Sample data only, kept in this browser. Sign in as patient@demo with any password, or create a new account. Do not enter real patient details." })] })), _jsxs("form", { className: "stack auth-form", onSubmit: (e) => {
                    e.preventDefault();
                    if (registering) {
                        if (canCreate) {
                            // Simple sign-up (round 6): only name and mobile now; the patient completes the details after signing in.
                            const { id: _i, accountId: _a, createdAt: _c, ...person } = emptyPerson({ name: name.trim(), mobile: mobile.trim(), relation: "SELF", age: 0 });
                            void go(() => driver.register(email, password, person));
                        }
                    }
                    else if (email.trim())
                        void go(() => driver.signIn(email, password));
                }, children: [registering && (_jsxs(_Fragment, { children: [_jsx(Field, { label: "Your name", children: _jsx("input", { value: name, onChange: (e) => setName(e.target.value), autoComplete: "name" }) }), _jsx(Field, { label: "Mobile number", children: _jsx("input", { type: "tel", inputMode: "tel", autoComplete: "tel", value: mobile, onChange: (e) => setMobile(e.target.value.replace(/[^\d+ ]/g, "").slice(0, 16)) }) }), _jsx(Muted, { children: "That's all for now. You can add the patient's details, and family members, after signing in." })] })), _jsx(Field, { label: "Email", children: _jsx("input", { type: "email", inputMode: "email", autoComplete: "email", autoCapitalize: "none", value: email, onChange: (e) => setEmail(e.target.value) }) }), _jsx(Field, { label: registering ? "Choose a password (6+ characters)" : "Password", children: _jsx("input", { type: "password", autoComplete: registering ? "new-password" : "current-password", value: password, onChange: (e) => setPassword(e.target.value) }) }), registering ? (_jsxs(_Fragment, { children: [_jsxs("label", { className: "check", children: [_jsx("input", { type: "checkbox", checked: consent, onChange: (e) => setConsent(e.target.checked) }), _jsx("span", { children: "I'm happy for the care team to keep my appointments, reports and documents here, only to look after me." })] }), _jsx("button", { className: "btn btn-wide", disabled: busy || !canCreate, children: busy ? "Creating your account…" : "Create my account" }), !canCreate && _jsx(Muted, { children: "Please fill in your name, a 10-digit mobile number, email and a password of 6 or more characters, and tick the box." }), _jsx("button", { type: "button", className: "btn-text", onClick: () => { setRegistering(false); setMessage(""); }, children: "I already have an account" })] })) : (_jsxs(_Fragment, { children: [_jsx("button", { className: "btn btn-wide", disabled: busy || !email.trim(), children: busy ? "Signing in…" : "Sign in" }), _jsxs("div", { className: "row center", children: [_jsx("button", { type: "button", className: "btn-text", onClick: () => { setRegistering(true); setMessage(""); }, children: "New here? Create your account" }), _jsx("button", { type: "button", className: "btn-text", disabled: !email.trim(), onClick: () => setReset(true), children: "Forgot password?" })] })] })), message && _jsx("p", { className: "auth-msg", role: "status", children: message })] }), reset && (_jsxs(Sheet, { title: "Reset your password", onClose: () => setReset(false), children: [_jsxs("p", { children: ["We'll email a link to ", email, " so you can choose a new password."] }), _jsxs("div", { className: "row", children: [_jsx("button", { className: "btn", onClick: () => { setReset(false); void go(() => driver.sendPasswordReset(email), "We've sent you an email with a link to reset your password."); }, children: "Send link" }), _jsx("button", { className: "btn-text", onClick: () => setReset(false), children: "Cancel" })] })] }))] }));
}
