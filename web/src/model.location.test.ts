import { describe, expect, it } from "vitest";
import { SERVICE_TYPES, ServiceType, locationText, serviceLabel, shortServiceLabel } from "./model";

describe("locationText", () => {
  it("puts the travel time in brackets after the place", () => {
    expect(locationText({ residence: " Barrackpore ", travelTime: "2 hours" })).toBe("Barrackpore (2 hours)");
  });
  it("shows whichever part is filled in", () => {
    expect(locationText({ residence: "Barrackpore", travelTime: "" })).toBe("Barrackpore");
    expect(locationText({ residence: "", travelTime: "30 min" })).toBe("(30 min)");
    expect(locationText({})).toBe("");
    expect(locationText(undefined)).toBe("");
  });
});

describe("shortServiceLabel", () => {
  it("gives every gamma scan a short name no longer than its full label", () => {
    for (const [t, v] of Object.entries(SERVICE_TYPES)) {
      if (v.category !== "GAMMA") continue;
      const short = shortServiceLabel(t as ServiceType);
      expect(short.length).toBeLessThanOrEqual(serviceLabel(t as ServiceType).length);
      expect(short).not.toBe("");
    }
    expect(shortServiceLabel("MPI_PHARMA")).toBe("MPI pharma");
  });
  it("keeps the full label for PET scans and therapy", () => {
    expect(shortServiceLabel("PET_CT_FDG")).toBe("FDG PET-CT");
    expect(shortServiceLabel("LU177_PSMA")).toBe("Lu-177 PSMA therapy");
  });
});
