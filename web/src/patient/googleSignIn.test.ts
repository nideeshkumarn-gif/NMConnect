import { describe, expect, it } from "vitest";
import { googleProblem } from "./screens/GoogleSignIn";

describe("Google sign-in messages", () => {
  it("says nothing when the patient just closes Google's window", () => {
    expect(googleProblem(new Error("Firebase: Error (auth/popup-closed-by-user)."))).toBe("");
    expect(googleProblem(new Error("Firebase: Error (auth/cancelled-popup-request)."))).toBe("");
  });

  it("explains set-up problems in plain words", () => {
    expect(googleProblem(new Error("Firebase: Error (auth/operation-not-allowed)."))).toMatch(/isn't switched on yet/);
    expect(googleProblem(new Error("Firebase: Error (auth/unauthorized-domain)."))).toMatch(/web address/);
  });

  it("sends someone with an email login back to it", () => {
    expect(googleProblem(new Error("Firebase: Error (auth/account-exists-with-different-credential)."))).toMatch(/email and password/);
  });

  it("falls back to the usual messages", () => {
    expect(googleProblem(new Error("Firebase: Error (auth/network-request-failed)."))).toMatch(/offline/);
  });
});
