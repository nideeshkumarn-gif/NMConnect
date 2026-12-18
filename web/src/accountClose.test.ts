import { describe, expect, it } from "vitest";
import { canRestore, closedKey, markClosed, reactivationMail, restoreAccount, toClosed, type ClosedAccount } from "./accountClose";
import { Staff } from "./backend";
import { DemoDriver } from "./demoDriver";
import type { Person } from "./model";


/** A patient (old login "old") with a profile, a scan, a report, a file and a message, then closed. */
async function closedPatient(d: DemoDriver) {
  await d.set("users", "old", { uid: "old", name: "Ravi Menon", email: "Ravi@X.in", phone: "9000000007", role: "PATIENT", hospitalId: "" });
  await d.set("people", "po", { accountId: "old", name: "Ravi Menon", relation: "SELF", mobile: "9000000007", hospitalId: "H7", createdAt: 1000 });
  await d.set("people", "pm", { accountId: "old", name: "Kamala Menon", relation: "MOTHER", createdAt: 1100 });
  await d.set("appointments", "a1", { patientId: "old", personId: "po", type: "BONE_SCAN", status: "COMPLETED" });
  await d.set("reports", "r1", { patientId: "old", appointmentId: "a1" });
  await d.set("files", "f1", { patientId: "old", name: "form.pdf" });
  await d.set("notifications", "n1", { userId: "old", title: "Report ready" });
  await d.set("notifications", "all", { userId: "", title: "Holiday" });
  await markClosed(d, { uid: "old", email: "Ravi@X.in", name: "Ravi Menon" }, 2000);
}

describe("closing an app account", () => {
  it("keeps every record, marks the profiles closed and remembers the email", async () => {
    const d = new DemoDriver();
    await closedPatient(d);
    const c = toClosed(await d.get("closedAccounts", "ravi@x.in"))!;
    expect(c).toMatchObject({ uid: "old", email: "ravi@x.in", name: "Ravi Menon", closedAt: 2000, restoredTo: "" });
    expect(await d.get("people", "po")).toMatchObject({ accountId: "old", accountClosedAt: 2000, accountEmail: "ravi@x.in" });
    expect(await d.get("people", "pm")).toMatchObject({ accountClosedAt: 2000 });
    expect(await d.get("appointments", "a1")).toMatchObject({ patientId: "old" });
    expect(await d.get("users", "old")).toMatchObject({ closedAt: 2000 });
  });

  it("can be undone when removing the login fails", async () => {
    const d = new DemoDriver();
    await d.set("users", "u", { uid: "u", email: "a@b.in", role: "PATIENT" });
    await d.set("people", "p", { accountId: "u", name: "A", relation: "SELF" });
    const undo = await markClosed(d, { uid: "u", email: "a@b.in", name: "A" }, 5);
    await undo();
    expect(await d.get("closedAccounts", "a@b.in")).toBeNull();
    expect(await d.get("people", "p")).toMatchObject({ accountClosedAt: 0 });
    expect(await d.get("users", "u")).toMatchObject({ closedAt: 0 });
  });

  it("a mobile-number login (no email) leaves no closed-account record", async () => {
    const d = new DemoDriver();
    await d.set("users", "m", { uid: "m", email: "", role: "PATIENT" });
    await d.set("people", "pm1", { accountId: "m", name: "B", relation: "SELF" });
    await markClosed(d, { uid: "m", email: "", name: "B" }, 9);
    expect(await d.query("closedAccounts", "uid", "m")).toEqual([]);
    expect(await d.get("people", "pm1")).toMatchObject({ accountClosedAt: 9, accountEmail: "" });
  });
});

describe("restoring", () => {
  const closed = (extra: Partial<ClosedAccount> = {}): ClosedAccount => ({
    email: "ravi@x.in", uid: "old", name: "Ravi", closedAt: 2000, restoredTo: "", restoredAt: 0, reactivatedAt: 0, reactivatedByName: "", ...extra,
  });

  it("is offered only to a different login, once, until it is done", () => {
    expect(canRestore(closed(), "new")).toBe(true);
    expect(canRestore(closed(), "old")).toBe(false);
    expect(canRestore(closed({ restoredTo: "someone" }), "new")).toBe(false);
    expect(canRestore(closed({ restoredTo: "new" }), "new")).toBe(true); // stopped half way: can finish
    expect(canRestore(closed({ restoredTo: "new" }), "new", 3000)).toBe(false);
    expect(canRestore(null, "new")).toBe(false);
    expect(closedKey("  Ravi@X.IN ")).toBe("ravi@x.in");
  });

  it("moves the records and profiles to the new login and folds the fresh profile", async () => {
    const d = new DemoDriver();
    await closedPatient(d);
    // The patient signs up again with the same Google account; the sign-up made a fresh "self" profile.
    await d.set("users", "new", { uid: "new", email: "ravi@x.in", role: "PATIENT" });
    await d.set("people", "pn", { accountId: "new", name: "Ravi M", relation: "SELF", createdAt: 3000 });
    const c = toClosed(await d.get("closedAccounts", "ravi@x.in"))!;
    const r = await restoreAccount(d, { uid: "new" }, c, null, 4000);
    expect(r).toEqual({ records: 4, profiles: 2, folded: 1 });
    expect(await d.get("closedAccounts", "ravi@x.in")).toMatchObject({ restoredTo: "new", restoredAt: 4000 });
    expect(await d.get("users", "new")).toMatchObject({ restoredFrom: "old", restoreDoneAt: 4000 });
    for (const [col, id] of [["appointments", "a1"], ["reports", "r1"], ["files", "f1"]] as const) {
      expect(await d.get(col, id)).toMatchObject({ patientId: "new" });
    }
    expect(await d.get("notifications", "n1")).toMatchObject({ userId: "new" });
    expect(await d.get("notifications", "all")).toMatchObject({ userId: "" });
    expect(await d.get("people", "po")).toMatchObject({ accountId: "new", accountClosedAt: 0, restoredAt: 4000 });
    expect(await d.get("people", "pm")).toMatchObject({ accountId: "new" });
    expect(await d.get("people", "pn")).toMatchObject({ mergedInto: "po" });
    // A second login with the same email can't take them again.
    await expect(restoreAccount(d, { uid: "third" }, toClosed(await d.get("closedAccounts", "ravi@x.in"))!, null)).rejects.toThrow(/another login/);
  });

  it("leaves the fresh profile alone when something was already booked under it", async () => {
    const d = new DemoDriver();
    await closedPatient(d);
    await d.set("users", "new", { uid: "new", role: "PATIENT" });
    await d.set("people", "pn", { accountId: "new", name: "Ravi", relation: "SELF", createdAt: 3000 });
    await d.set("appointments", "a2", { patientId: "new", personId: "pn", type: "OPD_CONSULT" });
    const r = await restoreAccount(d, { uid: "new" }, toClosed(await d.get("closedAccounts", "ravi@x.in"))!, null, 4000);
    expect(r.folded).toBe(0);
    expect((await d.get("people", "pn"))?.mergedInto ?? "").toBe("");
  });

  it("a first Google sign-in can restore before making a profile", async () => {
    const d = new DemoDriver();
    await closedPatient(d);
    const c = toClosed(await d.get("closedAccounts", "ravi@x.in"))!;
    await restoreAccount(d, { uid: "g1" }, c, { uid: "g1", name: "Ravi Menon", email: "ravi@x.in", role: "PATIENT" }, 4000);
    expect(await d.get("users", "g1")).toMatchObject({ role: "PATIENT", restoredFrom: "old", restoreDoneAt: 4000 });
    expect((await d.query("people", "accountId", "g1")).map((p) => p.id).sort()).toEqual(["pm", "po"]);
  });
});

describe("staff reactivate", () => {
  it("marks the account reactivated, writes the access log, and sends nothing", async () => {
    const d = new DemoDriver();
    await d.signIn("staff@demo", "x");
    await closedPatient(d);
    const before = (await d.query("notifications", "userId", "old")).length;
    const p = (await d.get("people", "po")) as unknown as Person;
    await new Staff(d).reactivateAccount({ ...p, id: "po" });
    expect(await d.get("closedAccounts", "ravi@x.in")).toMatchObject({ reactivatedBy: "s1" });
    expect(Number((await d.get("closedAccounts", "ravi@x.in"))?.reactivatedAt)).toBeGreaterThan(0);
    expect(await d.get("people", "pm")).toMatchObject({ accountReactivatedByName: "Dept. Front Desk" });
    expect((await d.query("notifications", "userId", "old")).length).toBe(before);
  });

  it("refuses an account that isn't closed", async () => {
    const d = new DemoDriver();
    await d.signIn("staff@demo", "x");
    await expect(new Staff(d).reactivateAccount({ id: "p", accountId: "u", name: "A" } as Person)).rejects.toThrow(/isn't closed/);
  });

  it("writes an email with both app links for staff to send themselves", () => {
    const m = reactivationMail("Ravi Menon", "ravi@x.in");
    expect(m.to).toBe("ravi@x.in");
    expect(m.body).toContain("Dear Ravi Menon,");
    expect(m.body).toContain("NMConnect.apk");
    expect(m.body).toContain("/patient/");
    expect(m.body).toContain("same email or Google account as before (ravi@x.in)");
    expect(m.href.startsWith("mailto:ravi%40x.in?subject=")).toBe(true);
  });
});
