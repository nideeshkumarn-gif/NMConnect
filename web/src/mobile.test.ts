import { describe, expect, it } from "vitest";
import { badMobile, callLink, isMobile, mobile10, mobileProblem, sameMobile, showPhone, telLink, typedMobile, whatsAppLink } from "./mobile";

// Same cases as app/src/test/java/com/nmconnect/data/MobileTest.kt.
describe("mobile numbers: 10 digits, no +91", () => {
  it("turns any way of writing it into 10 digits", () => {
    for (const m of ["+91 98450 12345", "+919845012345", "919845012345", "09845012345", "098450-12345", "98450 12345", "9845012345", "+91-98450-12345", "0091 98450 12345"])
      expect(mobile10(m)).toBe("9845012345");
    expect(mobile10("")).toBe("");
    expect(mobile10("98450")).toBe("98450");
  });

  it("keeps a typed box to 10 digits, dropping a pasted +91 or 0", () => {
    expect(typedMobile("+91 98450 12345")).toBe("9845012345");
    expect(typedMobile("098450")).toBe("98450");
    expect(typedMobile("9845012345678")).toBe("9845012345");
    expect(typedMobile("9123456789")).toBe("9123456789");
    expect(typedMobile("91984501234")).toBe("984501234");
    expect(typedMobile("+91 98450 12")).toBe("9845012");
    expect(typedMobile("+91")).toBe("");
  });

  it("says gently what is wrong", () => {
    expect(mobileProblem("9845012345")).toBe("");
    expect(mobileProblem("+91 98450 12345")).toBe("");
    expect(mobileProblem("")).toMatch(/10-digit/);
    expect(mobileProblem("", false)).toBe("");
    expect(mobileProblem("98450")).toMatch(/5 so far/);
    expect(mobileProblem("5845012345")).toMatch(/starts with 6, 7, 8 or 9/);
    expect(isMobile("9845012345")).toBe(true);
    expect(badMobile("")).toBe(false);
    expect(badMobile("12")).toBe(true);
  });

  it("matches old +91 records with new 10-digit ones", () => {
    expect(sameMobile("+91 90000 01101", "9000001101")).toBe(true);
    expect(sameMobile("", "")).toBe(false);
    expect(sameMobile("98450", "98450")).toBe(false);
  });

  it("adds +91 only inside call and WhatsApp links", () => {
    expect(telLink("98450 12345")).toBe("tel:+919845012345");
    expect(whatsAppLink("+91 98450 12345")).toBe("https://wa.me/919845012345");
    expect(showPhone("+91 74496 60070")).toBe("7449660070");
    expect(showPhone("033 2222 3333")).toBe("033 2222 3333");
    expect(callLink("7449660070")).toBe("tel:+917449660070");
    expect(callLink("033 2222 3333")).toBe("tel:03322223333");
  });
});
