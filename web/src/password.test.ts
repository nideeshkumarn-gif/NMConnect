import { describe, expect, test } from "vitest";
import { passwordHint, startingPassword } from "./password";

describe("starting passwords for new staff", () => {
  test("always pass the password rule", () => {
    for (let i = 0; i < 500; i++) {
      const p = startingPassword();
      expect(passwordHint(p, "arun.kumar@example.com")).toBe("");
      expect(p).toMatch(/^[A-Z][a-z]+-\d{4}-[a-z]+$/);
    }
  });
  test("the rule refuses short or letter-only passwords", () => {
    expect(passwordHint("abc12")).not.toBe("");
    expect(passwordHint("abcdefghij")).not.toBe("");
    expect(passwordHint("password123")).not.toBe("");
  });
});
