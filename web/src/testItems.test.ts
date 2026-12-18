import { describe, expect, it } from "vitest";
import { Staff } from "./backend";
import type { AuditEntry } from "./backend";
import { DemoDriver } from "./demoDriver";
import { Desk } from "./desk";
import { testAuditDetail, toTestItems } from "./testItems";

const admin = async () => {
  const d = new DemoDriver();
  const me = await d.signIn("staff@demo", "x");
  return { d, me, staff: new Staff(d) };
};
const logOf = async (d: DemoDriver) => {
  let log: AuditEntry[] = [];
  d.listenAudit(20, (r) => { log = r; });
  await Promise.resolve();
  return log;
};

describe("Admin removes test items", () => {
  it("lists newest first, and keeps a notice's own message out of the all-patients list", () => {
    const notices = toTestItems("notice", [{ id: "a", title: "Old", createdAt: 1 }, { id: "b", title: "FDG paused", authorName: "Dr Nidheesh", createdAt: 2 }]);
    expect(notices.map((x) => x.id)).toEqual(["b", "a"]);
    const broadcasts = toTestItems("broadcast", [
      { id: "n1", userId: "", title: "Holiday on Onam", createdAt: 5 },
      { id: "n2", userId: "", title: "FDG paused", link: "notice/b", createdAt: 6 },
      { id: "n3", userId: "p1", title: "Your report is ready", createdAt: 7 },
    ]);
    expect(broadcasts.map((x) => x.id)).toEqual(["n1"]);
  });

  it("writes what went in the access log line", () => {
    const [x] = toTestItems("enquiry", [{ id: "e", text: "Is FDG working?", patientName: "Test Patient", createdAt: new Date(2026, 11, 17, 9, 5).getTime() }]);
    expect(testAuditDetail(x, { messages: 3, notifications: 1 }))
      .toBe('Patient question "Is FDG working?" (Test Patient, 17/12/2026, 9:05 AM) deleted as a test item, with 3 messages, 1 notification');
  });

  it("deletes a patient question with its messages and notifications, and logs it", async () => {
    const { d, me, staff } = await admin();
    const id = await Desk.ask(d, { uid: "p9", name: "Test Patient" }, { personId: "", name: "Test Patient", mobile: "" }, "", "Testing");
    const e = toTestItems("enquiry", [{ ...(await d.get("enquiries", id))!, id }])[0];
    await Desk.staffReply(d, me, { ...e, patientId: "p9" } as never, "Test reply");
    await staff.deleteTestItem(e);
    expect(await d.get("enquiries", id)).toBeNull();
    expect(await d.readSub("enquiries", id, "messages")).toEqual([]);
    expect(await d.query("notifications", "link", `enquiry/${id}`)).toEqual([]);
    expect((await logOf(d)).some((r) => r.action === "DELETE_ITEM" && String(r.detail).includes("Testing"))).toBe(true);
  });

  it("deletes a notice with its notification", async () => {
    const { d, me, staff } = await admin();
    const id = await Desk.postNotice(d, me, "Test notice", "Please ignore");
    const [x] = toTestItems("notice", [{ ...(await d.get("patientNotices", id))!, id }]);
    await staff.deleteTestItem(x);
    expect(await d.get("patientNotices", id)).toBeNull();
    expect(await d.query("notifications", "link", `notice/${id}`)).toEqual([]);
  });

  it("refuses someone who isn't an Admin", async () => {
    const { d, staff } = await admin();
    const user = d.currentUser()!;
    (user as { admin: boolean }).admin = false;
    await expect(staff.deleteTestItem({ kind: "notice", id: "x", title: "", who: "", at: 0 })).rejects.toThrow(/Admin/);
  });
});
