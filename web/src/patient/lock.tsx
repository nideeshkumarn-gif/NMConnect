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

export const removePin = (uid: string) => { localStorage.removeItem(key(uid)); removeFaceId(uid); };

// ---- Face ID / Touch ID: an extra way to open the lock, on top of the PIN (which stays as the fallback). ----
// The iPhone checks the face or fingerprint itself (WebAuthn, "platform authenticator"); NMConnect only keeps the id
// of the key the iPhone made, on this phone, and asks the iPhone to check the person again when the app opens.
const bioKey = (uid: string) => `nmp.lock.bio.${uid}`;
const b64url = (b: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const fromB64url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const randomBytes = (n: number) => crypto.getRandomValues(new Uint8Array(n));

export const hasFaceId = (uid: string) => !!localStorage.getItem(bioKey(uid));
export const removeFaceId = (uid: string) => localStorage.removeItem(bioKey(uid));

/** True on an iPhone (or other device) that can check its owner's face or fingerprint for a web page. */
export async function faceIdAvailable(): Promise<boolean> {
  try {
    return typeof PublicKeyCredential !== "undefined" &&
      (await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable());
  } catch { return false; }
}

/** Asks the iPhone for Face ID / Touch ID once, and remembers the key it made. Must be called from a tap. */
export async function turnOnFaceId(uid: string, label: string): Promise<boolean> {
  const cred = (await navigator.credentials.create({
    publicKey: {
      challenge: randomBytes(32),
      rp: { name: "NMConnect" },
      user: { id: randomBytes(16), name: `NMConnect app lock (${label})`, displayName: `NMConnect app lock (${label})` },
      pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }],
      authenticatorSelection: { authenticatorAttachment: "platform", userVerification: "required", residentKey: "discouraged" },
      attestation: "none",
      timeout: 60_000,
    },
  })) as PublicKeyCredential | null;
  if (!cred) return false;
  localStorage.setItem(bioKey(uid), b64url(cred.rawId));
  return true;
}

/** Face ID / Touch ID check for the lock screen. True only when the iPhone confirmed it was its owner. */
export async function checkFaceId(uid: string): Promise<boolean> {
  const id = localStorage.getItem(bioKey(uid));
  if (!id) return false;
  const res = (await navigator.credentials.get({
    publicKey: {
      challenge: randomBytes(32),
      allowCredentials: [{ type: "public-key", id: fromB64url(id) }],
      userVerification: "required",
      timeout: 60_000,
    },
  })) as PublicKeyCredential | null;
  const data = (res?.response as AuthenticatorAssertionResponse | undefined)?.authenticatorData;
  // Byte 32 holds the flags; 0x04 = "user verified" (face or fingerprint, or the phone's passcode).
  return !!data && data.byteLength > 32 && (new Uint8Array(data)[32] & 0x04) !== 0;
}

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

  const bio = hasFaceId(uid);
  const faceId = async () => {
    setMsg("");
    try {
      if (await checkFaceId(uid)) return onUnlock();
      setMsg("That didn't work. Please try again, or use your PIN.");
    } catch {
      setMsg("Face ID / Touch ID didn't open it. Please use your PIN.");
    }
  };

  return (
    <main className="auth">
      <CareIllustration size={104} />
      <form onSubmit={submit} style={{ width: "100%" }}>
        <Card>
          <Title>NMConnect is locked</Title>
          <Muted>{bio ? "Use Face ID / Touch ID, or enter your PIN, to see your visits and reports." : "Enter your PIN to see your visits and reports."}</Muted>
          {bio && <button type="button" className="btn btn-wide" onClick={() => void faceId()}>Unlock with Face ID / Touch ID</button>}
          <Field label="PIN">
            <input type="password" inputMode="numeric" autoComplete="off" autoFocus maxLength={6} value={pin}
              onChange={(e) => setPinText(e.target.value.replace(/\D/g, ""))} aria-label="PIN" />
          </Field>
          {msg && <Muted>{msg}</Muted>}
          <button className={bio ? "btn-outline btn-wide" : "btn btn-wide"} disabled={busy || !pinOk(pin)}>Unlock with PIN</button>
          <button type="button" className="btn-text" onClick={() => { removePin(uid); onForgot(); }}>Forgot your PIN? Sign in again</button>
        </Card>
      </form>
    </main>
  );
}
