import { describe, expect, it } from "vitest";
import { Messages, shouldSayOpen, withoutRemovedHolidays } from "./model";

const note = (title: string, body: string) => ({ userId: "", title, body });

describe("holiday messages", () => {
  it("hides the message of a removed holiday and keeps the rest", () => {
    const xmas = { date: new Date(2026, 11, 25).getTime(), name: "Christmas" };
    const kept = note(...Messages.holiday(xmas.date, xmas.name));
    const removed = note(...Messages.holiday(new Date(2026, 11, 21).getTime(), "Adm day"));
    const other = note("Hello", "Something else");
    expect(withoutRemovedHolidays([kept, removed, other], [xmas])).toEqual([kept, other]);
  });
  it("matches a September message written by the app", () => {
    const h = { date: new Date(2026, 8, 4).getTime(), name: "Adm day" };
    expect(withoutRemovedHolidays([note("A small heads-up", "We're closed on Fri, 4 Sep 2026 (Adm day).")], [h])).toHaveLength(1);
  });
  it("says open again only for a coming weekday that no other holiday covers", () => {
    const today = new Date(2026, 11, 15).getTime();
    const monday = { date: new Date(2026, 11, 21).getTime() };
    expect(shouldSayOpen(monday, [], today)).toBe(true);
    expect(shouldSayOpen(monday, [monday], today)).toBe(false);
    expect(shouldSayOpen({ date: new Date(2026, 11, 14).getTime() }, [], today)).toBe(false);
    expect(shouldSayOpen({ date: new Date(2026, 11, 20).getTime() }, [], today)).toBe(false);
  });
  it("hides the open-again message once the day is a holiday again", () => {
    const day = new Date(2026, 11, 21).getTime();
    const open = note(...Messages.openAfterAll(day, "Adm day"));
    expect(withoutRemovedHolidays([open], [])).toEqual([open]);
    expect(withoutRemovedHolidays([open], [{ date: day, name: "Adm day" }])).toEqual([]);
  });
});
