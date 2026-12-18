import type { Collection, Row } from "./backend";

/**
 * Closing and restoring a patient's app account (round 24). Shared by the patient web app and its tests; the
 * Android app does the same in FirebaseRepository.kt.
 *
 * Closing: the patient's login is removed, but nothing they or the staff added is deleted. The department keeps
 * the patient and every record, and the staff lists show "App account closed". When the login had an email
 * address, closedAccounts/{email} remembers the old login so the same email or Google account can bring the
 * records back later. Phone-number logins have no email, so their records can't be brought back by the patient
 * (staff can still link them on the dashboard).
 *
 * Restoring: optional. A later login whose verified email matches claims closedAccounts/{email} (once), notes
 * the old login on users/{uid}.restoredFrom, then moves each record over to itself. firestore.rules checks the
 * email on the sign-in token and that it is verified (Google accounts always are).
 */

/** Records that belong to the patient's login through patientId. */
export const RESTORE_BY_PATIENT = [
  "appointments", "reports", "followUpRequests", "changeRequests", "documents", "therapyPlans", "consults", "enquiries", "files",
] as const satisfies readonly Collection[];

export type ClosedAccount = {
  email: string;
  uid: string;
  name: string;
  closedAt: number;
  restoredTo: string;
  restoredAt: number;
  reactivatedAt: number;
  reactivatedByName: string;
};

/** closedAccounts is keyed by the email in lower case, with no spaces. */
export const closedKey = (email: string) => email.trim().toLowerCase();

export function toClosed(r: Row | null): ClosedAccount | null {
  if (!r) return null;
  return {
    email: String(r.email ?? r.id), uid: String(r.uid ?? ""), name: String(r.name ?? ""), closedAt: Number(r.closedAt ?? 0),
    restoredTo: String(r.restoredTo ?? ""), restoredAt: Number(r.restoredAt ?? 0),
    reactivatedAt: Number(r.reactivatedAt ?? 0), reactivatedByName: String(r.reactivatedByName ?? ""),
  };
}

/**
 * Should the app offer "Bring back my earlier details" to this login? Yes when an older, different login with
 * the same email was closed and nobody has brought it back yet, or this login started bringing it back and
 * didn't finish (restoreDoneAt is set on users/{uid} at the end).
 */
export function canRestore(c: ClosedAccount | null, uid: string, restoreDoneAt = 0): c is ClosedAccount {
  if (!c || !c.uid || c.uid === uid) return false;
  return c.restoredTo === "" || (c.restoredTo === uid && !restoreDoneAt);
}

/** The storage calls closing and restoring need (both the patient driver and the demo driver have them). */
export interface AccountStore {
  get(col: Collection, id: string): Promise<Row | null>;
  set(col: Collection, id: string | null, data: Record<string, unknown>): Promise<string>;
  update(col: Collection, id: string, patch: Record<string, unknown>): Promise<void>;
  remove(col: Collection, id: string): Promise<void>;
  query(col: Collection, field: string, value: string): Promise<Row[]>;
}

type Me = { uid: string; email: string; name: string };

/**
 * Marks the account closed (before the login itself is removed). Returns what to undo if removing the login fails.
 */
export async function markClosed(s: AccountStore, me: Me, now = Date.now()): Promise<() => Promise<void>> {
  const email = closedKey(me.email);
  // Profiles folded into another one (mergedInto) are hidden and stay as they are.
  const people = (await s.query("people", "accountId", me.uid)).filter((p) => !p.mergedInto);
  if (email) {
    await s.set("closedAccounts", email, {
      uid: me.uid, email, name: me.name, closedAt: now, restoredTo: "", restoredAt: 0, reactivatedAt: 0, reactivatedBy: "", reactivatedByName: "",
    });
  }
  for (const p of people) await s.update("people", p.id, { accountClosedAt: now, accountEmail: email });
  await s.update("users", me.uid, { closedAt: now });
  return async () => {
    if (email) await s.remove("closedAccounts", email).catch(() => undefined);
    for (const p of people) await s.update("people", p.id, { accountClosedAt: 0 }).catch(() => undefined);
    await s.update("users", me.uid, { closedAt: 0 }).catch(() => undefined);
  };
}

export type RestoreResult = { records: number; profiles: number; folded: number };

/**
 * Brings the closed account's records over to this login. `newUser` is the users/{uid} record to create when
 * this login has none yet (a Google sign-up choosing to restore before "Almost there"); otherwise the existing
 * record is updated. Safe to run again if it stopped half way.
 */
export async function restoreAccount(s: AccountStore, me: { uid: string }, c: ClosedAccount, newUser: Record<string, unknown> | null, now = Date.now()): Promise<RestoreResult> {
  if (!canRestore(c, me.uid)) throw new Error("These details were already brought back to another login.");
  // 1. Claim it (once). 2. Note where the records come from, which lets this login read and move them.
  if (c.restoredTo !== me.uid) await s.update("closedAccounts", closedKey(c.email), { restoredTo: me.uid, restoredAt: now });
  if (newUser) await s.set("users", me.uid, { ...newUser, restoredFrom: c.uid });
  else await s.update("users", me.uid, { restoredFrom: c.uid });

  let records = 0;
  for (const col of RESTORE_BY_PATIENT) {
    for (const r of await s.query(col, "patientId", c.uid)) {
      await s.update(col, r.id, { patientId: me.uid });
      records++;
    }
  }
  for (const n of await s.query("notifications", "userId", c.uid)) {
    await s.update("notifications", n.id, { userId: me.uid });
    records++;
  }
  const old = await s.query("people", "accountId", c.uid);
  for (const p of old) await s.update("people", p.id, { accountId: me.uid, accountClosedAt: 0, restoredAt: now });

  // The fresh sign-up made its own "self" profile. Fold it into the old one, so the patient isn't listed twice,
  // but only while nothing was booked under it yet (those visits would then be hidden under the old profile).
  let folded = 0;
  const oldIds = new Set(old.map((p) => p.id));
  const target = old.find((p) => p.relation === "SELF" && !p.mergedInto) ?? null;
  if (target) {
    const mine = await s.query("people", "accountId", me.uid);
    const visits = await s.query("appointments", "patientId", me.uid);
    for (const p of mine) {
      const fresh = !oldIds.has(p.id) && !p.mergedInto && p.relation === "SELF" && Number(p.createdAt ?? 0) >= c.closedAt;
      if (fresh && !visits.some((a) => a.personId === p.id)) {
        await s.update("people", p.id, { mergedInto: target.id, mergedAt: now });
        folded++;
      }
    }
  }
  await s.update("users", me.uid, { restoreDoneAt: now });
  return { records, profiles: old.length, folded };
}

/** The old profile to take the name and mobile from, when restoring before "Almost there". */
export async function oldSelf(s: AccountStore, c: ClosedAccount): Promise<Row | null> {
  const old = await s.query("people", "accountId", c.uid).catch(() => [] as Row[]);
  return old.find((p) => p.relation === "SELF" && !p.mergedInto) ?? old.find((p) => !p.mergedInto) ?? null;
}

// ---------- Staff side ----------

export const PATIENT_ANDROID = "https://github.com/nideeshkumarn-gif/NMConnect/releases/latest/download/NMConnect.apk";
export const PATIENT_IPHONE = "https://nmconnect-a2726.web.app/patient/";

/** The email staff send after Reactivate (from their own mail app; the app never sends it). Same words as the Android staff app. */
export function reactivationMail(name: string, email: string) {
  const subject = "NMConnect: your app account can be used again";
  const body = [
    `Dear ${name.trim() || "patient"},`,
    "",
    "As you asked, you can use the NMConnect app from the Department of Nuclear Medicine, Command Hospital (Eastern Command), Kolkata again.",
    "",
    `Android phone: ${PATIENT_ANDROID}`,
    "(open the file to install; allow \"install from this source\" if asked)",
    "",
    `iPhone: ${PATIENT_IPHONE}`,
    "(open in Safari, tap Share, then \"Add to Home Screen\")",
    "",
    `Sign in with the same email or Google account as before${email ? ` (${email})` : ""}. The app will then offer to bring back your earlier details. It's your choice: you can also start fresh.`,
    "",
    "Department of Nuclear Medicine",
  ].join("\n");
  return { to: email, subject, body, href: `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}` };
}
