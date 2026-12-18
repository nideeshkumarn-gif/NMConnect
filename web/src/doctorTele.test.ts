import { describe, expect, test } from "vitest";
import { mappers } from "./data";

describe("separate teleconsultation availability for doctors", () => {
  test("a doctor saved before the change keeps the same on/off and the OPD days for teleconsultations", () => {
    const on = mappers.doctors({ id: "d1", name: "Dr. A", opdDays: [1, 3, 5], availableToday: true, note: "", uid: "u1" });
    expect(on.teleAvailable).toBe(true);
    expect(on.teleDays).toEqual([1, 3, 5]);
    expect(on.teleNote).toBe("");
    const off = mappers.doctors({ id: "d2", name: "Dr. B", opdDays: [2], availableToday: false, note: "On leave", uid: "u2" });
    expect(off.teleAvailable).toBe(false);
  });

  test("a doctor on leave from the clinic can still take teleconsultations on their own days", () => {
    const d = mappers.doctors({ id: "d1", name: "Dr. A", opdDays: [1, 3, 5], availableToday: false, note: "On leave",
      teleAvailable: true, teleDays: [1, 2, 3, 4, 5, 6], teleNote: "", uid: "u1" });
    expect(d.availableToday).toBe(false);
    expect(d.teleAvailable).toBe(true);
    expect(d.teleDays).toEqual([1, 2, 3, 4, 5, 6]);
  });

  test("teleconsultations can be paused while the doctor is in clinic, with a note", () => {
    const d = mappers.doctors({ id: "d1", name: "Dr. A", opdDays: [1], availableToday: true, teleAvailable: false, teleNote: "Back on Monday", teleDays: [], uid: "u1" });
    expect(d.availableToday).toBe(true);
    expect(d.teleAvailable).toBe(false);
    expect(d.teleNote).toBe("Back on Monday");
    expect(d.teleDays).toEqual([1]);
  });
});
