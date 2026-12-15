import { describe, expect, it } from "vitest";
import { Staff } from "./backend";
import { DemoDriver } from "./demoDriver";
import { describePlan, nameMatches } from "./personDelete";
import type { Person } from "./model";

const person = (id: string, accountId: string, name: string, extra: Partial<Person> = {}): Person => ({
  id, accountId, name, sex: "MALE", age: 40, mobility: "WALKING", category: "CIVIL", servingName: "", servingRank: "", relation: "SELF",
  mobile: "", hospitalId: "", createdAt: 0, serviceNumber: "", unit: "", ...extra,
});

async function setup() {
  const d = new DemoDriver();
  await d.signIn("staff@demo", "x");
  const staff = new Staff(d);
  const file = await d.saveFile("t1", { name: "r.pdf", mime: "application/pdf", bytes: new Uint8Array([1, 2, 3]) });
  await d.set("users", "t1", { uid: "t1", name: "Test One", email: "test1@x.in", role: "PATIENT" });
  await d.set("people", "tp1", { ...person("tp1", "t1", "Test One") });
  await d.set("people", "tr1", { ...person("tr1", "", "Test One"), addedByStaff: true, mergedInto: "tp1" });
  await d.set("appointments", "ta1", { patientId: "t1", personId: "tp1", patientName: "Test One", type: "PET_CT_FDG", status: "REQUESTED" });
  await d.set("reports", "tre1", { patientId: "t1", personId: "tp1", appointmentId: "ta1", fileUrl: file });
  await d.set("followUpRequests", "tq1", { patientId: "t1", personId: "tp1", appointmentId: "ta1" });
  await d.addReply("tq1", { text: "fine", fromUid: "t1", fromStaff: false });
  await d.set("staffNotes", "tn1", { appointmentId: "ta1", personId: "tp1", text: "test", authorUid: "s9" });
  await d.set("documents", "td1", { patientId: "t1", fileUrl: "" });
  await d.set("notifications", "tm1", { userId: "t1", title: "Hi", body: "" });
  await d.set("openSlots", "to1", { status: "CLAIMED", claimedBy: "t1", claimedByName: "Test One", claimedAppointmentId: "ta1" });
  // Someone else's records that must stay.
  await d.set("appointments", "ka1", { patientId: "k1", personId: "kp1", patientName: "Keep", type: "PET_CT_FDG", status: "REQUESTED" });
  await d.set("reports", "kre1", { patientId: "k1", personId: "kp1", appointmentId: "ta1", fileUrl: "" });
  return { d, staff, file };
}

describe("delete test patient", () => {
  it("matches the typed name loosely", () => {
    expect(nameMatches("  test   one ", "Test One")).toBe(true);
    expect(nameMatches("Test", "Test One")).toBe(false);
    expect(nameMatches("", "")).toBe(false);
  });

  it("gathers everything of the patient and nothing of others", async () => {
    const { staff, file } = await setup();
    const plan = await staff.planDeletePerson(person("tp1", "t1", "Test One"));
    expect(plan.profileIds.sort()).toEqual(["tp1", "tr1"]);
    expect(plan.accountUid).toBe("t1");
    expect(plan.records.map((r) => `${r.col}/${r.id}`).sort()).toEqual(
      ["appointments/ta1", "documents/td1", "followUpRequests/tq1", "reports/tre1", "staffNotes/tn1"],
    );
    expect(plan.replies).toHaveLength(1);
    expect(plan.files).toEqual([file]);
    expect(plan.notifications).toEqual(["tm1"]);
    expect(plan.claims).toEqual(["to1"]);
    expect(describePlan(plan)).toContain("2 patient records");
  });

  it("deletes it, frees the claimed time and writes the access log", async () => {
    const { d, staff } = await setup();
    await staff.deletePerson(await staff.planDeletePerson(person("tp1", "t1", "Test One")));
    expect(await d.get("people", "tp1")).toBeNull();
    expect(await d.get("people", "tr1")).toBeNull();
    expect(await d.get("users", "t1")).toBeNull();
    expect(await d.get("appointments", "ta1")).toBeNull();
    expect(await d.get("reports", "tre1")).toBeNull();
    expect(await d.readSub("followUpRequests", "tq1", "replies")).toEqual([]);
    expect(await d.get("notifications", "tm1")).toBeNull();
    expect((await d.get("openSlots", "to1"))?.status).toBe("OPEN");
    expect(await d.get("appointments", "ka1")).not.toBeNull();
    expect(await d.get("reports", "kre1")).not.toBeNull();
    const log: string[] = [];
    d.listenAudit(5, (rows) => log.push(...rows.map((r) => r.action)));
    await new Promise((r) => setTimeout(r, 0));
    expect(log).toContain("DELETE_PATIENT");
  });

  it("keeps the app account while other family profiles are on it", async () => {
    const { d, staff } = await setup();
    await d.set("people", "tp2", { ...person("tp2", "t1", "Test Mother", { relation: "MOTHER" }) });
    const plan = await staff.planDeletePerson(person("tp1", "t1", "Test One"));
    expect(plan.accountUid).toBe("");
    expect(plan.otherProfiles).toEqual(["Test Mother"]);
    expect(plan.records.some((r) => r.col === "documents")).toBe(false);
    expect(plan.notifications).toEqual([]);
  });

  it("never removes a staff account", async () => {
    const { d, staff } = await setup();
    await d.update("users", "t1", { role: "STAFF" });
    expect((await staff.planDeletePerson(person("tp1", "t1", "Test One"))).accountUid).toBe("");
  });

  it("is refused for staff without Admin rights", async () => {
    const { d, staff } = await setup();
    await d.update("users", "s1", { admin: false });
    (d as unknown as { user: { admin: boolean } }).user.admin = false;
    await expect(staff.planDeletePerson(person("tp1", "t1", "Test One"))).rejects.toThrow(/Admin/);
  });
});
