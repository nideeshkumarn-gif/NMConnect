import { useEffect, useState } from "react";
import { badMobile, mobile10, mobileProblem, typedMobile } from "../../mobile";
import type { UserProfile } from "../../model";
import type { GoogleNewcomer, PatientDriver } from "../driver";
import { emptyPerson } from "../PersonForm";
import { friendly } from "../store";
import { Field, Muted, Sheet } from "../ui";
import { acceptPrivacy } from "../privacy";
import { PrivacyConsent } from "./Privacy";
import { findClosed, saidNoThanks, WelcomeBack } from "./Account";
import type { ClosedAccount } from "../../accountClose";

/** Plain words for a failed Google sign-in; "" when the patient just closed Google's window. */
export function googleProblem(e: unknown): string {
  const m = e instanceof Error ? e.message : String(e);
  if (/auth\/(popup-closed-by-user|cancelled-popup-request|user-cancelled)/.test(m)) return "";
  if (/auth\/operation-not-allowed/.test(m)) return "Google sign-in isn't switched on yet. Please sign in with email for now.";
  if (/auth\/unauthorized-domain/.test(m)) return "Google sign-in isn't set up for this web address yet. Please sign in with email for now.";
  if (/auth\/account-exists-with-different-credential/.test(m)) return "This email already has an account. Please sign in with your email and password.";
  if (/auth\/user-disabled/.test(m)) return "This account is switched off. Please call the department.";
  return friendly(e);
}

/** Google's "G" mark, in its own colours, for the Continue with Google button. */
function GoogleG() {
  return (
    <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

/** "Continue with Google" under the email sign-in, and the short "about you" step for a first Google sign-in. */
export function GoogleSignIn({ driver, onSignedIn }: { driver: PatientDriver; onSignedIn: (u: UserProfile) => void }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [newcomer, setNewcomerOnly] = useState<GoogleNewcomer | null>(null);
  // An older account with this Google email was closed: offer "Welcome back" first (round 24).
  const [closed, setClosed] = useState<ClosedAccount | null>(null);
  const setNewcomer = (w: GoogleNewcomer | null) => {
    setNewcomerOnly(w);
    setClosed(null);
    if (w?.uid) findClosed(driver, w.uid).then((c) => setClosed(c && !saidNoThanks(c) ? c : null), () => undefined);
  };

  // Back from Google's page (home-screen app), or a Google sign-up that was left half done.
  useEffect(() => {
    let live = true;
    driver.googleWaiting?.().then(
      (w) => { if (live && w) setNewcomer(w); },
      (e) => { if (live) setMessage(googleProblem(e)); },
    );
    return () => { live = false; };
  }, [driver]);

  if (!driver.signInWithGoogle) return null;

  const start = async () => {
    setBusy(true);
    setMessage("");
    try {
      const u = await driver.signInWithGoogle!();
      if (u) { window.scrollTo(0, 0); onSignedIn(u); }
      else setNewcomer((await driver.googleWaiting?.()) ?? { uid: "", name: "", email: "" });
    } catch (e) {
      setMessage(googleProblem(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="stack auth-form">
      <Muted>or</Muted>
      <button type="button" className="btn-outline btn-wide google-btn" disabled={busy} onClick={() => void start()}>
        <GoogleG />
        {busy ? "Opening Google…" : "Continue with Google"}
      </button>
      <Muted>Use your Google account. No password to remember.</Muted>
      {message && <p className="auth-msg" role="status">{message}</p>}
      {newcomer && closed && (
        <WelcomeBack driver={driver} closed={closed} newcomer={newcomer} onSignedIn={onSignedIn} onFresh={() => setClosed(null)}
          onCancel={() => { setNewcomer(null); void driver.cancelGoogle?.(); }} />
      )}
      {newcomer && !closed && (
        <AboutYou driver={driver} newcomer={newcomer} onSignedIn={onSignedIn}
          onCancel={() => { setNewcomer(null); void driver.cancelGoogle?.(); }} />
      )}
    </div>
  );
}

function AboutYou({ driver, newcomer, onSignedIn, onCancel }: {
  driver: PatientDriver; newcomer: GoogleNewcomer; onSignedIn: (u: UserProfile) => void; onCancel: () => void;
}) {
  const [name, setName] = useState(newcomer.name);
  const [mobile, setMobile] = useState("");
  const [hospitalId, setHospitalId] = useState("");
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const ready = consent && !!name.trim() && !mobileProblem(mobile);

  const save = async () => {
    if (!ready || !driver.completeGoogleProfile) return;
    setBusy(true);
    setMessage("");
    try {
      const { id: _i, accountId: _a, createdAt: _c, ...person } =
        emptyPerson({ name: name.trim(), mobile: mobile10(mobile), hospitalId: hospitalId.trim(), relation: "SELF", age: 0 });
      const u = await driver.completeGoogleProfile(person);
      acceptPrivacy(driver, u.uid); // they ticked "I have read the privacy note and I agree"
      window.scrollTo(0, 0);
      onSignedIn(u);
    } catch (e) {
      setMessage(friendly(e));
      setBusy(false);
    }
  };

  return (
    <Sheet title="Almost there" onClose={onCancel}>
      <form className="stack" onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <Muted>
          You're signed in with Google{newcomer.email ? ` as ${newcomer.email}` : ""}. Tell us who you are so the department can find your visits and reports.
        </Muted>
        <Field label="Your name">
          <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" autoCapitalize="words" />
        </Field>
        <Field label="Mobile number">
          <input type="tel" inputMode="numeric" autoComplete="tel-national" placeholder="10 digits, e.g. 9845012345" value={mobile} onChange={(e) => setMobile(typedMobile(e.target.value))} />
          {badMobile(mobile) && <small className="warn-text">{mobileProblem(mobile)}</small>}
        </Field>
        <Field label="Hospital ID / UHID (if you have one)">
          <input value={hospitalId} onChange={(e) => setHospitalId(e.target.value)} autoCapitalize="characters" />
        </Field>
        <Muted>You can add the patient's other details, and family members, after this.</Muted>
        <PrivacyConsent checked={consent} onChange={setConsent} />
        <button className="btn btn-wide" disabled={busy || !ready}>{busy ? "Setting up…" : "Get started"}</button>
        <button type="button" className="btn-text" disabled={busy} onClick={onCancel}>Not now</button>
        {message && <p className="auth-msg" role="status">{message}</p>}
      </form>
    </Sheet>
  );
}
