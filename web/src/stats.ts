import type {
  Appointment, ChangeRequest, Consult, FollowUp, FollowUpRequest, OpenSlot, Person, Report, ServiceCategory, ServiceType, TherapyPlan,
} from "./model";
import {
  CATEGORY_LABEL, CYCLE_STATUS_LABEL, DAY_NAMES, Dates, PERSON_CATEGORY_LABEL, PET_CATEGORY_LABEL, REQUEST_KIND_LABEL, SERVICE_TYPES, SEX_LABEL,
  isUrgent, serviceLabel,
} from "./model";

/**
 * Statistics for the department (staff web "Statistics" page; app data/Stats.kt does the same sums, keep in step).
 * Everything is worked out in the browser from the lists staff can already read, so nothing new is stored and no
 * Firestore rule changes. Aggregate numbers carry no names; each row keeps the patients behind it (`items`) only
 * so authorised staff can open the row and see who they are.
 */

/** from = local midnight of the first day, to = local midnight of the day after the last day. */
export interface StatRange { from: number; to: number }
export type Preset = "TODAY" | "WEEK" | "MONTH" | "LAST_MONTH" | "YEAR" | "CUSTOM";
export const PRESET_LABEL: Record<Preset, string> = {
  TODAY: "Today", WEEK: "This week", MONTH: "This month", LAST_MONTH: "Last month", YEAR: "This year", CUSTOM: "Custom",
};

export function presetRange(p: Exclude<Preset, "CUSTOM">, today = Dates.today()): StatRange {
  const d = new Date(today);
  const tomorrow = Dates.addDays(today, 1);
  switch (p) {
    case "TODAY": return { from: today, to: tomorrow };
    case "WEEK": return { from: Dates.addDays(today, -((d.getDay() + 6) % 7)), to: tomorrow };
    case "MONTH": return { from: new Date(d.getFullYear(), d.getMonth(), 1).getTime(), to: tomorrow };
    case "LAST_MONTH": return { from: new Date(d.getFullYear(), d.getMonth() - 1, 1).getTime(), to: new Date(d.getFullYear(), d.getMonth(), 1).getTime() };
    case "YEAR": return { from: new Date(d.getFullYear(), 0, 1).getTime(), to: tomorrow };
  }
}

/** "1 Dec 2026 to 14 Dec 2026", or one date for a single day. */
export function rangeLabel(r: StatRange) {
  const f = (ms: number) => new Date(ms).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  const last = Dates.addDays(r.to, -1);
  return Dates.sameDay(r.from, last) ? f(r.from) : `${f(r.from)} to ${f(last)}`;
}

/** One patient behind a number, shown only when staff open the row. */
export interface DrillItem { name: string; hid: string; what: string; when: number }
export interface StatRow { label: string; values: (number | string)[]; level?: 0 | 1; items?: DrillItem[] }
export interface StatTable { id: string; title: string; columns: string[]; rows: StatRow[]; note?: string }
export interface StatTile { label: string; value: string; sub?: string; items?: DrillItem[] }
export interface DayBar { label: string; start: number; pet: number; gamma: number; other: number }
export interface Stats { range: StatRange; tiles: StatTile[]; tables: StatTable[]; bars: DayBar[]; barsBy: "day" | "month" }

export interface StatInput {
  appointments: Appointment[];
  reports: Report[];
  people: Person[];
  changeRequests: ChangeRequest[];
  openSlots: OpenSlot[];
  followUps: FollowUp[];
  followUpRequests: FollowUpRequest[];
  therapyPlans: TherapyPlan[];
  /** Only the signed-in doctor's own teleconsults: the rules keep the rest private. */
  myConsults: Consult[];
}

const DAY = 86_400_000;
export const isDone = (a: Appointment) => a.status === "COMPLETED" || a.status === "REPORT_READY";
const cat = (t: ServiceType | ""): ServiceCategory | "" => (t ? SERVICE_TYPES[t]?.category ?? "" : "");
/** Whole days between two moments, counted by calendar date (asked Monday, scanned Wednesday = 2). */
export const daysBetween = (a: number, b: number) => Math.round((Dates.startOfDay(b) - Dates.startOfDay(a)) / DAY);

export function median(xs: number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
export function average(xs: number[]): number | null {
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
}
/** The number of days within which 9 in 10 were done (nearest-rank 90th percentile). */
export function within90(xs: number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.ceil(0.9 * s.length) - 1)];
}
/** Days with at most one decimal; "–" when there is nothing to measure. */
export const fmtDays = (d: number | null) => (d === null ? "–" : Number.isInteger(d) ? String(d) : d.toFixed(1));
export const pct = (n: number, of: number) => (of ? `${Math.round((n / of) * 100)}%` : "–");

export function computeStats(input: StatInput, range: StatRange, now = Date.now()): Stats {
  const { appointments, reports, people, changeRequests, openSlots, followUps, followUpRequests, therapyPlans, myConsults } = input;
  const inR = (ms: number) => ms > 0 && ms >= range.from && ms < range.to;
  const byId = new Map(people.filter((p) => p.id).map((p) => [p.id, p]));
  const byAccount = new Map(people.filter((p) => p.accountId && p.relation === "SELF").map((p) => [p.accountId, p]));
  const personOf = (x: { personId: string; patientId: string }) => byId.get(x.personId) ?? (x.patientId ? byAccount.get(x.patientId) : undefined);
  const apptById = new Map(appointments.map((a) => [a.id, a]));
  const item = (x: { personId: string; patientId: string; patientName: string }, what: string, when: number): DrillItem =>
    ({ name: x.patientName, hid: personOf(x)?.hospitalId ?? "", what, when });
  const aItem = (a: Appointment, what: string = serviceLabel(a.type)) => item(a, what, a.dateTime || a.createdAt);
  const aRow = (label: string, list: Appointment[], values: (number | string)[], level?: 0 | 1): StatRow =>
    ({ label, values, ...(level ? { level } : {}), items: list.map((a) => aItem(a)) });
  const patientsIn = (list: Appointment[]) => new Set(list.map((a) => a.personId || a.patientId || a.patientName)).size;

  // Visits that fall in the period (by their date).
  const inPeriod = appointments.filter((a) => inR(a.dateTime));
  const booked = inPeriod.filter((a) => a.status !== "REQUESTED");
  const done = inPeriod.filter(isDone);
  const noShow = inPeriod.filter((a) => a.status === "NO_SHOW");
  const cancelled = inPeriod.filter((a) => a.status === "CANCELLED");
  const newRequests = appointments.filter((a) => inR(a.createdAt));
  const scansDone = done.filter((a) => ["PET", "GAMMA"].includes(cat(a.type)));
  const waits = (list: Appointment[]) => list.filter((a) => a.createdAt > 0 && a.dateTime >= a.createdAt).map((a) => daysBetween(a.createdAt, a.dateTime));

  const repsReady = reports.filter((r) => inR(r.readyAt));
  const turnaround = repsReady.flatMap((r) => { const a = apptById.get(r.appointmentId); return a && a.dateTime > 0 && r.readyAt >= a.dateTime ? [daysBetween(a.dateTime, r.readyAt)] : []; });

  const tiles: StatTile[] = [
    { label: "Scans done", value: String(scansDone.length), sub: `${scansDone.filter((a) => cat(a.type) === "PET").length} PET · ${scansDone.filter((a) => cat(a.type) === "GAMMA").length} gamma`, items: scansDone.map((a) => aItem(a)) },
    { label: "Patients seen", value: String(patientsIn(done)), sub: `${done.length} visit${done.length === 1 ? "" : "s"} done` },
    { label: "New requests", value: String(newRequests.length), sub: `${newRequests.filter((a) => a.source !== "OPD").length} ward / ICU`, items: newRequests.map((a) => item(a, serviceLabel(a.type), a.createdAt)) },
    { label: "Reports ready", value: String(repsReady.length), sub: (() => { const m = median(turnaround); return m === null ? "none in this period" : `median ${fmtDays(m)} day${m === 1 ? "" : "s"} after the scan`; })() },
    { label: "Median wait for a scan", value: `${fmtDays(median(waits(scansDone)))} d`, sub: "request to scan day" },
    { label: "Did not attend", value: String(noShow.length), sub: `${pct(noShow.length, booked.length)} of booked`, items: noShow.map((a) => aItem(a)) },
    { label: "Cancelled / declined", value: String(cancelled.length), sub: `${pct(cancelled.length, booked.length)} of booked`, items: cancelled.map((a) => aItem(a)) },
  ];

  const tables: StatTable[] = [];

  // 1. By type: each category, then its scans.
  const cats: ServiceCategory[] = ["PET", "GAMMA", "THERAPY", "OPD"];
  const typeRows: StatRow[] = [];
  const counts = (list: Appointment[]) => {
    const b = list.filter((a) => a.status !== "REQUESTED");
    return [b.length, b.filter(isDone).length, b.filter((a) => a.status === "NO_SHOW").length, b.filter((a) => a.status === "CANCELLED").length];
  };
  for (const c of cats) {
    const list = inPeriod.filter((a) => cat(a.type) === c);
    typeRows.push(aRow(CATEGORY_LABEL[c], list.filter(isDone), counts(list)));
    const types = (Object.keys(SERVICE_TYPES) as ServiceType[]).filter((t) => SERVICE_TYPES[t].category === c);
    for (const t of types) {
      const lt = list.filter((a) => a.type === t);
      if (lt.some((a) => a.status !== "REQUESTED")) typeRows.push(aRow(serviceLabel(t), lt.filter(isDone), counts(lt), 1));
    }
  }
  const allCounts = counts(inPeriod);
  typeRows.push(aRow("All", done, allCounts));
  tables.push({ id: "types", title: "Scans, therapy and OPD by type", columns: ["Booked", "Done", "Did not attend", "Cancelled"], rows: typeRows, note: "Counted on the visit date. Open a row to see the patients who were done." });

  // 2. Where they came from.
  const sources = ["OPD", "WARD", "ICU"] as const;
  tables.push({
    id: "source", title: "OPD, ward and ICU", columns: ["Requests", "Scans done", "Median wait (days)"],
    rows: sources.map((s) => {
      const d = scansDone.filter((a) => a.source === s);
      return aRow(s === "OPD" ? "OPD" : s === "WARD" ? "Ward" : "ICU", d, [newRequests.filter((a) => a.source === s && ["PET", "GAMMA"].includes(cat(a.type))).length, d.length, fmtDays(median(waits(d)))]);
    }),
    note: "Requests = scan requests received in the period.",
  });

  // 3. Serving / Veteran / Civilian, 4. sex and age: visits done, and different patients.
  const grouped = (label: string, list: Appointment[]) => aRow(label, list, [list.length, patientsIn(list)]);
  const catRows = (["SERVICE", "VETERAN", "CIVIL"] as const).map((k) => grouped(PERSON_CATEGORY_LABEL[k], done.filter((a) => personOf(a)?.category === k)));
  const noCat = done.filter((a) => !personOf(a));
  if (noCat.length) catRows.push(grouped("Not recorded", noCat));
  tables.push({ id: "category", title: "Serving, Veteran and Civilian", columns: ["Visits done", "Patients"], rows: catRows });

  const bands: [string, number, number][] = [["under 15", 1, 14], ["15 to 44", 15, 44], ["45 to 64", 45, 64], ["65 and over", 65, 200]];
  const sexAge: StatRow[] = (["MALE", "FEMALE", "OTHER"] as const).map((s) => grouped(SEX_LABEL[s], done.filter((a) => personOf(a)?.sex === s))).filter((r) => r.values[0] !== 0);
  for (const [label, lo, hi] of bands) sexAge.push(grouped(`Age ${label}`, done.filter((a) => { const g = personOf(a)?.age ?? 0; return g >= lo && g <= hi; })));
  const noAge = done.filter((a) => !(personOf(a)?.age));
  if (noAge.length) sexAge.push(grouped("Age not recorded", noAge));
  tables.push({ id: "sexage", title: "Sex and age", columns: ["Visits done", "Patients"], rows: sexAge });

  // 5. Why PET scans were done.
  const pet = scansDone.filter((a) => cat(a.type) === "PET");
  const petRows = (Object.keys(PET_CATEGORY_LABEL) as (keyof typeof PET_CATEGORY_LABEL)[]).map((k) => { const l = pet.filter((a) => a.petCategory === k); return aRow(PET_CATEGORY_LABEL[k], l, [l.length, pct(l.length, pet.length)]); });
  const petNone = pet.filter((a) => !a.petCategory);
  if (petNone.length) petRows.push(aRow("Not recorded", petNone, [petNone.length, pct(petNone.length, pet.length)]));
  tables.push({ id: "petcat", title: "PET scans: why they were done", columns: ["Scans", "Share"], rows: petRows });

  // 6. Who referred: speciality, most first.
  const spec = new Map<string, Appointment[]>();
  for (const a of scansDone) { const k = a.referrerSpeciality.trim() || "Not recorded"; spec.set(k, [...(spec.get(k) ?? []), a]); }
  const specRows = [...spec.entries()].sort((x, y) => (x[0] === "Not recorded" ? 1 : y[0] === "Not recorded" ? -1 : y[1].length - x[1].length)).map(([k, l]) => aRow(k, l, [l.length, pct(l.length, scansDone.length)]));
  tables.push({ id: "referrers", title: "Referred by speciality", columns: ["Scans done", "Share"], rows: specRows });

  // 7. Waiting time from request to scan.
  const waitRow = (label: string, list: Appointment[], level?: 0 | 1) => { const w = waits(list); return aRow(label, list, [w.length, fmtDays(median(w)), fmtDays(average(w)), fmtDays(within90(w))], level); };
  const nowWaiting = appointments.filter((a) => a.status === "REQUESTED" && a.dateTime === 0 && ["PET", "GAMMA"].includes(cat(a.type)));
  const oldest = nowWaiting.reduce((m, a) => (a.createdAt > 0 ? Math.max(m, daysBetween(a.createdAt, now)) : m), 0);
  tables.push({
    id: "wait", title: "Waiting time, request to scan", columns: ["Scans", "Median days", "Average days", "9 in 10 within"],
    rows: [
      waitRow("All scans", scansDone),
      waitRow("PET", pet, 1), waitRow("FDG PET-CT", pet.filter((a) => a.type === "PET_CT_FDG"), 1), waitRow("Gamma", scansDone.filter((a) => cat(a.type) === "GAMMA"), 1),
      waitRow("Ward, ICU or priority", scansDone.filter(isUrgent)), waitRow("Routine OPD", scansDone.filter((a) => !isUrgent(a))),
    ],
    note: `Waiting for a date now: ${nowWaiting.length} request${nowWaiting.length === 1 ? "" : "s"}${nowWaiting.length ? `, the oldest ${oldest} day${oldest === 1 ? "" : "s"}` : ""}.`,
  });

  // 8. Reports: ready, opened, collected, turnaround.
  const rItem = (r: Report, when: number) => item(r, r.title || (r.type ? serviceLabel(r.type) : "Report"), when);
  const rRow = (label: string, list: Report[], of: number, days: number | null, when: (r: Report) => number, level?: 0 | 1): StatRow =>
    ({ label, values: [list.length, pct(list.length, of), fmtDays(days)], ...(level ? { level } : {}), items: list.map((r) => rItem(r, when(r))) });
  const withApp = repsReady.filter((r) => r.patientId);
  const opened = withApp.filter((r) => r.openedAt > 0);
  const collected = repsReady.filter((r) => r.collectedAt > 0);
  const notCollected = repsReady.filter((r) => !r.collectedAt);
  const awaitingReport = inPeriod.filter((a) => a.status === "COMPLETED" && ["PET", "GAMMA"].includes(cat(a.type)));
  tables.push({
    id: "reports", title: "Reports: ready, opened and collected", columns: ["Count", "Share", "Median days"],
    rows: [
      rRow("Reports ready", repsReady, repsReady.length, median(turnaround), (r) => r.readyAt),
      rRow("Opened by the patient in the app", opened, withApp.length, median(opened.map((r) => daysBetween(r.readyAt, r.openedAt))), (r) => r.openedAt, 1),
      rRow("Hard copy collected", collected, repsReady.length, median(collected.map((r) => daysBetween(r.readyAt, r.collectedAt))), (r) => r.collectedAt, 1),
      rRow("Hard copy not collected yet", notCollected, repsReady.length, null, (r) => r.readyAt, 1),
      rRow("Archived out of the app", repsReady.filter((r) => r.archivedAt > 0), repsReady.length, null, (r) => r.archivedAt, 1),
      { label: "Scans done, report not out yet", values: [awaitingReport.length, "", ""], items: awaitingReport.map((a) => aItem(a)) },
    ],
    note: "Median days: scan to report for Reports ready; report to opening or collection below it. Opened is out of patients who have the app.",
  });

  // 9. Did not attend and cancelled, by kind.
  const dnaRow = (label: string, list: Appointment[], level?: 0 | 1): StatRow => {
    const b = list.filter((a) => a.status !== "REQUESTED");
    const ns = b.filter((a) => a.status === "NO_SHOW");
    const cx = b.filter((a) => a.status === "CANCELLED");
    return { label, values: [b.length, ns.length, pct(ns.length, b.length), cx.length, pct(cx.length, b.length)], ...(level ? { level } : {}), items: [...ns, ...cx].map((a) => aItem(a, `${serviceLabel(a.type)} · ${a.status === "NO_SHOW" ? "did not attend" : "cancelled"}`)) };
  };
  tables.push({
    id: "dna", title: "Did not attend and cancelled", columns: ["Booked", "Did not attend", "%", "Cancelled", "%"],
    rows: [...cats.map((c) => dnaRow(CATEGORY_LABEL[c], inPeriod.filter((a) => cat(a.type) === c))), dnaRow("All", inPeriod)],
    note: "Cancelled includes requests the department declined.",
  });

  // 10. Patients asking for changes.
  const crIn = changeRequests.filter((r) => inR(r.createdAt));
  const crRow = (label: string, list: ChangeRequest[]): StatRow => ({
    label, values: [list.length, list.filter((r) => r.status === "APPROVED").length, list.filter((r) => r.status === "DECLINED").length, list.filter((r) => r.status === "PENDING").length],
    items: list.map((r) => ({ name: r.patientName, hid: personOf({ personId: apptById.get(r.appointmentId)?.personId ?? "", patientId: r.patientId })?.hospitalId ?? "", what: `${REQUEST_KIND_LABEL[r.kind]} · ${r.appointmentLabel}`, when: r.createdAt })),
  });
  tables.push({
    id: "changes", title: "Patients asking for changes", columns: ["Asked", "Approved", "Declined", "Pending"],
    rows: [...(Object.keys(REQUEST_KIND_LABEL) as ChangeRequest["kind"][]).map((k) => crRow(REQUEST_KIND_LABEL[k], crIn.filter((r) => r.kind === k))), crRow("All", crIn)],
  });

  // 11. Freed slots.
  const slotsIn = openSlots.filter((s) => inR(s.createdAt));
  const sRow = (label: string, list: OpenSlot[], level?: 0 | 1): StatRow => ({
    label, values: [list.length, pct(list.length, slotsIn.length)], ...(level ? { level } : {}),
    items: list.map((s) => ({ name: s.claimedByName || "–", hid: "", what: serviceLabel(s.type), when: s.dateTime })),
  });
  const told = slotsIn.reduce((n, s) => n + s.notifiedCount, 0);
  tables.push({
    id: "slots", title: "Freed slots", columns: ["Slots", "Share"],
    rows: [
      sRow("Freed by a cancellation", slotsIn),
      sRow("Notified to waiting patients", slotsIn.filter((s) => s.notifiedAt > 0), 1),
      sRow("Asked for by a patient", slotsIn.filter((s) => !!s.claimedBy || s.status === "CLAIMED" || s.status === "FILLED"), 1),
      sRow("Filled", slotsIn.filter((s) => s.status === "FILLED"), 1),
      sRow("Withdrawn", slotsIn.filter((s) => s.status === "WITHDRAWN"), 1),
      sRow("Never notified", slotsIn.filter((s) => s.status === "NEW"), 1),
    ],
    note: `${told} patient${told === 1 ? " was" : "s were"} told about a freed slot.`,
  });

  // 12. Follow-ups.
  const fqIn = followUpRequests.filter((q) => inR(q.createdAt));
  const fq = (label: string, list: FollowUpRequest[], level?: 0 | 1): StatRow => ({ label, values: [list.length], ...(level ? { level } : {}), items: list.map((q) => item(q, serviceLabel(q.type), q.createdAt)) });
  const due = followUps.filter((f) => inR(f.nextDate));
  const fu = (label: string, list: FollowUp[], when: (f: FollowUp) => number, level?: 0 | 1): StatRow => ({ label, values: [list.length], ...(level ? { level } : {}), items: list.map((f) => item(f, serviceLabel(f.type), when(f))) });
  tables.push({
    id: "followups", title: "Follow-ups", columns: ["Count"],
    rows: [
      fq("Questions sent to patients", fqIn),
      fq("Answered", fqIn.filter((q) => q.status === "ANSWERED" || q.lastReplyAt > 0), 1),
      fq("Still waiting for a reply", fqIn.filter((q) => q.status === "OPEN" && !q.lastReplyAt), 1),
      fu("Follow-ups due in the period", due, (f) => f.nextDate),
      fu("Still open and overdue", due.filter((f) => f.status === "OPEN" && f.nextDate < Dates.startOfDay(now)), (f) => f.nextDate, 1),
      fu("Follow-up records updated", followUps.filter((f) => inR(f.updatedAt)), (f) => f.updatedAt),
      fu("Closed", followUps.filter((f) => f.status === "CLOSED" && inR(f.updatedAt)), (f) => f.updatedAt, 1),
      fu("Started by the reporting apps", followUps.filter((f) => f.source === "REPORTER" && inR(f.updatedAt)), (f) => f.updatedAt, 1),
    ],
  });

  // 13. Teleconsults (the signed-in doctor's own) and OPD.
  const tcIn = myConsults.filter((c) => inR(c.createdAt));
  const tc = (label: string, list: Consult[], level?: 0 | 1): StatRow => ({ label, values: [list.length], ...(level ? { level } : {}), items: list.map((c) => item(c, "Teleconsult", c.createdAt)) });
  const opd = inPeriod.filter((a) => a.type === "OPD_CONSULT");
  tables.push({
    id: "consults", title: "Teleconsults and OPD", columns: ["Count"],
    rows: [
      tc("Teleconsults asked of you", tcIn),
      tc("Closed", tcIn.filter((c) => c.status === "CLOSED"), 1),
      tc("Still open", tcIn.filter((c) => c.status === "OPEN"), 1),
      tc("Moved to another doctor", tcIn.filter((c) => !!c.movedToDoctorName), 1),
      aRow("OPD visits done", opd.filter(isDone), [opd.filter(isDone).length]),
      aRow("OPD visits asked for in the period", newRequests.filter((a) => a.type === "OPD_CONSULT"), [newRequests.filter((a) => a.type === "OPD_CONSULT").length]),
    ],
    note: "Teleconsults are private to each doctor, so only your own are counted.",
  });

  // 14. Therapy cycles.
  const cyc = therapyPlans.flatMap((p) => p.cycles.filter((c) => inR(c.date)).map((c) => ({ p, c })));
  const tRow = (label: string, list: typeof cyc, level?: 0 | 1): StatRow => ({
    label, values: (["DONE", "PLANNED", "POSTPONED", "CANCELLED"] as const).map((s) => list.filter((x) => x.c.status === s).length), ...(level ? { level } : {}),
    items: list.map(({ p, c }) => item(p, `${serviceLabel(p.type)} · cycle ${c.number} · ${CYCLE_STATUS_LABEL[c.status].toLowerCase()}`, c.date)),
  });
  tables.push({
    id: "therapy", title: "Therapy cycles", columns: ["Done", "Planned", "Postponed", "Cancelled"],
    rows: [...(["LU177_PSMA", "LU177_DOTATATE", "I131_THERAPY"] as ServiceType[]).map((t) => tRow(serviceLabel(t), cyc.filter((x) => x.p.type === t))), tRow("All", cyc)],
    note: "Counted on the cycle date in Therapy planning.",
  });

  // 15. Busiest weekdays and days.
  const perDay = new Map<number, Appointment[]>();
  for (const a of done) { const d = Dates.startOfDay(a.dateTime); perDay.set(d, [...(perDay.get(d) ?? []), a]); }
  const wdRows: StatRow[] = [];
  for (let w = 1; w <= 7; w++) {
    const days = [...perDay.entries()].filter(([d]) => ((new Date(d).getDay() + 6) % 7) + 1 === w);
    const list = days.flatMap(([, l]) => l);
    if (w === 7 && !list.length) continue;
    wdRows.push(aRow(DAY_NAMES[w - 1], list, [days.length, list.length, days.length ? fmtDays(Math.round((list.length / days.length) * 10) / 10) : "–"]));
  }
  tables.push({ id: "weekdays", title: "Busiest weekdays", columns: ["Days worked", "Visits done", "Per day"], rows: wdRows });
  const top = [...perDay.entries()].sort((x, y) => y[1].length - x[1].length || x[0] - y[0]).slice(0, 5);
  tables.push({
    id: "topdays", title: "Busiest days", columns: ["Visits done", "PET", "Gamma"],
    rows: top.map(([d, l]) => aRow(Dates.date(d), l, [l.length, l.filter((a) => cat(a.type) === "PET").length, l.filter((a) => cat(a.type) === "GAMMA").length])),
  });

  // Chart: visits done per day (per month for long periods).
  const days = Math.round((range.to - range.from) / DAY);
  const barsBy: "day" | "month" = days > 62 ? "month" : "day";
  const bars: DayBar[] = [];
  if (barsBy === "day") {
    for (let d = range.from; d < range.to; d = Dates.addDays(d, 1)) {
      const l = perDay.get(d) ?? [];
      if (new Date(d).getDay() === 0 && !l.length) continue;
      bars.push({ label: new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short" }), start: d, ...split(l) });
    }
  } else {
    for (let m = new Date(range.from); m.getTime() < range.to; m = new Date(m.getFullYear(), m.getMonth() + 1, 1)) {
      const s = new Date(m.getFullYear(), m.getMonth(), 1).getTime();
      const e = new Date(m.getFullYear(), m.getMonth() + 1, 1).getTime();
      bars.push({ label: new Date(s).toLocaleDateString("en-GB", { month: "short", year: "2-digit" }), start: s, ...split(done.filter((a) => a.dateTime >= s && a.dateTime < e)) });
    }
  }
  return { range, tiles, tables, bars, barsBy };
}

function split(l: Appointment[]) {
  return { pet: l.filter((a) => cat(a.type) === "PET").length, gamma: l.filter((a) => cat(a.type) === "GAMMA").length, other: l.filter((a) => !["PET", "GAMMA"].includes(cat(a.type))).length };
}

const cell = (v: unknown) => { const s = String(v ?? ""); return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const csv = (rows: unknown[][]) => "﻿" + rows.map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";

/** The whole statistics page as one CSV (opens in Excel). Numbers only, no patient names. */
export function statsCsv(s: Stats, made = Date.now()): string {
  const rows: unknown[][] = [["NMConnect statistics"], ["Period", rangeLabel(s.range)], ["Made", Dates.dateTime(made)], []];
  rows.push(["Summary"]);
  for (const t of s.tiles) rows.push([t.label, t.value, t.sub ?? ""]);
  for (const t of s.tables) {
    rows.push([], [t.title], ["", ...t.columns]);
    for (const r of t.rows) rows.push([(r.level ? "   " : "") + r.label, ...r.values]);
    if (t.note) rows.push([t.note]);
  }
  rows.push([], [s.barsBy === "day" ? "Day" : "Month", "PET", "Gamma", "Other"]);
  for (const b of s.bars) rows.push([b.label, b.pet, b.gamma, b.other]);
  return csv(rows);
}

/** The patients behind one row, for staff who opened it. Taking this out of the app goes in the audit log. */
export function drillCsv(title: string, items: DrillItem[]): string {
  return csv([[title], ["Patient", "Hospital ID", "What", "Date"], ...items.map((i) => [i.name, i.hid, i.what, i.when ? Dates.date(i.when) : ""])]);
}

export const statsFileName = (r: StatRange) => {
  const f = (ms: number) => Dates.toInput(ms);
  return `NMConnect-statistics_${f(r.from)}_to_${f(Dates.addDays(r.to, -1))}.csv`;
};
