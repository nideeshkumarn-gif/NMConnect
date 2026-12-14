import { describe, expect, it } from "vitest";
import { Staff, type Row } from "./backend";
import { DemoDriver } from "./demoDriver";
import { appAccounts, candidatesFor, fillBlanks, linkSuggestions, mobileKey, nameMatch, searchAccounts } from "./linking";
import type { Person, UserProfile } from "./model";
import { mappers } from "./data";

const person = (id: string, accountId: string, name: string, extra: Partial<Person> = {}): Person => ({
  id, accountId, name, sex: "MALE", age: 58, mobility: "WALKING", category: "VETERAN", servingName: "", servingRank: "", relation: "SELF",
  mobile: "", hospitalId: "", createdAt: 0, serviceNumber: "", unit: "", ...extra,
});
const user = (uid: string, email: string, phone = ""): UserProfile => ({ uid, name: email, email, phone, role: "PATIENT", hospitalId: "" });

describe("matching helpers", () => {
  it("compares mobiles by their last 10 digits", () => {
    expect(mobileKey("+91 90000 01101")).toBe("9000001101");
    expect(mobileKey("09000001101")).toBe("9000001101");
    expect(mobileKey("12345")).toBe("");
  });
  it("compares names in any order, ignoring titles", () => {
    expect(nameMatch("Ravi Menon", "menon ravi")).toBe("same");
    expect(nameMatch("Sub (Retd) Ravi Menon", "Ravi Menon")).toBe("same");
    expect(nameMatch("Ravi Menon", "Ravi Kumar Menon")).toBe("similar");
    expect(nameMatch("Ravi Menon", "Ravi Menan")).toBe("similar");
    expect(nameMatch("Kamala Menon", "Ravi Menon")).toBe("different");
    expect(nameMatch("Ravi Menon", "Kamala Devi")).toBe("different");
  });
});

describe("link suggestions", () => {
  const rec = person("r1", "", "Ravi Menon", { addedByStaff: true, mobile: "09000000007" });
  const mother = person("r2", "", "Kamala Menon", { addedByStaff: true, mobile: "+91 90000 00007", age: 81, sex: "FEMALE", relation: "MOTHER" });
  const other = person("r3", "", "Asha Roy", { addedByStaff: true, mobile: "+91 98888 00000" });
  const app = person("p7", "u7", "Ravi Menon", { mobile: "+91 90000 00007" });
  const users = [user("u7", "ravi@x.in", "+919000000007"), user("u8", "asha@x.in")];

  it("suggests the account with the same mobile, and the profile with the same name", () => {
    const [c] = candidatesFor(rec, appAccounts([rec, app], users));
    expect(c.account.uid).toBe("u7");
    expect(c.best?.id).toBe("p7");
    expect(c.strong).toBe(true);
    expect(c.reasons).toContain("Same mobile number");
  });
  it("a relative sharing the mobile is suggested, but as a new profile with a warning", () => {
    const [c] = candidatesFor(mother, appAccounts([mother, app], users));
    expect(c.account.uid).toBe("u7");
    expect(c.best).toBeNull();
    expect(c.strong).toBe(false);
    expect(c.warnings[0]).toMatch(/relative/);
  });
  it("flags an age clash so staff ask before linking", () => {
    const [c] = candidatesFor({ ...rec, age: 30 }, appAccounts([app], users));
    expect(c.strong).toBe(false);
    expect(c.warnings.join()).toMatch(/Age differs/);
  });
  it("lists only reception records not yet linked, that have a likely account", () => {
    const linked = { ...rec, id: "r9", mergedInto: "p7", linkedAccountId: "u7" };
    const list = linkSuggestions([rec, mother, other, app, linked], users);
    expect(list.map((x) => x.rec.id).sort()).toEqual(["r1", "r2"]);
  });
  it("staff can search accounts by email, part of a mobile or name (typo in the register)", () => {
    expect(searchAccounts("ravi@", [app], users).map((a) => a.uid)).toEqual(["u7"]);
    expect(searchAccounts("00007", [app], users).map((a) => a.uid)).toEqual(["u7"]);
    expect(searchAccounts("asha", [app], users).map((a) => a.uid)).toEqual(["u8"]);
    expect(searchAccounts("ra", [app], users)).toEqual([]);
  });
  it("only fills blanks on the app profile, never overwrites", () => {
    expect(fillBlanks(person("p", "u", "A", { hospitalId: "H1" }), person("r", "", "A", { hospitalId: "H2", unit: "4 Sikh" }))).toEqual({ unit: "4 Sikh" });
  });
});

/** Staff + demo data, signed in as staff@demo. */
async function setup() {
  const d = new DemoDriver();
  await d.signIn("staff@demo", "x");
  const staff = new Staff(d);
  const rows = async (col: Parameters<DemoDriver["query"]>[0], field: string, value: string) => d.query(col, field, value);
  const people = async () => (await new Promise<Row[]>((res) => { const stop = d.listen("people", (r) => { res(r); queueMicrotask(() => stop()); }, () => res([])); })).map(mappers.people);
  return { d, staff, rows, people };
}

describe("link and unlink (demo data)", () => {
  it("merges Ravi's reception record into his app profile, moves scans and report, tells him, logs it", async () => {
    const { d, staff, rows, people } = await setup();
    const all = await people();
    const rec = all.find((p) => p.id === "x120")!;
    const into = all.find((p) => p.id === "pp7")!;
    const moved = await staff.linkPerson(rec, { uid: "s7", email: "ravi@demo", name: "Ravi Menon" }, into);
    expect(moved).toBe(2); // bone scan + its report
    const appt = (await d.get("appointments", "x20"))!;
    expect([appt.patientId, appt.personId, appt.linkedFromPersonId]).toEqual(["s7", "pp7", "x120"]);
    expect((await d.get("reports", "rep9"))!.patientId).toBe("s7");
    const recAfter = (await d.get("people", "x120"))!;
    expect([recAfter.accountId, recAfter.mergedInto, recAfter.linkedAccountId]).toEqual(["", "pp7", "s7"]);
    expect((await d.get("people", "pp7"))!.hospitalId).toBe("NM-2026-0120"); // blank filled from the register
    const notes = await rows("notifications", "userId", "s7");
    expect(notes[0].title).toBe("Your earlier records are now in the app");
    expect(String(notes[0].body)).toContain("1 visit and 1 report");
    // Can't link twice.
    await expect(staff.linkPerson(rec, { uid: "s7", email: "", name: "" }, into)).rejects.toThrow(/already linked/);
  });

  it("unlink puts everything back, including a report made after the link", async () => {
    const { d, staff, rows, people } = await setup();
    let all = await people();
    await staff.linkPerson(all.find((p) => p.id === "x120")!, { uid: "s7", email: "ravi@demo", name: "Ravi Menon" }, all.find((p) => p.id === "pp7")!);
    // A report arrives from the reporting app after the link (patientId from the appointment, no linkedFromPersonId).
    await d.add("reports", { patientId: "s7", personId: "pp7", appointmentId: "x20", title: "Addendum", fileUrl: "" });
    all = await people();
    await staff.unlinkPerson(all.find((p) => p.id === "x120")!);
    const appt = (await d.get("appointments", "x20"))!;
    expect([appt.patientId, appt.personId, appt.linkedFromPersonId]).toEqual(["", "x120", ""]);
    expect((await rows("reports", "patientId", "s7"))).toEqual([]);
    const rec = (await d.get("people", "x120"))!;
    expect([rec.accountId, rec.mergedInto, rec.linkedAccountId]).toEqual(["", "", ""]);
    const notes = await rows("notifications", "userId", "s7");
    expect(notes.map((n) => n.title)).toContain("We've corrected your records");
  });

  it("a relative on the same mobile becomes a new family profile on the account", async () => {
    const { d, staff, people } = await setup();
    const mother = (await people()).find((p) => p.id === "x121")!;
    await staff.linkPerson(mother, { uid: "s7", email: "ravi@demo", name: "Ravi Menon" }, null);
    const rec = (await d.get("people", "x121"))!;
    expect([rec.accountId, rec.mergedInto]).toEqual(["s7", undefined]);
    const appt = (await d.get("appointments", "x21"))!;
    expect([appt.patientId, appt.personId]).toEqual(["s7", "x121"]);
  });

  it("refuses a profile that belongs to another account", async () => {
    const { staff, people } = await setup();
    const all = await people();
    await expect(staff.linkPerson(all.find((p) => p.id === "x120")!, { uid: "s7", email: "", name: "" }, all.find((p) => p.id === "pp3")!))
      .rejects.toThrow(/another app account/);
  });
});
