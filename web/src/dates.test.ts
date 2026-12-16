import { describe, expect, it } from "vitest";
import { Dates } from "./model";

// Date boxes are always day first (dd/mm/yyyy), whatever the computer's language.
describe("day-first date boxes", () => {
  it("shows a stored day as dd/mm/yyyy", () => {
    expect(Dates.isoToDmy("2027-01-31")).toBe("31/01/2027");
    expect(Dates.isoToDmy("")).toBe("");
  });

  it("reads a typed day as day, month, year", () => {
    expect(Dates.dmyToIso("31/01/2027")).toBe("2027-01-31");
    expect(Dates.dmyToIso("1/2/2027")).toBe("2027-02-01");
    expect(Dates.dmyToIso("01-02-2027")).toBe("2027-02-01");
    expect(Dates.dmyToIso("05.12.2026")).toBe("2026-12-05");
    // 01/31/2027 is month first: not a day here.
    expect(Dates.dmyToIso("01/31/2027")).toBe("");
    expect(Dates.dmyToIso("29/02/2027")).toBe("");
    expect(Dates.dmyToIso("29/02/2028")).toBe("2028-02-29");
    expect(Dates.dmyToIso("31/01/27")).toBe("");
    expect(Dates.dmyToIso("")).toBe("");
  });

  it("adds the slashes while digits are typed", () => {
    expect(Dates.typedDmy("3")).toBe("3");
    expect(Dates.typedDmy("31")).toBe("31");
    expect(Dates.typedDmy("310")).toBe("31/0");
    expect(Dates.typedDmy("3101")).toBe("31/01");
    expect(Dates.typedDmy("31012027")).toBe("31/01/2027");
    expect(Dates.typedDmy("31/01/2027")).toBe("31/01/2027");
    expect(Dates.typedDmy("31-01-2027")).toBe("31/01/2027");
    expect(Dates.typedDmy("31/")).toBe("31/");
  });

  it("round-trips with the stored form", () => {
    for (const iso of ["2026-12-16", "2027-01-31", "2028-02-29"]) expect(Dates.dmyToIso(Dates.isoToDmy(iso))).toBe(iso);
  });
});
