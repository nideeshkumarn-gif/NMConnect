import { describe, expect, it } from "vitest";
import type { Appointment, Person, Report } from "./model";
import { Dates } from "./model";
import { computeStats, daysBetween, drillCsv, median, presetRange, statsCsv, within90 } from "./stats";

const day = (y: number, m: number, d: number, h = 9) => new Date(y, m - 1, d, h).getTime();
const appt = (o: Partial<Appointment>): Appointment => ({
  id: "a", patientId: "", patientName: "Asha Rana", type: "BONE_SCAN", dateTime: 0, doctorName: "", status: "COMPLETED", notes: "", queueNumber: 0, createdAt: 0,
  requisitionUrl: "", requisitionName: "", doctorId: "", personId: "p1", source: "OPD", priorityReason: "", patientConfirmedAt: 0, diagnosis: "", indication: "",
  referrerName: "", referrerRank: "", referrerSpeciality: "", previousScanId: "", petCategory: "", ...o,
});
const person = (o: Partial<Person>): Person => ({
  id: "p1", accountId: "", name: "Asha Rana", sex: "FEMALE", age: 50, mobility: "WALKING", category: "VETERAN", servingName: "", servingRank: "", relation: "SELF",
  mobile: "9000000001", hospitalId: "NM-1", createdAt: 0, serviceNumber: "", unit: "", ...o,
});
const report = (o: Partial<Report>): Report => ({
  id: "r", patientId: "", appointmentId: "a", title: "Bone scan", summary: "", fileUrl: "", readyAt: 0, patientName: "Asha Rana", personId: "p1", type: "BONE_SCAN",
  collectedAt: 0, collectedBy: "", collectedByMobile: "", openedAt: 0, archivedAt: 0, archivedIn: "", reRequestedAt: 0, ...o,
});
const empty = { appointments: [], reports: [], people: [], changeRequests: [], openSlots: [], followUps: [], followUpRequests: [], therapyPlans: [], myConsults: [] };
const dec = { from: day(2026, 12, 1, 0), to: day(2026, 12, 15, 0) };
const table = (s: ReturnType<typeof computeStats>, id: string) => s.tables.find((t) => t.id === id)!;
const row = (s: ReturnType<typeof computeStats>, id: string, label: string) => table(s, id).rows.find((r) => r.label === label)!;

describe("statistics", () => {
  it("median, 9 in 10 and days between", () => {
    expect(median([5, 1, 3])).toBe(3);
    expect(median([1, 2, 3, 4])).toBe(2.5);
    expect(median([])).toBeNull();
    expect(within90([1, 2, 3, 4, 5, 6, 7, 8, 9, 30])).toBe(9);
    expect(daysBetween(day(2026, 12, 7, 23), day(2026, 12, 9, 1))).toBe(2);
  });

  it("presets", () => {
    const today = day(2026, 12, 16, 0); // a Wednesday
    expect(presetRange("WEEK", today)).toEqual({ from: day(2026, 12, 14, 0), to: day(2026, 12, 17, 0) });
    expect(presetRange("LAST_MONTH", today)).toEqual({ from: day(2026, 11, 1, 0), to: day(2026, 12, 1, 0) });
    expect(presetRange("TODAY", today).to - today).toBe(86_400_000);
  });

  it("counts done, no-shows, waits and categories only inside the period", () => {
    const appointments = [
      appt({ id: "a1", dateTime: day(2026, 12, 3), createdAt: day(2026, 11, 29), status: "REPORT_READY" }),
      appt({ id: "a2", type: "PET_CT_FDG", dateTime: day(2026, 12, 4), createdAt: day(2026, 12, 1), petCategory: "FRESH", source: "WARD", personId: "p2", referrerSpeciality: "Oncology" }),
      appt({ id: "a3", dateTime: day(2026, 12, 5), status: "NO_SHOW", personId: "p2" }),
      appt({ id: "a4", dateTime: day(2026, 11, 20) }), // before the period
      appt({ id: "a5", dateTime: 0, status: "REQUESTED", createdAt: day(2026, 12, 2) }), // waiting
    ];
    const people = [person({}), person({ id: "p2", name: "Om Das", sex: "MALE", category: "SERVICE", age: 70 })];
    const s = computeStats({ ...empty, appointments, people }, dec, day(2026, 12, 14));
    expect(s.tiles[0].value).toBe("2");
    expect(row(s, "types", "All").values).toEqual([3, 2, 1, 0]);
    expect(row(s, "types", "FDG PET-CT").values).toEqual([1, 1, 0, 0]);
    expect(row(s, "category", "Veteran").values).toEqual([1, 1]);
    expect(row(s, "category", "Serving").values).toEqual([1, 1]);
    expect(row(s, "sexage", "Age 65 and over").values).toEqual([1, 1]);
    expect(row(s, "wait", "All scans").values).toEqual([2, "3.5", "3.5", "4"]);
    expect(row(s, "source", "Ward").values[1]).toBe(1);
    expect(row(s, "petcat", "Fresh case").values).toEqual([1, "100%"]);
    expect(table(s, "wait").note).toContain("1 request, the oldest 12 days");
    expect(row(s, "dna", "All").values).toEqual([3, 1, "33%", 0, "0%"]);
  });

  it("report turnaround, opened and collected", () => {
    const appointments = [appt({ id: "a1", dateTime: day(2026, 12, 3), status: "REPORT_READY" })];
    const reports = [
      report({ id: "r1", appointmentId: "a1", readyAt: day(2026, 12, 5, 15), patientId: "u1", openedAt: day(2026, 12, 6), collectedAt: day(2026, 12, 9) }),
      report({ id: "r2", appointmentId: "", readyAt: day(2026, 12, 6, 15) }),
    ];
    const s = computeStats({ ...empty, appointments, reports, people: [person({})] }, dec);
    expect(row(s, "reports", "Reports ready").values).toEqual([2, "100%", "2"]);
    expect(row(s, "reports", "Opened by the patient in the app").values).toEqual([1, "100%", "1"]);
    expect(row(s, "reports", "Hard copy collected").values).toEqual([1, "50%", "4"]);
    expect(row(s, "reports", "Hard copy collected").items![0].hid).toBe("NM-1");
  });

  it("CSV has numbers and no names; the drill-down CSV has names", () => {
    const appointments = [appt({ id: "a1", dateTime: day(2026, 12, 3) })];
    const s = computeStats({ ...empty, appointments, people: [person({})] }, dec);
    const csv = statsCsv(s);
    expect(csv).toContain("Scans, therapy and OPD by type");
    expect(csv).not.toContain("Asha");
    expect(csv).not.toContain("9000000001");
    expect(drillCsv("Bone", row(s, "types", "All").items!)).toContain("Asha Rana,NM-1");
  });

  it("chart is per day for a month, per month for a year", () => {
    expect(computeStats(empty, dec).barsBy).toBe("day");
    expect(computeStats(empty, { from: day(2026, 1, 1, 0), to: day(2026, 12, 15, 0) }).bars.length).toBe(12);
    expect(computeStats(empty, { from: Dates.today(), to: Dates.addDays(Dates.today(), 1) }).tables.length).toBeGreaterThan(10);
  });
});
