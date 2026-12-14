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

export const TIER_POINTS: Record<PetCategory, number> = { FRESH: 40, RECURRENCE: 30, INTERIM: 20, "": 20, FOLLOW_UP: 10 };
export const URGENT_POINTS = 50;
export const DISCHARGE_SOON_POINTS = 25;
export const DISCHARGE_SOON_DAYS = 7;
export const MAX_WAIT_POINTS = 30;

export interface Suggestion {
  appointmentId: string;
  pool: Pool;
  score: number;
  /** Why this score, in words: ["ICU", "Fresh case +40", "Waiting 6 days +6"]. */
  reasons: string[];
  /** Local midnight of the suggested day, or 0 when no day fits (see problem). */
  day: number;
  /** Suggested reporting time on that day, epoch ms, or 0. */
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
  /** Reporting times, [hour, minute]. */
  times: [number, number][];
  horizonDays?: number;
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
export function score(a: Appointment, today: number): { score: number; reasons: string[] } {
  const reasons: string[] = [];
  const tier = TIER_POINTS[a.petCategory] ?? 20;
  reasons.push(`${a.petCategory ? CATEGORY_WORD[a.petCategory] : "Category not set"} +${tier}`);
  let s = tier;
  const waited = a.createdAt ? Math.max(0, daysBetween(a.createdAt, today)) : 0;
  const w = Math.min(MAX_WAIT_POINTS, waited);
  if (w > 0) { s += w; reasons.push(`Waiting ${waited} day${waited === 1 ? "" : "s"} +${w}`); }
  if (a.priorityReason.trim()) { s += URGENT_POINTS; reasons.push(`Urgent: ${a.priorityReason.trim()} +${URGENT_POINTS}`); }
  if (a.source !== "OPD" && (a.dischargeBy ?? 0) > 0 && daysBetween(today, a.dischargeBy!) <= DISCHARGE_SOON_DAYS) {
    s += DISCHARGE_SOON_POINTS; reasons.push(`Discharge ${Dates.date(a.dischargeBy!)} +${DISCHARGE_SOON_POINTS}`);
  }
  return { score: s, reasons };
}
const CATEGORY_WORD: Record<Exclude<PetCategory, "">, string> = { FRESH: "Fresh case", RECURRENCE: "Recurrence", INTERIM: "Interim response", FOLLOW_UP: "Follow-up" };

/** ICU first, then higher score, then the older request. */
function order(a: { appt: Appointment; score: number }, b: { appt: Appointment; score: number }) {
  return Number(b.appt.source === "ICU") - Number(a.appt.source === "ICU")
    || b.score - a.score
    || a.appt.createdAt - b.appt.createdAt
    || a.appt.id.localeCompare(b.appt.id);
}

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
 * - Each day has 6 places (or scanDays.capacity): half for OPD, half for ward + ICU.
 * - Within a pool: ICU before ward, then by score (category, waiting days, urgent, discharge soon).
 * - Earliest day is tomorrow, or the patient's "not before" date. Skips holidays, closed days, days the
 *   patient can't come and days the patient already has another visit.
 * - Ward/ICU with an expected discharge date must be scanned on or before it; if no place is free by
 *   then, the patient is flagged instead of being given a later day.
 * - Spill-over: from the day before a scan day, free places in one pool may be used by the other.
 */
export function suggestFdgDates(input: SuggestInput): Suggestion[] {
  const { scanDay: sd, holidays, today, times } = input;
  const horizon = input.horizonDays ?? HORIZON_DAYS;
  const total = sd.capacity > 0 ? sd.capacity : FDG_PER_DAY;
  const cap = poolCapacity(total);
  const tomorrow = Dates.addDays(today, 1);

  // Places already used on each day, per pool, and the reporting times taken.
  const used = new Map<number, Record<Pool, number>>();
  const timesTaken = new Map<number, Set<number>>();
  const load = (day: number) => {
    let u = used.get(day);
    if (!u) { u = { OPD: 0, WARD: 0 }; used.set(day, u); }
    let t = timesTaken.get(day);
    if (!t) { t = new Set(); timesTaken.set(day, t); }
    return { u, t };
  };
  for (const a of input.appointments) {
    if (a.type !== "PET_CT_FDG" || !counts(a) || a.dateTime < today) continue;
    const { u, t } = load(Dates.startOfDay(a.dateTime));
    u[poolOf(a)]++;
    t.add(a.dateTime);
  }

  const queue = input.waiting
    .filter((a) => a.type === "PET_CT_FDG" && a.status === "REQUESTED" && a.dateTime === 0)
    .map((appt) => ({ appt, ...score(appt, today) }))
    .sort(order);

  const out: Suggestion[] = [];
  for (const { appt: a, score: s, reasons } of queue) {
    const pool = poolOf(a);
    const other: Pool = pool === "OPD" ? "WARD" : "OPD";
    const why = [a.source === "ICU" ? "ICU first" : a.source === "WARD" ? "Ward" : "OPD", ...reasons];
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
      const { u, t } = load(day);
      const inPool = u[pool] < cap[pool];
      // The day before the scan day (or later), places the other pool hasn't used are released.
      const released = daysBetween(today, day) <= 1 && u[other] < cap[other] && u.OPD + u.WARD < total;
      if (!inPool && !released) continue;
      u[pool]++;
      const at = times.map(([h, m]) => Dates.at(day, h, m)).find((ms) => !t.has(ms)) ?? Dates.at(day, ...times[times.length - 1]);
      t.add(at);
      found = { appointmentId: a.id, pool, score: s, reasons: why, day, dateTime: at, spill: !inPool, problem: "" };
      break;
    }
    out.push(found ?? {
      appointmentId: a.id, pool, score: s, reasons: why, day: 0, dateTime: 0, spill: false,
      problem: limit
        ? `No free ward/ICU place before discharge on ${Dates.date(limit)}. Plan by hand or open an extra FDG day.`
        : `No free ${pool === "OPD" ? "OPD" : "ward/ICU"} place in the next ${horizon} days.`,
    });
  }
  return out;
}
