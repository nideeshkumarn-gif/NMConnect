import { useEffect, useState } from "react";
import { badMobile, mobile10, mobileProblem, typedMobile } from "../../mobile";
import type { UserProfile } from "../../model";
import type { GoogleNewcomer, PatientDriver } from "../driver";
import { emptyPerson } from "../PersonForm";
import { friendly } from "../store";
import { Field, Muted, Sheet } from "../ui";
import { acceptPrivacy } from "../privacy";
import { PrivacyConsent } from "./Privacy";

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

/** "Continue with Google" under the email sign-in, and the short "about you" step for a first Google sign-in. */
export function GoogleSignIn({ driver, onSignedIn }: { driver: PatientDriver; onSignedIn: (u: UserProfile) => void }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [newcomer, setNewcomer] = useState<GoogleNewcomer | null>(null);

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
      else setNewcomer((await driver.googleWaiting?.()) ?? { name: "", email: "" });
    } catch (e) {
      setMessage(googleProblem(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="stack auth-form">
      <Muted>or</Muted>
      <button type="button" className="btn-outline btn-wide" disabled={busy} onClick={() => void start()}>
        {busy ? "Opening Google…" : "Continue with Google"}
      </button>
      <Muted>Use your Google account. No password to remember.</Muted>
      {message && <p className="auth-msg" role="status">{message}</p>}
      {newcomer && (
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
