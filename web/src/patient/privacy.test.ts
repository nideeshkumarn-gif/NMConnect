import { describe, expect, it } from "vitest";
import kotlin from "../../../app/src/main/java/com/nmconnect/data/Guides.kt?raw";
import { DepartmentInfo, PrivacyNote } from "./guides";

// The Android app (Guides.kt) and this web app must show patients the same privacy note and version.
const block = kotlin.slice(kotlin.indexOf("object PrivacyNote"));

describe("privacy note", () => {
  it("matches the Android app word for word", () => {
    const strings = [...block.slice(0, block.indexOf("\n}\n")).matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((m) => m[1]);
    const web = [PrivacyNote.VERSION, PrivacyNote.title, PrivacyNote.intro, ...PrivacyNote.sections.flat(), PrivacyNote.agree, PrivacyNote.readLink, PrivacyNote.acceptButton, PrivacyNote.readFirst, PrivacyNote.scrollToEnd];
    expect(web).toEqual(strings);
  });
});

describe("department details", () => {
  it("come from config/department.json and never show the old made-up contacts", () => {
    expect(DepartmentInfo.fullName).toBe("Department of Nuclear Medicine, Command Hospital (Eastern Command), Kolkata");
    expect(DepartmentInfo.phone).not.toContain("0000000000");
    expect(DepartmentInfo.email).not.toContain("example.org");
  });
});
