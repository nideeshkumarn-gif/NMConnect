import { useEffect, useState } from "react";
import { canRestore, closedKey, markClosed, restoreAccount, toClosed, type ClosedAccount } from "../../accountClose";
import { stamp } from "../../auditLog";
import type { UserProfile } from "../../model";
import { mobile10 } from "../../mobile";
import type { PatientDriver } from "../driver";
import { friendly, useApp } from "../store";
import { Card, Muted, Sheet, SoftIcon, Title } from "../ui";
import { PrivacyConsent } from "./Privacy";
import { acceptPrivacy } from "../privacy";

const day = (ms: number) => stamp(ms).split(",")[0];
const noThanksKey = (oldUid: string) => `nmp.restoreNo.${oldUid}`;
export const saidNoThanks = (c: ClosedAccount) => localStorage.getItem(noThanksKey(c.uid)) === "1";
export const sayNoThanks = (c: ClosedAccount) => localStorage.setItem(noThanksKey(c.uid), "1");

/** The closed account this login could bring back, if any (needs a login with an email). */
export async function findClosed(driver: PatientDriver, uid: string): Promise<ClosedAccount | null> {
  const login = driver.loginEmail();
  if (!login) return null;
  const c = toClosed(await driver.get("closedAccounts", closedKey(login.email)).catch(() => null));
  const me = uid ? await driver.get("users", uid).catch(() => null) : null;
  return canRestore(c, uid, Number(me?.restoreDoneAt ?? 0)) ? c : null;
}

/** After a restore, the users record takes the name, mobile and hospital ID from the brought-back "self" profile. */
async function profileFromSelf(driver: PatientDriver, uid: string, base: UserProfile): Promise<UserProfile> {
  const mine = await driver.query("people", "accountId", uid).catch(() => []);
  const self = mine.find((p) => p.relation === "SELF" && !p.mergedInto) ?? mine.find((p) => !p.mergedInto);
  if (!self) return base;
  const u = { ...base, name: String(self.name || base.name), phone: mobile10(String(self.mobile ?? "")), hospitalId: String(self.hospitalId ?? "") };
  await driver.update("users", uid, { name: u.name, phone: u.phone, hospitalId: u.hospitalId }).catch(() => undefined);
  return u;
}

const counted = (n: number) => (n === 1 ? "1 record" : `${n} records`);

/** More → Delete my app account. */
export function CloseAccountScreen() {
  const { driver, user, people } = useApp();
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const login = driver.loginEmail();

  const close = async () => {
    setBusy(true);
    setMessage("");
    let undo: (() => Promise<void>) | null = null;
    try {
      undo = await markClosed(driver, { uid: user.uid, email: login?.email ?? "", name: user.name });
      await driver.deleteLogin();
      await driver.signOut(); // wipes this phone's copy and starts afresh
    } catch (e) {
      await undo?.();
      const m = e instanceof Error ? e.message : String(e);
      setMessage(/requires-recent-login/.test(m)
        ? "For your safety, please sign out, sign in again, and then delete your account straight away."
        : friendly(e));
      setBusy(false);
    }
  };

  return (
    <div className="screen">
      <Card>
        <Title>Delete my app account</Title>
        <p>Your NMConnect login will be removed from this app and every phone you used it on.</p>
        <p>
          The department keeps your details{people.length > 1 ? " and your family members' details" : ""}, visits and reports, because they are
          hospital records. Your care doesn't change.
        </p>
        {login
          ? <p>If you come back later and sign in with {login.email} again, the app will offer to bring back your earlier details. It's your choice.</p>
          : <p>You signed in with your mobile number, so the app can't bring your earlier details back by itself later. The department can still help.</p>}
        <p>If you'd like to use the app again, ask the department to reactivate your account, or just sign up again.</p>
      </Card>
      {!sure
        ? <button className="btn-outline btn-wide" onClick={() => setSure(true)}>Continue</button>
        : (
          <Card>
            <Title>Are you sure?</Title>
            <Muted>This signs you out and removes your login. It can't be undone from the app.</Muted>
            <button className="btn btn-wide btn-danger" disabled={busy} onClick={() => void close()}>{busy ? "Deleting…" : "Delete my app account"}</button>
            <button className="btn-text" disabled={busy} onClick={() => setSure(false)}>Keep my account</button>
          </Card>
        )}
      {message && <p className="auth-msg" role="status">{message}</p>}
    </div>
  );
}

/** Home: "Bring back your earlier details?" when this email closed an older account. Optional, with "No thanks". */
export function RestoreCard() {
  const { driver, user, toast } = useApp();
  const [closed, setClosed] = useState<ClosedAccount | null>(null);
  const [step, setStep] = useState<"offer" | "confirm-email" | "sent">("offer");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let live = true;
    findClosed(driver, user.uid).then((c) => live && setClosed(c && !saidNoThanks(c) ? c : null), () => undefined);
    return () => { live = false; };
  }, [driver, user.uid]);
  if (!closed) return null;

  const login = driver.loginEmail();
  const bringBack = async () => {
    setBusy(true);
    setMessage("");
    try {
      if (!login?.verified && !(await driver.emailConfirmed())) {
        setStep("confirm-email");
        setBusy(false);
        return;
      }
      const r = await restoreAccount(driver, user, closed, null);
      toast(r.records ? `Your earlier details are back (${counted(r.records)}).` : "Your earlier details are back.");
      setClosed(null);
    } catch (e) {
      setMessage(friendly(e));
      setBusy(false);
    }
  };

  return (
    <Card>
      <div className="with-icon">
        <SoftIcon name="people" tone="sage" />
        <div className="stack-sm">
          <Title>Bring back your earlier details?</Title>
          <Muted>
            You used NMConnect before with {closed.email} and closed that account on {day(closed.closedAt)}. You can bring its visits, reports and
            messages to this login. It's up to you.
          </Muted>
          {step === "confirm-email" && <Muted>First, please confirm that {closed.email} is yours. We'll email you a link.</Muted>}
          {step === "sent" && <Muted>We've sent the link to {closed.email}. Open it, then come back and tap Bring them back.</Muted>}
          <div className="row">
            {step === "confirm-email"
              ? <button className="btn" disabled={busy} onClick={async () => { await driver.sendEmailCheck().then(() => setStep("sent"), (e) => setMessage(friendly(e))); }}>Email me the link</button>
              : <button className="btn" disabled={busy} onClick={() => void bringBack()}>{busy ? "Bringing them back…" : "Bring them back"}</button>}
            <button className="btn-text" disabled={busy} onClick={() => { sayNoThanks(closed); setClosed(null); }}>No thanks</button>
          </div>
          {message && <p className="auth-msg" role="status">{message}</p>}
        </div>
      </div>
    </Card>
  );
}

/**
 * First Google sign-in with an email that closed an older account: "Welcome back". Bringing the details back
 * makes the profile from the old one (no "Almost there"); Start fresh goes on to "Almost there".
 */
export function WelcomeBack({ driver, closed, newcomer, onSignedIn, onFresh, onCancel }: {
  driver: PatientDriver; closed: ClosedAccount; newcomer: { uid: string; name: string; email: string };
  onSignedIn: (u: UserProfile) => void; onFresh: () => void; onCancel: () => void;
}) {
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const bringBack = async () => {
    if (!consent) return;
    setBusy(true);
    setMessage("");
    try {
      const base: UserProfile = { uid: newcomer.uid, name: closed.name || newcomer.name, email: newcomer.email, phone: "", role: "PATIENT", hospitalId: "" };
      await restoreAccount(driver, { uid: newcomer.uid }, closed, { ...base });
      const u = await profileFromSelf(driver, newcomer.uid, base);
      acceptPrivacy(driver, u.uid);
      window.scrollTo(0, 0);
      onSignedIn(u);
    } catch (e) {
      setMessage(friendly(e));
      setBusy(false);
    }
  };

  return (
    <Sheet title="Welcome back" onClose={onCancel}>
      <div className="stack">
        <Muted>
          You used NMConnect before with {closed.email} and closed that account on {day(closed.closedAt)}. Would you like your earlier visits, reports
          and messages back? It's your choice.
        </Muted>
        <PrivacyConsent checked={consent} onChange={setConsent} />
        <button className="btn btn-wide" disabled={busy || !consent} onClick={() => void bringBack()}>{busy ? "Bringing them back…" : "Bring back my earlier details"}</button>
        <button type="button" className="btn-outline btn-wide" disabled={busy} onClick={() => { sayNoThanks(closed); onFresh(); }}>Start fresh</button>
        {message && <p className="auth-msg" role="status">{message}</p>}
      </div>
    </Sheet>
  );
}
