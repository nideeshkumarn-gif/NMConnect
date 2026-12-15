import { describe, expect, it } from "vitest";
import { reportCall } from "./reportCall";
import type { Person, UserProfile } from "./model";

const user = (uid: string, appUsed: UserProfile["appUsed"], phone = "9845012345") =>
  ({ uid, name: "", email: "", phone, role: "PATIENT", hospitalId: "", appUsed }) as UserProfile;
const person = (id: string, mobile: string) => ({ id, mobile }) as Person;

describe("reportCall", () => {
  it("asks to call iPhone and web app users", () => {
    expect(reportCall([], [user("u1", "IPHONE")], { patientId: "u1" })).toEqual({ mobile: "9845012345", app: "iPhone" });
    expect(reportCall([], [user("u1", "WEB")], { patientId: "u1" })?.app).toBe("web");
  });
  it("not for Android app users, unknown app or patients without the app", () => {
    expect(reportCall([], [user("u1", "ANDROID")], { patientId: "u1" })).toBeNull();
    expect(reportCall([], [user("u1", "")], { patientId: "u1" })).toBeNull();
    expect(reportCall([person("p1", "9845012345")], [], { patientId: "", personId: "p1" })).toBeNull();
  });
  it("uses the patient profile's mobile first, else the account's, and needs a usable one", () => {
    expect(reportCall([person("p1", "+91 90000 01101")], [user("u1", "IPHONE")], { patientId: "u1", personId: "p1" })?.mobile).toBe("9000001101");
    expect(reportCall([person("p1", "")], [user("u1", "IPHONE", "12345")], { patientId: "u1", personId: "p1" })).toBeNull();
  });
});
