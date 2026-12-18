import { describe, expect, it } from "vitest";
import { versionLabel } from "./version";

describe("web version label", () => {
  it("names the build day in India time and the commit", () => {
    // 20:00 UTC on 17/12 is already 18/12 in India.
    expect(versionLabel("2026-12-17T20:00:00.000Z", "9aa1782922-mj3k2")).toBe("NMConnect web, version of 18/12/2026 (9aa1782)");
  });
  it("leaves the commit out of a local build", () => {
    expect(versionLabel("2026-12-18T05:00:00.000Z", "mj3k2")).toBe("NMConnect web, version of 18/12/2026");
  });
  it("says it is a local test version when there is no build date", () => {
    expect(versionLabel("", "")).toBe("NMConnect web, local test version");
  });
});
