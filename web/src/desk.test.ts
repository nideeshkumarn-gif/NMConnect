import { describe, expect, test } from "vitest";
import type { Collection } from "./backend";
import { Desk, liveNotices, patientStatus, preview, sortForStaff, toEnquiry, toNotice, waitingForStaff, type StaffDeskStore } from "./desk";

/** Records every write, like a tiny Firestore. */
function fakeStore() {
  const rows: Record<string, Record<string, Record<string, unknown>>> = {};
  let seq = 0;
  const put = (col: string, id: string, data: Record<string, unknown>) => { (rows[col] ??= {})[id] = { ...(rows[col]?.[id] ?? {}), ...data }; };
  const store: StaffDeskStore = {
    async add(col: Collection, data) { const id = `${col}${++seq}`; put(col, id, data); return id; },
    async set(col: Collection, id, data) { const k = id ?? `${col}${++seq}`; put(col, k, data); return k; },
    async update(col: Collection, id, patch) { put(col, id, patch); },
    async addSub(col: Collection, id, sub, data) { const k = `m${++seq}`; put(`${col}/${id}/${sub}`, k, data); return k; },
    async remove(col: Collection, id) { delete rows[col]?.[id]; },
  };
  return { store, rows };
}

const staff = { uid: "s1", name: "Dr. K. Rao" };
const patient = { uid: "p1", name: "Anita Sharma" };

describe("notices to patients", () => {
  test("posting a notice tells every patient, ending it removes that and can send an update", async () => {
    const { store, rows } = fakeStore();
    const id = await Desk.postNotice(store, staff, "  FDG PET-CT scans paused ", "The isotope hasn't arrived. We will tell you when scans restart.");
    const n = toNotice({ id, ...rows.patientNotices[id] });
    expect(n.title).toBe("FDG PET-CT scans paused");
    expect(n.authorName).toBe("Dr. K. Rao");
    const sent = rows.notifications[n.notificationId];
    expect(sent).toMatchObject({ userId: "", title: "FDG PET-CT scans paused", link: `notice/${id}`, read: false });

    await Desk.endNotice(store, staff, n, "FDG PET-CT scans have restarted. Please book as usual.");
    expect(rows.patientNotices[id].endedAt).toBeGreaterThan(0);
    expect(rows.notifications[n.notificationId]).toBeUndefined();
    expect(Object.values(rows.notifications)).toEqual([expect.objectContaining({ userId: "", title: "Update: FDG PET-CT scans paused" })]);
  });
  test("a notice needs a title", async () => {
    await expect(Desk.postNotice(fakeStore().store, staff, "  ", "text")).rejects.toThrow();
  });
  test("ended notices are not shown; newest first", () => {
    const all = [toNotice({ id: "a", title: "A", createdAt: 1 }), toNotice({ id: "b", title: "B", createdAt: 3, endedAt: 4 }), toNotice({ id: "c", title: "C", createdAt: 2 })];
    expect(liveNotices(all).map((x) => x.id)).toEqual(["c", "a"]);
  });
});

describe("questions from patients", () => {
  test("a question, a staff reply and the patient's notification", async () => {
    const { store, rows } = fakeStore();
    const id = await Desk.ask(store, patient, { personId: "pp1", name: "Anita Sharma", mobile: "9876543210" }, "Scan availability", "Is the FDG scan working next week?");
    const q = toEnquiry({ id, ...rows.enquiries[id] });
    expect(q).toMatchObject({ patientId: "p1", status: "OPEN", lastFromStaff: false, topic: "Scan availability" });
    expect(Object.values(rows[`enquiries/${id}/messages`])).toHaveLength(1);

    await Desk.staffReply(store, staff, q, "Not yet. We will send a notice when it restarts.");
    const after = toEnquiry({ id, ...rows.enquiries[id] });
    expect(after).toMatchObject({ status: "ANSWERED", lastFromStaff: true, lastByName: "Dr. K. Rao" });
    expect(Object.values(rows.notifications)).toEqual([expect.objectContaining({ userId: "p1", title: "Reply to your question", link: `enquiry/${id}` })]);

    await Desk.patientWrite(store, patient, after, "Thank you");
    expect(toEnquiry({ id, ...rows.enquiries[id] })).toMatchObject({ status: "OPEN", lastFromStaff: false });
    await Desk.close(store, "Anita Sharma", after);
    expect(rows.enquiries[id]).toMatchObject({ status: "CLOSED", closedBy: "Anita Sharma" });
  });
  test("an empty question is refused", async () => {
    await expect(Desk.ask(fakeStore().store, patient, { personId: "", name: "", mobile: "" }, "", "   ")).rejects.toThrow();
  });
  test("staff see waiting questions first, the longest waiting on top", () => {
    const list = [
      toEnquiry({ id: "closed", status: "CLOSED", lastMessageAt: 9 }),
      toEnquiry({ id: "newer", status: "OPEN", lastMessageAt: 5 }),
      toEnquiry({ id: "answered", status: "ANSWERED", lastMessageAt: 8 }),
      toEnquiry({ id: "older", status: "OPEN", lastMessageAt: 2 }),
    ];
    expect(sortForStaff(list).map((e) => e.id)).toEqual(["older", "newer", "answered", "closed"]);
    expect(waitingForStaff(list)).toBe(2);
    expect(patientStatus(list[1])).toBe("Waiting for the department");
  });
  test("previews stay short", () => {
    expect(preview("a ".repeat(200)).length).toBeLessThanOrEqual(118);
  });
});
