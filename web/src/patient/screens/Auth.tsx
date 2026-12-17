import { useState } from "react";
import { badMobile, mobile10, mobileProblem, typedMobile } from "../../mobile";
import type { UserProfile } from "../../model";
import type { PatientDriver } from "../driver";
import { emptyPerson } from "../PersonForm";
import { typedName } from "../../names";
import { friendly } from "../store";
import { passwordHint } from "../../password";
import { Card, CareIllustration, Field, Muted, Sheet } from "../ui";
import { acceptPrivacy } from "../privacy";
import { PrivacyConsent } from "./Privacy";
import { GoogleSignIn } from "./GoogleSignIn";

export function AuthScreen({ driver, onSignedIn }: { driver: PatientDriver; onSignedIn: (u: UserProfile) => void }) {
  const [registering, setRegistering] = useState(false);
  const [email, setEmail] = useState(driver.isDemo ? "patient@demo" : "");
  const [password, setPassword] = useState("");
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [reset, setReset] = useState(false);
  const [name, setName] = useState("");
  const [mobile, setMobile] = useState("");
  const [tried, setTried] = useState(false);
  const mobileOk = !mobileProblem(mobile);
  const canCreate = consent && !!name.trim() && mobileOk && !!email.trim() && !passwordHint(password, email);
  const pwHint = registering && password ? passwordHint(password, email) : "";

  const go = async (job: () => Promise<UserProfile | void>, done?: string) => {
    setBusy(true);
    setMessage("");
    try {
      const u = await job();
      if (u) { window.scrollTo(0, 0); onSignedIn(u); }
      if (done) setMessage(done);
    } catch (e) {
      setMessage(friendly(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="auth">
      <CareIllustration size={124} />
      <h1>{registering ? "Lovely to meet you" : "Welcome, we're glad you're here"}</h1>
      <p className="lead">
        {registering
          ? "Just a few details to start. They stay with our care team."
          : "Your Nuclear Medicine care team, right in your pocket. Appointments, reports and answers, all in one gentle place."}
      </p>

      {driver.isDemo && (
        <Card highlight>
          <b>Just trying it out?</b>
          <Muted>Sample data only, kept in this browser. Sign in as patient@demo with any password, or create a new account. Do not enter real patient details.</Muted>
        </Card>
      )}

      <form className="stack auth-form" onSubmit={(e) => {
        e.preventDefault();
        if (registering) {
          setTried(true);
          if (canCreate) {
            // Simple sign-up (round 6): only name and mobile now; the patient completes the details after signing in.
            const { id: _i, accountId: _a, createdAt: _c, ...person } = emptyPerson({ name: name.trim(), mobile: mobile10(mobile), relation: "SELF", age: 0 });
            void go(async () => {
              const u = await driver.register(email, password, person);
              acceptPrivacy(driver, u.uid); // they ticked "I have read the privacy note and I agree"
              return u;
            });
          }
        } else if (email.trim()) void go(() => driver.signIn(email.trim(), password));
      }}>
        {registering && (
          <>
            <Field label="Your name">
              <input className={tried && !name.trim() ? "missing" : undefined} value={name} autoCapitalize="words" onChange={(e) => setName(typedName(e))} autoComplete="name" />
            </Field>
            <Field label="Mobile number">
              <input className={badMobile(mobile) || (tried && !mobileOk) ? "missing" : undefined} type="tel" inputMode="numeric" autoComplete="tel-national" placeholder="10 digits, e.g. 9845012345" value={mobile} onChange={(e) => setMobile(typedMobile(e.target.value))} />
              {(badMobile(mobile) || (tried && !mobileOk)) && <small className="warn-text">{mobileProblem(mobile)}</small>}
            </Field>
            <Muted>That's all for now. You can add the patient's details, and family members, after signing in.</Muted>
          </>
        )}
        <Field label="Email">
          <input className={registering && tried && !email.trim() ? "missing" : undefined} type="email" name="email" id="email" inputMode="email" autoComplete={registering ? "email" : "username email"} autoCapitalize="none" spellCheck={false} value={email} onChange={(e) => setEmail(e.target.value)} onInput={(e) => setEmail((e.target as HTMLInputElement).value)} />
        </Field>
        <Field label={registering ? "Choose a password (8+ characters, letters and a number)" : "Password"}>
          <input className={registering && tried && !!passwordHint(password, email) ? "missing" : undefined} type="password" name="password" id="password" onInput={(e) => setPassword((e.target as HTMLInputElement).value)} autoComplete={registering ? "new-password" : "current-password"} value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        {pwHint && <Muted>{pwHint}</Muted>}
        {registering ? (
          <>
            <PrivacyConsent checked={consent} onChange={setConsent} />
            <button className="btn btn-wide" disabled={busy}>
              {busy ? "Creating your account…" : "Create my account"}
            </button>
            {tried && !canCreate && (
              <p className="warn-text">
                {!name.trim() || !mobileOk || !email.trim() || passwordHint(password, email) ? "Please fill in the boxes marked in red." : ""}
                {!consent ? " Please read the privacy note and tick the box to agree." : ""}
              </p>
            )}
            <button type="button" className="btn-text" onClick={() => { setRegistering(false); setMessage(""); }}>I already have an account</button>
          </>
        ) : (
          <>
            <button className="btn btn-wide" disabled={busy || !email.trim()}>{busy ? "Signing in…" : "Sign in"}</button>
            <div className="row center">
              <button type="button" className="btn-text" onClick={() => { setRegistering(true); setMessage(""); }}>New here? Create your account</button>
              <button type="button" className="btn-text" disabled={!email.trim()} onClick={() => setReset(true)}>Forgot password?</button>
            </div>
          </>
        )}
        {message && <p className="auth-msg" role="status">{message}</p>}
      </form>

      <GoogleSignIn driver={driver} onSignedIn={onSignedIn} />

      {reset && (
        <Sheet title="Reset your password" onClose={() => setReset(false)}>
          <p>We'll email a link to {email} so you can choose a new password.</p>
          <div className="row">
            <button className="btn" onClick={() => { setReset(false); void go(() => driver.sendPasswordReset(email), "We've sent you an email with a link to reset your password."); }}>Send link</button>
            <button className="btn-text" onClick={() => setReset(false)}>Cancel</button>
          </div>
        </Sheet>
      )}
    </main>
  );
}
