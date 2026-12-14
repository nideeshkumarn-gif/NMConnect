import { describe, expect, it } from "vitest";
import { Appointment, slotRecipients } from "./model";

const appt = (id: string, patientId: string, extra: Partial<Appointment> = {}) =>
  ({ id, patientId, patientName: id, type: "BONE_SCAN", status: "REQUESTED", dateTime: 0, source: "OPD", ...extra }) as Appointment;

describe("slotRecipients", () => {
  it("tells each waiting patient with the app once, never the patient whose time it was", () => {
    const list = [
      appt("src", "p0"),                                // the unplanned patient whose time was freed
      appt("a1", "p1"), appt("a2", "p1"),               // same patient twice
      appt("a3", ""),                                   // no app login
      appt("a4", "p4", { type: "THYROID_SCAN" }),       // other scan
      appt("a5", "p5", { dateTime: 1, status: "CONFIRMED" }), // already planned
      appt("a6", "p0"),                                 // another request of the freed patient
      appt("a7", "p7"),
    ];
    expect(slotRecipients({ type: "BONE_SCAN", sourceAppointmentId: "src" }, list).map((a) => a.id)).toEqual(["a1", "a7"]);
  });
});
