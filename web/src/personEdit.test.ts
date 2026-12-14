import { describe, expect, it } from "vitest";
import { describeChanges, editWarning, personChanges } from "./personEdit";
import type { Person } from "./model";

const base: Person = {
  id: "p1", accountId: "", name: "Rajesh Kumr", sex: "MALE", age: 54, mobility: "WALKING", category: "CIVIL", servingName: "", servingRank: "",
  relation: "SELF", mobile: "9845012345", hospitalId: "", createdAt: 0, serviceNumber: "", unit: "", addedByStaff: true,
};

describe("personChanges", () => {
  it("lists only the fields that changed", () => {
    const c = personChanges(base, { ...base, name: "Rajesh Kumar", age: 45 });
    expect(c.map((x) => x.field)).toEqual(["name", "age"]);
    expect(describeChanges(c)).toBe("name: Rajesh Kumr → Rajesh Kumar; age: 54 → 45");
  });
  it("treats missing and blank as the same", () => {
    expect(personChanges(base, { ...base, residence: "" })).toEqual([]);
    expect(personChanges(base, { ...base, name: "Rajesh Kumr " })).toEqual([]);
  });
  it("shows labels for choices", () => {
    expect(describeChanges(personChanges(base, { ...base, sex: "FEMALE", mobility: "BEDRIDDEN" }))).toBe("sex: Male → Female; mobility: Walking → Bed-ridden");
    expect(describeChanges(personChanges(base, { ...base, hospitalId: "H12" }))).toBe("hospital ID: (blank) → H12");
  });
});

describe("editWarning", () => {
  it("is quiet for reception records", () => {
    expect(editWarning(base, { ...base, mobile: "9000000000", name: "X" })).toBe("");
  });
  it("asks to check a new mobile for an app user", () => {
    const app = { ...base, accountId: "u1" };
    expect(editWarning(app, { ...app, mobile: "9000000000" })).toMatch(/mobile number/);
    expect(editWarning(app, { ...app, mobile: "+91 98450 12345" })).toBe("");
    expect(editWarning(app, { ...app, name: "Rajesh Kumar" })).toMatch(/corrected name/);
  });
});
