import { useState } from "react";
import type { Driver } from "../backend";
import { passwordHint } from "../password";
import { Muted } from "../ui";

/*
 * Change your own password. Shown on its own, before anything else, when an Admin made the account with a starting
 * password (users/{uid}.mustChangePassword), and in Settings for everyone.
 */

export function friendlyPasswordError(err: unknown): string {
  const code = (err as { code?: string }).code ?? "";
  if (code.includes("invalid-credential") || code.includes("wrong-password")) return "Your current password isn't right. Please try again.";
  if (code.includes("weak-password")) return "Please choose a longer password.";
  if (code.includes("too-many-requests")) return "Too many attempts. Please wait a few minutes and try again.";
  if (code.includes("requires-recent-login")) return "Please sign out and in again, then change your password.";
  if (code.includes("network")) return "No internet connection. Please check and try again.";
  return (err as Error).message || "Something went wrong.";
}

export function ChangePasswordForm({ driver, email, forced, onDone }: { driver: Driver; email: string; forced?: boolean; onDone?: () => void }) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  const hint = next ? passwordHint(next, email) : "";
  const same = next && next === current ? "Please choose a password different from the current one." : "";
  const mismatch = again && again !== next ? "The two new passwords don't match." : "";
  const ok = current && next && again && !hint && !same && !mismatch;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ok) return;
    setBusy(true); setError("");
    try {
      await driver.changePassword(current, next);
      setDone(true); setCurrent(""); setNext(""); setAgain("");
      onDone?.();
    } catch (err) { setError(friendlyPasswordError(err)); } finally { setBusy(false); }
  };

  const type = show ? "text" : "password";
  return (
    <form className="pw-form" onSubmit={submit} autoComplete="on">
      <input type="email" name="username" autoComplete="username" value={email} readOnly hidden />
      <label className="field"><span>{forced ? "Starting password (from your Admin)" : "Current password"}</span>
        <input type={type} name="current-password" autoComplete="current-password" value={current} onChange={(e) => { setCurrent(e.target.value); setDone(false); }} required />
      </label>
      <label className="field"><span>New password</span>
        <input type={type} name="new-password" autoComplete="new-password" value={next} onChange={(e) => { setNext(e.target.value); setDone(false); }} required />
      </label>
      <label className="field"><span>New password again</span>
        <input type={type} name="new-password-again" autoComplete="new-password" value={again} onChange={(e) => { setAgain(e.target.value); setDone(false); }} required />
      </label>
      <label className="check"><input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} /> Show passwords</label>
      {(hint || same || mismatch) && <div className="notice">{hint || same || mismatch}</div>}
      {!hint && !same && !mismatch && <Muted>At least 8 characters, with letters and at least one number. Keep it to yourself.</Muted>}
      {error && <div className="error">{error}</div>}
      {done && !forced && <div className="notice">Your password is changed. Use the new one next time you sign in.</div>}
      <div className="row">
        <button type="submit" disabled={busy || !ok}>{busy ? "Saving…" : forced ? "Save my new password" : "Change password"}</button>
      </div>
    </form>
  );
}

/** Full-page step after the first sign-in with a starting password. Nothing else opens until it is done. */
export function FirstPassword({ driver, name, email }: { driver: Driver; name: string; email: string }) {
  return (
    <div className="login-wrap">
      <div className="login">
        <h1>Welcome{name ? `, ${name.split(" ")[0]}` : ""}</h1>
        <Muted>
          Your Admin gave you a starting password. Please choose your own now, one only you know. You will use it to sign in
          to this dashboard and the NMConnect Staff app.
        </Muted>
        <ChangePasswordForm driver={driver} email={email} forced />
        <button type="button" className="btn-text" onClick={() => driver.signOut()}>Sign out</button>
      </div>
    </div>
  );
}
