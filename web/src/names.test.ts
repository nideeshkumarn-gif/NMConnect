import { describe, expect, it } from "vitest";
import { sexFor, titleCase, withName, withRelation } from "./names";
import { emptyPerson } from "./patient/PersonForm";

describe("titleCase", () => {
  it("capitals each word, the rest small", () => {
    expect(titleCase("samir KUMAR chatterjee")).toBe("Samir Kumar Chatterjee");
    expect(titleCase("dr. a.k. d'souza-menon")).toBe("Dr. A.K. D'Souza-Menon");
    expect(titleCase("samir ")).toBe("Samir ");
  });
  it("keeps the length", () => {
    expect(titleCase("  mARY   ann  ")).toBe("  Mary   Ann  ");
  });
});

describe("relation", () => {
  it("fills in the sex", () => {
    expect(sexFor("SON", "SERVICE")).toBe("MALE");
    expect(sexFor("MOTHER", "CIVIL")).toBe("FEMALE");
    expect(sexFor("SPOUSE", "VETERAN")).toBe("FEMALE");
    expect(sexFor("SPOUSE", "CIVIL")).toBeNull();
    expect(sexFor("SELF", "SERVICE")).toBeNull();
  });
  it("copies the patient's name for Self", () => {
    const p = withRelation(emptyPerson({ name: "Samir Kumar", relation: "SPOUSE", servingName: "X" }), "SELF");
    expect(p.servingName).toBe("Samir Kumar");
    expect(withName(p, "Samir K").servingName).toBe("Samir K");
    const civil = withRelation(emptyPerson({ name: "Asha", category: "CIVIL" }), "DAUGHTER");
    expect(civil.sex).toBe("FEMALE");
    expect(withName(civil, "Asha R").servingName).toBe("");
  });
});
