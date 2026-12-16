import { describe, expect, test } from "vitest";
import { AuditText, stamp } from "./auditLog";

const at = (y: number, mo: number, d: number, h: number, mi: number) => new Date(y, mo - 1, d, h, mi).getTime();
const visit = { patientName: "Samir Kumar Chatterjee", type: "BONE_SCAN" as const, dateTime: at(2026, 12, 18, 9, 30) };

describe("access log text", () => {
  test("dates are day first, with the time", () => {
    expect(stamp(at(2026, 12, 18, 9, 30))).toBe("18/12/2026, 9:30 AM");
    expect(stamp(at(2027, 1, 5, 14, 0))).toBe("05/01/2027, 2:00 PM");
    expect(stamp(at(2027, 1, 5, 0, 5))).toBe("05/01/2027, 12:05 AM");
    expect(stamp(at(2027, 1, 5, 12, 0))).toBe("05/01/2027, 12:00 PM");
    expect(stamp(0)).toBe("no date yet");
  });
  test("each entry starts with the patient's name", () => {
    expect(AuditText.booked(visit)).toMatch(/^Samir Kumar Chatterjee: .+ on 18\/12\/2026, 9:30 AM$/);
    expect(AuditText.moved(visit, at(2026, 12, 21, 10, 30), "machine service")).toMatch(/moved from 18\/12\/2026, 9:30 AM to 21\/12\/2026, 10:30 AM\. Reason: machine service$/);
    expect(AuditText.moved(visit, at(2026, 12, 21, 10, 30))).not.toContain("Reason");
    expect(AuditText.unplanned(visit)).toMatch(/taken off 18\/12\/2026, 9:30 AM$/);
    expect(AuditText.waitlisted(visit)).toMatch(/, no date yet$/);
    expect(AuditText.status(visit, "CHECKED_IN")).toMatch(/, now Checked in$/);
    expect(AuditText.status(visit, "CANCELLED")).not.toContain("now");
    expect(AuditText.answered({ patientName: "Asha Roy", appointmentLabel: "Bone scan", kind: "RESCHEDULE" }, true)).toBe("Asha Roy: Reschedule (Bone scan), approved");
  });
});
