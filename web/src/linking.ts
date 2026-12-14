/**
 * Linking a patient added at reception (no app yet) to the app account they make later (round 16).
 *
 * Nothing is linked automatically. These helpers only suggest which app account is probably the same person,
 * so staff can check it with the patient (name, age, mobile on the patient's phone) and press Link.
 * Same rules in the Staff app are not needed: linking is done on the web dashboard.
 */
import type { Person, UserProfile } from "./model";
import { mobile10 } from "./mobile";

/** Last 10 digits of a mobile number, so "+91 90000 01101", "09000001101" and "9000001101" match. */
export const mobileKey = (m: string) => {
  const d = mobile10(m);
  return d.length === 10 ? d : "";
};

const words = (name: string) =>
  (name || "").toLowerCase().replace(/[^a-z\s]/g, " ").split(/\s+/)
    // Ranks and titles are often written on one record and not the other.
    .filter((w) => w.length > 1 && !TITLES.includes(w));
const TITLES = ["mr", "mrs", "ms", "dr", "smt", "shri", "sri", "retd", "late", "sep", "nk", "hav", "nb", "sub", "maj", "capt", "lt", "col", "gen", "brig", "cdr", "sgt"];

export type NameMatch = "same" | "similar" | "different";

/**
 * "same": same words in any order. "similar": same first name, or two words in common (e.g. a middle name on one
 * record only). Only the surname in common (a relative) is "different".
 */
export function nameMatch(a: string, b: string): NameMatch {
  const x = words(a), y = words(b);
  if (!x.length || !y.length) return "different";
  const xs = [...x].sort().join(" "), ys = [...y].sort().join(" ");
  if (xs === ys) return "same";
  const shared = x.filter((w) => y.includes(w)).length;
  return x[0] === y[0] || shared >= 2 ? "similar" : "different";
}

/** A reception record that has not been linked to any app account yet. */
export const isUnlinked = (p: Person) => !!p.id && !p.accountId && !p.mergedInto;
/** A reception record that was linked (it may be hidden because it was merged into an app profile). */
export const isLinked = (p: Person) => !!p.linkedAccountId;

export interface Account {
  uid: string;
  email: string;
  name: string;
  phone: string;
  /** The patient's own profiles in the app (self, spouse, parents…). Reception records are not included. */
  profiles: Person[];
}

/** App accounts (patients who signed up) with their profiles. */
export function appAccounts(people: Person[], users: UserProfile[]): Account[] {
  const byUid = new Map<string, Account>();
  for (const u of users) byUid.set(u.uid, { uid: u.uid, email: u.email, name: u.name, phone: u.phone, profiles: [] });
  for (const p of people) {
    if (!p.accountId || !p.id || p.mergedInto) continue;
    const acc = byUid.get(p.accountId) ?? { uid: p.accountId, email: "", name: p.name, phone: "", profiles: [] };
    acc.profiles.push(p);
    byUid.set(p.accountId, acc);
  }
  return [...byUid.values()];
}

export interface Candidate {
  account: Account;
  /** The app profile that is most likely the same person, or null (then add the record as a new family profile). */
  best: Person | null;
  /** Why it is suggested, for the staff to read. */
  reasons: string[];
  /** Things that don't match, shown in amber so staff ask the patient before linking. */
  warnings: string[];
  /** Mobile (or hospital ID) and name agree, and nothing clashes. */
  strong: boolean;
}

function bestProfile(rec: Person, profiles: Person[]): Person | null {
  const rank = (p: Person) => {
    const n = nameMatch(rec.name, p.name);
    return (n === "same" ? 4 : n === "similar" ? 2 : 0) + (rec.age && p.age && Math.abs(rec.age - p.age) <= 1 ? 1 : 0);
  };
  const sorted = [...profiles].sort((a, b) => rank(b) - rank(a));
  return sorted.length && rank(sorted[0]) >= 2 ? sorted[0] : null;
}

/** What differs between the reception record and the chosen app profile. */
export function differences(rec: Person, p: Person | null): string[] {
  if (!p) return [];
  const out: string[] = [];
  const n = nameMatch(rec.name, p.name);
  if (n !== "same") out.push(`Name differs: "${rec.name}" / "${p.name}"`);
  if (rec.age && p.age && Math.abs(rec.age - p.age) > 1) out.push(`Age differs: ${rec.age} / ${p.age}`);
  if (rec.sex !== "OTHER" && p.sex !== "OTHER" && rec.sex !== p.sex) out.push("Sex differs");
  if (rec.hospitalId && p.hospitalId && rec.hospitalId.trim().toLowerCase() !== p.hospitalId.trim().toLowerCase())
    out.push(`Hospital ID differs: ${rec.hospitalId} / ${p.hospitalId}`);
  return out;
}

/** App accounts that are probably the person on this reception record, best first. */
export function candidatesFor(rec: Person, accounts: Account[]): Candidate[] {
  const mob = mobileKey(rec.mobile);
  const hid = rec.hospitalId.trim().toLowerCase();
  const out: Candidate[] = [];
  for (const account of accounts) {
    const reasons: string[] = [];
    const mobiles = [account.phone, ...account.profiles.map((p) => p.mobile)].map(mobileKey).filter(Boolean);
    if (mob && mobiles.includes(mob)) reasons.push("Same mobile number");
    if (hid && account.profiles.some((p) => p.hospitalId.trim().toLowerCase() === hid)) reasons.push("Same hospital ID");
    if (!reasons.length) continue;
    const best = bestProfile(rec, account.profiles);
    if (best) reasons.push(nameMatch(rec.name, best.name) === "same" ? "Same name" : "Similar name");
    const warnings = best ? differences(rec, best) : [`No profile named "${rec.name}" in this app account (a relative sharing the mobile?)`];
    const strong = !!best && nameMatch(rec.name, best.name) === "same" && warnings.length === 0;
    out.push({ account, best, reasons, warnings, strong });
  }
  return out.sort((a, b) => Number(b.strong) - Number(a.strong) || b.reasons.length - a.reasons.length);
}

/** Reception records that have at least one likely app account, for the "Ready to link" list. */
export function linkSuggestions(people: Person[], users: UserProfile[]): { rec: Person; candidates: Candidate[] }[] {
  const accounts = appAccounts(people, users);
  return people
    .filter((p) => p.addedByStaff && isUnlinked(p))
    .map((rec) => ({ rec, candidates: candidatesFor(rec, accounts) }))
    .filter((x) => x.candidates.length > 0);
}

/** Staff search for an app account by email, mobile or name (when the mobile was written down wrong). */
export function searchAccounts(q: string, people: Person[], users: UserProfile[]): Account[] {
  const t = q.trim().toLowerCase();
  if (t.length < 3) return [];
  const mob = mobileKey(t) || (t.replace(/\D/g, "").length >= 4 ? t.replace(/\D/g, "") : "");
  return appAccounts(people, users).filter((a) =>
    a.email.toLowerCase().includes(t) || a.name.toLowerCase().includes(t) ||
    a.profiles.some((p) => p.name.toLowerCase().includes(t) || (!!p.hospitalId && p.hospitalId.toLowerCase() === t)) ||
    (!!mob && [a.phone, ...a.profiles.map((p) => p.mobile)].some((m) => m.replace(/\D/g, "").includes(mob))),
  ).slice(0, 20);
}

/** Profile fields the reception record may fill in when the app profile left them blank. */
export const FILLABLE = ["hospitalId", "serviceNumber", "unit", "servingName", "servingRank", "residence", "travelTime"] as const;
export function fillBlanks(target: Person, rec: Person): Partial<Person> {
  const patch: Record<string, string> = {};
  for (const k of FILLABLE) if (!String(target[k] ?? "").trim() && String(rec[k] ?? "").trim()) patch[k] = String(rec[k]);
  if (!target.age && rec.age) (patch as Record<string, unknown>).age = rec.age;
  return patch as Partial<Person>;
}
