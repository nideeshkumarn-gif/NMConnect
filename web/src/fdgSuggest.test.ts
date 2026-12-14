import { describe, expect, it } from "vitest";
import { suggestFdgDates, score, poolCapacity, rulesFrom, describeRuleChanges, DEFAULT_RULES, type SuggestInput } from "./fdgSuggest";
import { Dates, NO_SCAN_DETAILS, type Appointment, type ScanDay } from "./model";

// Same cases as app/src/test/java/com/nmconnect/data/FdgSuggestTest.kt.
// Mon 14 Dec 2026. FDG runs Mon / Wed / Fri.
const day = (d: number) => new Date(2026, 11, d).getTime();
const MON = day(14), TUE = day(15), WED = day(16), THU = day(17), FRI = day(18), MON2 = day(21);
const fdg: ScanDay = { type: "PET_CT_FDG", weekdays: [1, 3, 5], extraDates: [], closedDates: [], capacity: 0 };

let n = 0;
function appt(p: Partial<Appointment> = {}): Appointment {
  n++;
  return {
    id: `a${String(n).padStart(3, "0")}`, patientId: `u${n}`, patientName: `P${n}`, type: "PET_CT_FDG", dateTime: 0, doctorName: "",
    status: "REQUESTED", notes: "", queueNumber: 0, createdAt: MON, requisitionUrl: "", requisitionName: "", doctorId: "",
    personId: `p${n}`, source: "OPD", priorityReason: "", patientConfirmedAt: 0, ...NO_SCAN_DETAILS, ...p,
  };
}
const booked = (when: number, p: Partial<Appointment> = {}) => appt({ dateTime: Dates.at(when, 8, 30), status: "CONFIRMED", ...p });

function run(waiting: Appointment[], others: Appointment[] = [], extra: Partial<SuggestInput> = {}) {
  const res = suggestFdgDates({ waiting, appointments: [...waiting, ...others], scanDay: fdg, holidays: [], today: MON, ...extra });
  return new Map(res.map((s) => [s.appointmentId, s]));
}

describe("suggestFdgDates", () => {
  it("gives 3 OPD and 3 ward/ICU places a day, then the next FDG day", () => {
    const opd = [1, 2, 3, 4].map(() => appt({ source: "OPD" }));
    const ward = [1, 2, 3].map(() => appt({ source: "WARD" }));
    const s = run([...opd, ...ward]);
    expect(opd.map((a) => s.get(a.id)!.day)).toEqual([WED, WED, WED, FRI]);
    expect(ward.map((a) => s.get(a.id)!.day)).toEqual([WED, WED, WED]);
    expect([...s.values()].every((x) => !x.spill)).toBe(true);
  });

  it("releases unused places to the other pool the day before the scan", () => {
    const opd = [1, 2, 3, 4].map(() => appt({ source: "OPD" }));
    const ward = appt({ source: "WARD" });
    const s = run([...opd, ward], [], { today: TUE });
    expect(opd.map((a) => s.get(a.id)!.day)).toEqual([WED, WED, WED, WED]);
    expect(s.get(opd[3].id)!.spill).toBe(true);
    expect(s.get(ward.id)!.day).toBe(WED);
  });

  it("does not release places more than a day ahead", () => {
    const opd = [1, 2, 3, 4].map(() => appt({ source: "OPD" }));
    const s = run(opd);
    expect(s.get(opd[3].id)!.day).toBe(FRI);
  });

  it("puts ICU before ward patients, whatever the score", () => {
    const ward = [1, 2, 3].map(() => appt({ source: "WARD", petCategory: "FRESH", priorityReason: "Staging before surgery" }));
    const icu = appt({ source: "ICU", petCategory: "FOLLOW_UP" });
    const s = run([...ward, icu]);
    expect(s.get(icu.id)!.day).toBe(WED);
    expect(ward.map((a) => s.get(a.id)!.day).sort()).toEqual([WED, WED, FRI].sort());
  });

  it("orders by category: fresh, recurrence, interim, follow-up", () => {
    const f = appt({ petCategory: "FOLLOW_UP" }), r = appt({ petCategory: "RECURRENCE" }), i = appt({ petCategory: "INTERIM" }), fr = appt({ petCategory: "FRESH" });
    const s = run([f, r, i, fr]);
    expect([fr, r, i].map((a) => s.get(a.id)!.day)).toEqual([WED, WED, WED]);
    expect(s.get(f.id)!.day).toBe(FRI);
  });

  it("counts waiting days and the urgent flag", () => {
    const old = appt({ petCategory: "FOLLOW_UP", createdAt: day(1) }); // 10 + 13
    const fresh = appt({ petCategory: "FRESH" }); // 40
    const urgent = appt({ petCategory: "FOLLOW_UP", priorityReason: "Oncologist asked" }); // 60
    expect(score(old, MON).score).toBe(23);
    expect(score(fresh, MON).score).toBe(40);
    expect(score(urgent, MON).score).toBe(60);
    expect(score(appt({ createdAt: day(14) - 100 * 86_400_000 }), MON).score).toBe(20 + 30);
  });

  it("never plans a ward patient after the expected discharge", () => {
    const full = [1, 2, 3].map(() => booked(WED, { source: "WARD" }));
    const thu = appt({ source: "WARD", dischargeBy: THU });
    const fri = appt({ source: "WARD", dischargeBy: FRI });
    const s = run([thu, fri], full);
    expect(s.get(thu.id)!.day).toBe(0);
    expect(s.get(thu.id)!.problem).toMatch(/before discharge/);
    expect(s.get(fri.id)!.day).toBe(FRI);
  });

  it("skips holidays, closed days, days the patient can't come and their other visits", () => {
    const a = appt({ unavailableDates: [FRI] });
    const b = appt({ notBefore: THU });
    const c = appt();
    const clash = appt({ personId: c.personId, type: "BONE_SCAN", dateTime: Dates.at(WED, 10, 0), status: "CONFIRMED" });
    const s = run([a, b, c], [clash], { holidays: [{ id: "h", date: WED, name: "Holiday" }] });
    expect(s.get(a.id)!.day).toBe(MON2);
    expect(s.get(b.id)!.day).toBe(FRI);
    expect(s.get(c.id)!.day).toBe(FRI);
    const closed = run([appt()], [], { scanDay: { ...fdg, closedDates: [WED] } });
    expect([...closed.values()][0].day).toBe(FRI);
  });

  it("uses extra days opened in the calendar", () => {
    const s = run([appt()], [], { scanDay: { ...fdg, extraDates: [TUE] }, today: MON });
    expect([...s.values()][0].day).toBe(TUE);
  });

  it("counts booked FDG patients and ignores cancelled ones", () => {
    const others = [booked(WED), booked(WED), booked(WED, { status: "CANCELLED" }), booked(WED, { type: "PET_CT_PSMA" })];
    const a = appt(), b = appt();
    const s = run([a, b], others);
    expect([s.get(a.id)!.day, s.get(b.id)!.day]).toEqual([WED, FRI]);
  });

  it("suggests a date only: everyone at 8:30 AM", () => {
    const others = [booked(WED, { dateTime: Dates.at(WED, 8, 30) })];
    const a = appt(), b = appt();
    const s = run([a, b], others);
    expect(s.get(a.id)!.dateTime).toBe(Dates.at(WED, 8, 30));
    expect(s.get(b.id)!.dateTime).toBe(Dates.at(WED, 8, 30));
  });

  it("explains the order in plain words", () => {
    const a = appt({ source: "ICU", petCategory: "FRESH", priorityReason: "surgery next week", dischargeBy: FRI, createdAt: day(13) });
    expect(run([a]).get(a.id)!.reasons).toEqual(["ICU, goes first", "Priority: urgent (surgery next week)", "Fresh case, waiting 1 day", `Going home ${Dates.date(FRI)}`]);
  });

  it("splits a custom day limit in half", () => {
    expect(poolCapacity(6)).toEqual({ OPD: 3, WARD: 3 });
    expect(poolCapacity(8)).toEqual({ OPD: 4, WARD: 4 });
    expect(poolCapacity(5)).toEqual({ OPD: 3, WARD: 2 });
    const opd = [1, 2, 3, 4].map(() => appt());
    const s = run(opd, [], { scanDay: { ...fdg, capacity: 8 } });
    expect(opd.map((a) => s.get(a.id)!.day)).toEqual([WED, WED, WED, WED]);
  });

  it("ignores other scans and planned patients in the waiting list", () => {
    const s = run([appt({ type: "BONE_SCAN" }), booked(WED)]);
    expect(s.size).toBe(0);
  });

  // Settings → FDG planning (round 18).
  it("uses the places per day set by the Admin", () => {
    const rules = rulesFrom({ opdPerDay: 4, wardPerDay: 2 });
    const opd = [1, 2, 3, 4, 5].map(() => appt({ source: "OPD" }));
    const ward = [1, 2, 3].map(() => appt({ source: "WARD" }));
    const s = run([...opd, ...ward], [], { rules });
    expect(opd.map((a) => s.get(a.id)!.day)).toEqual([WED, WED, WED, WED, FRI]);
    expect(ward.map((a) => s.get(a.id)!.day)).toEqual([WED, WED, FRI]);
  });

  it("can switch off sharing unused places, or start sharing earlier", () => {
    const opd = [1, 2, 3, 4].map(() => appt({ source: "OPD" }));
    const off = run(opd, [], { today: TUE, rules: rulesFrom({ spillOver: false }) });
    expect(off.get(opd[3].id)!.day).toBe(FRI);
    const early = run(opd, [], { rules: rulesFrom({ spillDaysBefore: 2 }) });
    expect(early.get(opd[3].id)!.day).toBe(WED);
    expect(early.get(opd[3].id)!.spill).toBe(true);
  });

  it("uses the Admin's points and reporting time", () => {
    const rules = rulesFrom({ followUp: 60, perWaitDay: 2, maxWaitPoints: 10, urgent: 5, reportTime: "09:15" });
    const f = appt({ petCategory: "FOLLOW_UP" }), r = appt({ petCategory: "RECURRENCE" }), i = appt({ petCategory: "INTERIM" }), fr = appt({ petCategory: "FRESH" });
    const s = run([fr, r, i, f], [], { rules });
    expect(s.get(f.id)!.day).toBe(WED);
    expect(s.get(i.id)!.day).toBe(FRI);
    expect(s.get(f.id)!.dateTime).toBe(Dates.at(WED, 9, 15));
    expect(score(appt({ petCategory: "FOLLOW_UP", createdAt: day(1) }), MON, rules).score).toBe(60 + 10);
    expect(score(appt({ petCategory: "FOLLOW_UP", createdAt: day(12), priorityReason: "x" }), MON, rules).score).toBe(60 + 4 + 5);
  });

  it("can treat ICU like ward patients", () => {
    const ward = [1, 2, 3].map(() => appt({ source: "WARD", petCategory: "FRESH" }));
    const icu = appt({ source: "ICU", petCategory: "FOLLOW_UP" });
    const s = run([...ward, icu], [], { rules: rulesFrom({ icuFirst: false }) });
    expect(s.get(icu.id)!.day).toBe(FRI);
    expect(s.get(icu.id)!.reasons[0]).not.toBe("ICU, goes first");
  });

  it("falls back to defaults, or to an old day limit, and keeps values in range", () => {
    expect(rulesFrom(null)).toEqual(DEFAULT_RULES);
    expect(rulesFrom(null, { ...fdg, capacity: 5 })).toMatchObject({ opdPerDay: 3, wardPerDay: 2 });
    expect(rulesFrom({ opdPerDay: 2 }, { ...fdg, capacity: 8 })).toMatchObject({ opdPerDay: 2, wardPerDay: 3 });
    expect(rulesFrom({ opdPerDay: -4, urgent: 9999, reportTime: "25:00", fresh: "x", spillOver: "no" }))
      .toMatchObject({ opdPerDay: 0, urgent: 200, reportTime: "08:30", fresh: 40, spillOver: true });
    expect(describeRuleChanges(DEFAULT_RULES, { ...DEFAULT_RULES, opdPerDay: 4, spillOver: false }))
      .toBe("OPD places 3 → 4; Share unused places on → off");
  });
});
