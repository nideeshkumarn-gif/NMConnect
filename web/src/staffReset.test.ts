import { describe, expect, it } from "vitest";
import { Staff } from "./backend";
import { DemoDriver } from "./demoDriver";
import type { AuditEntry } from "./backend";

describe("Admin password reset for staff", () => {
  it("logs a reset for a current staff login", async () => {
    const d = new DemoDriver();
    await d.signIn("staff@demo", "x");
    const staff = new Staff(d);
    await staff.resetStaffPassword({ name: "Arun Kumar", email: "Arun@Example.com ", role: "STAFF" });
    let rows: AuditEntry[] = [];
    d.listenAudit(10, (r) => { rows = r; });
    await Promise.resolve();
    expect(rows.some((r) => r.action === "STAFF_CHANGE" && String(r.detail).includes("Arun Kumar: password reset email sent (arun@example.com)"))).toBe(true);
  });

  it("refuses patient accounts, removed staff and blank emails", async () => {
    const d = new DemoDriver();
    await d.signIn("staff@demo", "x");
    const staff = new Staff(d);
    await expect(staff.resetStaffPassword({ name: "P", email: "p@x.in", role: "PATIENT" })).rejects.toThrow();
    await expect(staff.resetStaffPassword({ name: "F", email: "f@x.in", role: "FORMER_STAFF" })).rejects.toThrow();
    await expect(staff.resetStaffPassword({ name: "B", email: " ", role: "STAFF" })).rejects.toThrow();
  });
});
