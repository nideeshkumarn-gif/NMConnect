import type { PatientDriver } from "./driver";
import { PrivacyNote } from "./guides";

// Which version of the privacy note each patient accepted on this phone, so it is shown once to patients who
// had an account before it existed, and again whenever PrivacyNote.VERSION is raised. Also saved on the
// patient's own profile (users/{uid}.privacyNoteVersion / privacyAcceptedAt), like the Android app.
const key = (uid: string) => `nmp.privacy.${uid}`;

export function hasAcceptedPrivacy(uid: string) {
  try { return localStorage.getItem(key(uid)) === PrivacyNote.VERSION; } catch { return false; }
}

export function acceptPrivacy(driver: PatientDriver, uid: string) {
  try { localStorage.setItem(key(uid), PrivacyNote.VERSION); } catch { /* private mode: asked again next time */ }
  void driver.update("users", uid, { privacyNoteVersion: PrivacyNote.VERSION, privacyAcceptedAt: Date.now() }).catch(() => undefined);
}
