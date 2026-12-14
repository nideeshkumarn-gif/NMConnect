// Auto-suggested dates for FDG PET-CT (round 9). A pure function: it reads the waiting list and the
// booked days and returns a suggested day and time for each waiting patient. Nothing is saved until
// staff press Confirm. The Android copy is app/src/main/java/com/nmconnect/data/FdgSuggest.kt and
// must give the same answers (both have unit tests with the same cases).

import type { Appointment, Holiday, PetCategory, ScanDay } from "./model";
import { Dates, dayKind } from "./model";

/** Two pools share the day: OPD patients, and ward + ICU patients. */
export type Pool = "OPD" | "WARD";
export const POOL_LABEL: Record<Pool, string> = { OPD: "OPD", WARD: "Ward / ICU" };
export const poolOf = (a: Appointment): Pool => (a.source === "OPD" ? "OPD" : "WARD");

/** Default FDG patients per day when scanDays has no limit: 3 OPD + 3 ward/ICU. */
export const FDG_PER_DAY = 6;
/** How far ahead to look for a free day. */
export const HORIZON_DAYS = 120;

/**
 * The values an Admin can change in Settings → FDG planning (Firestore settings/fdgPlanning, round 18).
 * Same names and defaults in the Android copy (FdgSuggest.Rules).
 */
export interface FdgRules {
  /** Places per FDG day for OPD patients. */
  opdPerDay: number;
  /** Places per FDG day for ward + ICU patients. */
  wardPerDay: number;
  /** Points for each PET category. */
  fresh: number;
  recurrence: number;
  interim: number;
  notSet: number;
  followUp: number;
  /** Points for each day since the request came in, up to maxWaitPoints. */
  perWaitDay: number;
  maxWaitPoints: number;
  /** Points when an urgent reason is given. */
  urgent: number;
  /** Ward/ICU patient going home within this many days gets dischargeSoon points. */
  dischargeSoonDays: number;
  dischargeSoon: number;
  /** ICU patients go first in the ward/ICU pool, whatever their points. */
  icuFirst: boolean;
  /** Free places of one pool may be used by the other from spillDaysBefore days before the scan day. */
  spillOver: boolean;
  spillDaysBefore: number;
  /** Reporting time every suggested patient is asked to come at, "08:30". */
  reportTime: string;
  /** How many days ahead to look for a free place. */
  horizonDays: number;
}

/** Firestore: settings/fdgPlanning (Admin writes, staff read). */
export const FDG_SETTINGS_ID = "fdgPlanning";

export const DEFAULT_RULES: FdgRules = {
  opdPerDay: 3, wardPerDay: 3,
  fresh: 40, recurrence: 30, interim: 20, notSet: 20, followUp: 10,
  perWaitDay: 1, maxWaitPoints: 30, urgent: 50, dischargeSoonDays: 7, dischargeSoon: 25,
  icuFirst: true, spillOver: true, spillDaysBefore: 1, reportTime: "08:30", horizonDays: HORIZON_DAYS,
};

/** Allowed range of each number, so a typo can't break planning. */
export const RULE_LIMITS: Record<Exclude<keyof FdgRules, "icuFirst" | "spillOver" | "reportTime">, [number, number]> = {
  opdPerDay: [0, 30], wardPerDay: [0, 30],
  fresh: [0, 200], recurrence: [0, 200], interim: [0, 200], notSet: [0, 200], followUp: [0, 200],
  perWaitDay: [0, 10], maxWaitPoints: [0, 200], urgent: [0, 200], dischargeSoonDays: [0, 30], dischargeSoon: [0, 200],
  spillDaysBefore: [1, 7], horizonDays: [14, 365],
};

const clampInt = (v: unknown, [lo, hi]: [number, number], dflt: number) => {
  const x = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN;
  return Number.isFinite(x) ? Math.min(hi, Math.max(lo, Math.round(x))) : dflt;
};
const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

/**
 * Rules in force: the saved settings (missing or bad values fall back to the defaults). With nothing saved yet,
 * an old scanDays capacity for FDG still splits half and half, as before round 18.
 */
export function rulesFrom(saved: Record<string, unknown> | null | undefined, scanDay?: ScanDay): FdgRules {
  const r = saved ?? {};
  const out = { ...DEFAULT_RULES };
  for (const k of Object.keys(RULE_LIMITS) as (keyof typeof RULE_LIMITS)[]) out[k] = clampInt(r[k], RULE_LIMITS[k], DEFAULT_RULES[k]);
  if (typeof r.icuFirst === "boolean") out.icuFirst = r.icuFirst;
  if (typeof r.spillOver === "boolean") out.spillOver = r.spillOver;
  if (typeof r.reportTime === "string" && TIME_RE.test(r.reportTime)) out.reportTime = r.reportTime;
  if (r.opdPerDay === undefined && r.wardPerDay === undefined && scanDay && scanDay.capacity > 0) {
    const c = poolCapacity(scanDay.capacity);
    out.opdPerDay = c.OPD; out.wardPerDay = c.WARD;
  }
  return out;
}

/** "08:30" → [8, 30]. */
export const timeOf = (r: FdgRules): [number, number] => r.reportTime.split(":").map(Number) as [number, number];

/** What changed, for the access log: "OPD places 3 → 4; Urgent 50 → 60". */
export function describeRuleChanges(before: FdgRules, after: FdgRules): string {
  return (Object.keys(RULE_LABEL) as (keyof FdgRules)[])
    .filter((k) => before[k] !== after[k])
    .map((k) => `${RULE_LABEL[k]} ${show(before[k])} → ${show(after[k])}`)
    .join("; ");
}
const show = (v: unknown) => (v === true ? "on" : v === false ? "off" : String(v));
export const RULE_LABEL: Record<keyof FdgRules, string> = {
  opdPerDay: "OPD places", wardPerDay: "Ward/ICU places",
  fresh: "Fresh case", recurrence: "Recurrence", interim: "Interim response", notSet: "Category not set", followUp: "Follow-up",
  perWaitDay: "Points per waiting day", maxWaitPoints: "Most waiting points", urgent: "Urgent",
  dischargeSoonDays: "Going home within (days)", dischargeSoon: "Going home soon", icuFirst: "ICU first",
  spillOver: "Share unused places", spillDaysBefore: "Share from (days before)", reportTime: "Reporting time", horizonDays: "Look ahead (days)",
};

/** Kept for older callers: the default category points. */
export const TIER_POINTS: Record<PetCategory, number> = { FRESH: 40, RECURRENCE: 30, INTERIM: 20, "": 20, FOLLOW_UP: 10 };
export const URGENT_POINTS = 50;
export const DISCHARGE_SOON_POINTS = 25;
export const DISCHARGE_SOON_DAYS = 7;
export const MAX_WAIT_POINTS = 30;
/** Every FDG patient is asked to come in the morning; the suggestion never spreads them over the day. */
export const DEFAULT_TIME: [number, number] = [8, 30];

export interface Suggestion {
  appointmentId: string;
  pool: Pool;
  score: number;
  /** Why, in plain words: ["ICU, goes first", "Priority: urgent (surgery next week)", "Fresh case, waiting 1 day"]. */
  reasons: string[];
  /** Local midnight of the suggested day, or 0 when no day fits (see problem). */
  day: number;
  /** The day at the default reporting time (8:30 AM), epoch ms, or 0. Staff may pick another time. */
  dateTime: number;
  /** True when the day uses a slot released from the other pool (day before the scan). */
  spill: boolean;
  /** Set when no day could be found, e.g. no ward slot before the expected discharge. */
  problem: string;
}

export interface SuggestInput {
  /** Unplanned FDG requests (status REQUESTED, dateTime 0). Others are ignored. */
  waiting: Appointment[];
  /** Every appointment: booked FDG ones fill the pools, the patient's other visits are avoided. */
  appointments: Appointment[];
  scanDay: ScanDay;
  holidays: Holiday[];
  /** Local midnight of today. */
  today: number;
  horizonDays?: number;
  /** Settings → FDG planning. Without it: the defaults, or an old scanDays capacity split half and half. */
  rules?: FdgRules;
}

const counts = (a: Appointment) => a.dateTime > 0 && a.status !== "CANCELLED" && a.status !== "NO_SHOW";
const samePatient = (a: Appointment, b: Appointment) =>
  a.id !== b.id && (a.personId ? a.personId === b.personId : !!a.patientId && a.patientId === b.patientId && a.patientName === b.patientName);
const daysBetween = (from: number, to: number) => Math.round((Dates.startOfDay(to) - Dates.startOfDay(from)) / 86_400_000);

/** Pool capacity for a day: half each (OPD gets the odd one). */
export function poolCapacity(total: number): Record<Pool, number> {
  const opd = Math.ceil(total / 2);
  return { OPD: opd, WARD: total - opd };
}

/** Priority score within a pool. Higher goes first. */
export function score(a: Appointment, today: number, rules: FdgRules = DEFAULT_RULES): { score: number; reasons: string[] } {
  const reasons: string[] = [];
  const tier = categoryPoints(a.petCategory, rules);
  let line = a.petCategory ? CATEGORY_WORD[a.petCategory] : "Category not set";
  let s = tier;
  const waited = a.createdAt ? Math.max(0, daysBetween(a.createdAt, today)) : 0;
  const w = Math.min(rules.maxWaitPoints, waited * rules.perWaitDay);
  s += w;
  if (waited > 0) line += `, waiting ${waited} day${waited === 1 ? "" : "s"}`;
  if (a.priorityReason.trim()) { s += rules.urgent; reasons.push(`Priority: urgent (${a.priorityReason.trim()})`); }
  reasons.push(line);
  if (a.source !== "OPD" && (a.dischargeBy ?? 0) > 0 && daysBetween(today, a.dischargeBy!) <= rules.dischargeSoonDays) {
    s += rules.dischargeSoon; reasons.push(`Going home ${Dates.date(a.dischargeBy!)}`);
  }
  return { score: s, reasons };
}
function categoryPoints(c: PetCategory, r: FdgRules) {
  switch (c) {
    case "FRESH": return r.fresh;
    case "RECURRENCE": return r.recurrence;
    case "INTERIM": return r.interim;
    case "FOLLOW_UP": return r.followUp;
    default: return r.notSet;
  }
}
const CATEGORY_WORD: Record<Exclude<PetCategory, "">, string> = { FRESH: "Fresh case", RECURRENCE: "Recurrence", INTERIM: "Interim response", FOLLOW_UP: "Follow-up" };

/** ICU first (unless switched off), then higher score, then the older request. */
const order = (icuFirst: boolean) => (a: { appt: Appointment; score: number }, b: { appt: Appointment; score: number }) =>
  (icuFirst ? Number(b.appt.source === "ICU") - Number(a.appt.source === "ICU") : 0)
    || b.score - a.score
    || a.appt.createdAt - b.appt.createdAt
    || a.appt.id.localeCompare(b.appt.id);

/** Day the department runs FDG: a usual or extra day, not closed, not Sunday, not a holiday. */
function isFdgDay(sd: ScanDay, day: number, holidays: Holiday[]) {
  const k = dayKind(sd, day);
  if (k !== "regular" && k !== "extra") return false;
  if (new Date(day).getDay() === 0) return false;
  return !holidays.some((h) => Dates.sameDay(h.date, day));
}

/**
 * Suggests a day for each waiting FDG patient.
 *
 * - Each day has places for OPD and for ward + ICU (Settings → FDG planning; default 3 + 3).
 * - Within a pool: ICU before ward (unless switched off), then by score (category, waiting days, urgent, discharge soon).
 * - Earliest day is tomorrow, or the patient's "not before" date. Skips holidays, closed days, days the
 *   patient can't come and days the patient already has another visit.
 * - Ward/ICU with an expected discharge date must be scanned on or before it; if no place is free by
 *   then, the patient is flagged instead of being given a later day.
 * - Spill-over (can be switched off): from the day before a scan day (or more days, if set), free places in one
 *   pool may be used by the other.
 */
export function suggestFdgDates(input: SuggestInput): Suggestion[] {
  const { scanDay: sd, holidays, today } = input;
  const rules = input.rules ?? rulesFrom(null, sd);
  const horizon = input.horizonDays ?? rules.horizonDays;
  const cap: Record<Pool, number> = { OPD: rules.opdPerDay, WARD: rules.wardPerDay };
  const total = cap.OPD + cap.WARD;
  const time = timeOf(rules);
  const tomorrow = Dates.addDays(today, 1);

  // Places already used on each day, per pool.
  const used = new Map<number, Record<Pool, number>>();
  const load = (day: number) => {
    let u = used.get(day);
    if (!u) { u = { OPD: 0, WARD: 0 }; used.set(day, u); }
    return u;
  };
  for (const a of input.appointments) {
    if (a.type !== "PET_CT_FDG" || !counts(a) || a.dateTime < today) continue;
    load(Dates.startOfDay(a.dateTime))[poolOf(a)]++;
  }

  const queue = input.waiting
    .filter((a) => a.type === "PET_CT_FDG" && a.status === "REQUESTED" && a.dateTime === 0)
    .map((appt) => ({ appt, ...score(appt, today, rules) }))
    .sort(order(rules.icuFirst));

  const out: Suggestion[] = [];
  for (const { appt: a, score: s, reasons } of queue) {
    const pool = poolOf(a);
    const other: Pool = pool === "OPD" ? "WARD" : "OPD";
    const why = [...(a.source === "ICU" && rules.icuFirst ? ["ICU, goes first"] : []), ...reasons];
    const notBefore = a.notBefore ?? 0;
    const start = notBefore > tomorrow ? Dates.startOfDay(notBefore) : tomorrow;
    const limit = pool === "WARD" && (a.dischargeBy ?? 0) > 0 ? Dates.startOfDay(a.dischargeBy!) : 0;
    const busyDays = input.appointments.filter((b) => samePatient(a, b) && counts(b)).map((b) => Dates.startOfDay(b.dateTime));
    let found: Suggestion | null = null;
    for (let i = 0, day = start; i < horizon; i++, day = Dates.addDays(start, i)) {
      if (limit && day > limit) break;
      if (!isFdgDay(sd, day, holidays)) continue;
      if ((a.unavailableDates ?? []).some((d) => Dates.sameDay(d, day))) continue;
      if (busyDays.includes(day)) continue;
      const u = load(day);
      const inPool = u[pool] < cap[pool];
      // From the day before the scan day (or as set), places the other pool hasn't used are released.
      const released = rules.spillOver && daysBetween(today, day) <= rules.spillDaysBefore && u[other] < cap[other] && u.OPD + u.WARD < total;
      if (!inPool && !released) continue;
      u[pool]++;
      found = { appointmentId: a.id, pool, score: s, reasons: why, day, dateTime: Dates.at(day, ...time), spill: !inPool, problem: "" };
      break;
    }
    out.push(found ?? {
      appointmentId: a.id, pool, score: s, reasons: why, day: 0, dateTime: 0, spill: false,
      problem: cap[pool] === 0 && !rules.spillOver
        ? `No ${pool === "OPD" ? "OPD" : "ward/ICU"} places are set for FDG days (Settings → FDG planning).`
        : limit
        ? `No free ward/ICU place before discharge on ${Dates.date(limit)}. Plan by hand or open an extra FDG day.`
        : `No free ${pool === "OPD" ? "OPD" : "ward/ICU"} place in the next ${horizon} days.`,
    });
  }
  return out;
}
