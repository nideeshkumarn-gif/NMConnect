import { useEffect, useState } from "react";
import { Card, CareIllustration, Field, Muted, Title } from "./ui";

/**
 * Optional app lock for the iPhone app: a PIN kept only on this phone (salted, hashed), asked when NMConnect
 * opens and after a minute away. Like the Android app's lock. Forgetting the PIN means signing in again.
 */
const AWAY_MS = 60_000;
const MAX_TRIES = 5;
const key = (uid: string) => `nmp.lock.${uid}`;
type Saved = { salt: string; hash: string };

const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");

async function hashPin(pin: string, salt: string) {
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: new TextEncoder().encode(salt), iterations: 150_000 }, base, 256,
  );
  return hex(bits);
}

function saved(uid: string): Saved | null {
  try { return JSON.parse(localStorage.getItem(key(uid)) ?? "null"); } catch { return null; }
}

export const hasPin = (uid: string) => saved(uid) !== null;

export async function setPin(uid: string, pin: string) {
  const salt = hex(crypto.getRandomValues(new Uint8Array(16)).buffer);
  localStorage.setItem(key(uid), JSON.stringify({ salt, hash: await hashPin(pin, salt) }));
  unlockedFor = uid; // the person setting it is already in
}

export const removePin = (uid: string) => localStorage.removeItem(key(uid));

async function pinMatches(uid: string, pin: string) {
  const s = saved(uid);
  return !!s && (await hashPin(pin, s.salt)) === s.hash;
}

export const pinOk = (pin: string) => /^\d{4,6}$/.test(pin);

/** Which account has been unlocked since the app opened (or since it came back after a minute away). */
let unlockedFor: string | null = null;

/** A fresh sign-in with the password counts as unlocked. */
export const markUnlocked = (uid: string) => { unlockedFor = uid; };

/** Locked when the app opens, and again after it has been away for a minute. Worked out while rendering, so nothing flashes. */
export function useAppLock(uid: string | undefined) {
  const [, rerender] = useState(0);
  useEffect(() => {
    if (!uid) return;
    let hiddenAt = 0;
    const onVis = () => {
      if (document.visibilityState === "hidden") hiddenAt = Date.now();
      else if (hiddenAt && Date.now() - hiddenAt > AWAY_MS && hasPin(uid)) { unlockedFor = null; rerender((n) => n + 1); }
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [uid]);
  const locked = !!uid && hasPin(uid) && unlockedFor !== uid;
  return { locked, unlock: () => { unlockedFor = uid ?? null; rerender((n) => n + 1); } };
}

export function LockScreen({ uid, onUnlock, onForgot }: { uid: string; onUnlock: () => void; onForgot: () => void }) {
  const [pin, setPinText] = useState("");
  const [tries, setTries] = useState(0);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const ok = await pinMatches(uid, pin);
    setBusy(false);
    if (ok) return onUnlock();
    const n = tries + 1;
    setTries(n);
    setPinText("");
    if (n >= MAX_TRIES) { removePin(uid); onForgot(); return; }
    setMsg(`That PIN didn't match. ${MAX_TRIES - n} ${MAX_TRIES - n === 1 ? "try" : "tries"} left before you'll need to sign in again.`);
  };

  return (
    <main className="auth">
      <CareIllustration size={104} />
      <form onSubmit={submit} style={{ width: "100%" }}>
        <Card>
          <Title>NMConnect is locked</Title>
          <Muted>Enter your PIN to see your visits and reports.</Muted>
          <Field label="PIN">
            <input type="password" inputMode="numeric" autoComplete="off" autoFocus maxLength={6} value={pin}
              onChange={(e) => setPinText(e.target.value.replace(/\D/g, ""))} aria-label="PIN" />
          </Field>
          {msg && <Muted>{msg}</Muted>}
          <button className="btn btn-wide" disabled={busy || !pinOk(pin)}>Unlock</button>
          <button type="button" className="btn-text" onClick={() => { removePin(uid); onForgot(); }}>Forgot your PIN? Sign in again</button>
        </Card>
      </form>
    </main>
  );
}
