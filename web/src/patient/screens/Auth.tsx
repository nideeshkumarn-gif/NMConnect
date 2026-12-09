import { useState } from "react";
import type { UserProfile } from "../../model";
import type { PatientDriver } from "../driver";
import { emptyPerson, PersonFields, personFormHint, usePersonForm } from "../PersonForm";
import { friendly } from "../store";
import { Card, CareIllustration, Field, Muted, Sheet } from "../ui";

export function AuthScreen({ driver, onSignedIn }: { driver: PatientDriver; onSignedIn: (u: UserProfile) => void }) {
  const [registering, setRegistering] = useState(false);
  const [email, setEmail] = useState(driver.isDemo ? "patient@demo" : "");
  const [password, setPassword] = useState("");
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [reset, setReset] = useState(false);
  const form = usePersonForm(emptyPerson());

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
          ? "A few details help us plan your care. They stay with our care team."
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
          if (consent && form.valid && email.trim() && password.length >= 6) {
            const { id: _i, accountId: _a, createdAt: _c, ...person } = form.build();
            void go(() => driver.register(email, password, person));
          }
        } else if (email.trim()) void go(() => driver.signIn(email, password));
      }}>
        {registering && (
          <>
            <h2 className="section-title">Patient details</h2>
            <PersonFields f={form} />
            <Muted>You can add family members (spouse, parents, children) after signing in, all under this one login.</Muted>
            <h2 className="section-title">Your login</h2>
          </>
        )}
        <Field label="Email">
          <input type="email" inputMode="email" autoComplete="email" autoCapitalize="none" value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <Field label={registering ? "Choose a password (6+ characters)" : "Password"}>
          <input type="password" autoComplete={registering ? "new-password" : "current-password"} value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        {registering ? (
          <>
            <label className="check">
              <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
              <span>I'm happy for the care team to keep my appointments, reports and documents here, only to look after me.</span>
            </label>
            <button className="btn btn-wide" disabled={busy || !consent || !form.valid || !email.trim() || password.length < 6}>
              {busy ? "Creating your account…" : "Create my account"}
            </button>
            {!form.valid && <Muted>{personFormHint(form.military)}</Muted>}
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
