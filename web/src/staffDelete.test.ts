import { describe, expect, it } from "vitest";
import { Staff, staffDeleteBlock } from "./backend";
import { DemoDriver } from "./demoDriver";
import type { AuditEntry, Row } from "./backend";

const wrong = { uid: "s8", name: "Anil Joseph", email: "anil.joseph@gmial.com", role: "STAFF", admin: false, mustChangePassword: true };

describe("Admin deletes a wrong staff entry", () => {
  it("allows only never-signed-in, non-Admin entries that aren't you", () => {
    expect(staffDeleteBlock(wrong, "s1")).toBe("");
    expect(staffDeleteBlock({ ...wrong, role: "FORMER_STAFF" }, "s1")).toBe("");
    expect(staffDeleteBlock(wrong, "s8")).not.toBe("");
    expect(staffDeleteBlock({ ...wrong, admin: true }, "s1")).not.toBe("");
    expect(staffDeleteBlock({ ...wrong, mustChangePassword: false }, "s1")).not.toBe("");
    expect(staffDeleteBlock({ ...wrong, role: "PATIENT" }, "s1")).not.toBe("");
  });

  it("removes the entry and writes the access log", async () => {
    const d = new DemoDriver();
    await d.signIn("staff@demo", "x");
    const staff = new Staff(d);
    await staff.deleteStaff(wrong);
    let people: Row[] = [];
    d.listenStaff((r) => { people = r; }, () => undefined, true)();
    expect(people.some((r) => r.uid === "s8")).toBe(false);
    let log: AuditEntry[] = [];
    d.listenAudit(10, (r) => { log = r; });
    await Promise.resolve();
    expect(log.some((r) => r.action === "DELETE_STAFF" && String(r.detail).includes("Anil Joseph"))).toBe(true);
  });

  it("refuses someone who has signed in", async () => {
    const d = new DemoDriver();
    await d.signIn("staff@demo", "x");
    await expect(new Staff(d).deleteStaff({ ...wrong, uid: "s4", mustChangePassword: false })).rejects.toThrow();
  });
});

import { cleanCustomTitle, staffRoleLabel, withTitle } from "./staffRoles";

describe("custom job titles", () => {
  it("shows listed keys by label and custom titles exactly as typed", () => {
    expect(staffRoleLabel("TECHNOLOGIST")).toBe("Technologist");
    expect(staffRoleLabel("Medical physicist")).toBe("Medical physicist");
    expect(staffRoleLabel("HOD")).toBe("HOD");
    expect(withTitle("Dr. Rao", "Head of Department")).toBe("Dr. Rao · Head of Department");
  });
  it("tidies a typed title", () => {
    expect(cleanCustomTitle("  Medical   physicist ")).toBe("Medical physicist");
    expect(cleanCustomTitle("x".repeat(60)).length).toBe(40);
  });
});
