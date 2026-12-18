import { beforeEach, describe, expect, it, vi } from "vitest";

// The phone is in dark mode; the app should still open light until the patient picks otherwise.
const store = new Map<string, string>();
const root = { style: { setProperty: () => {} }, dataset: {} as Record<string, string> };
vi.stubGlobal("window", { matchMedia: () => ({ matches: true, addEventListener: () => {} }) });
vi.stubGlobal("localStorage", {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
});
vi.stubGlobal("document", { documentElement: root, querySelector: () => null });
const { applyTheme, loadTheme, saveTheme } = await import("./theme");

describe("patient app theme", () => {
  beforeEach(() => store.clear());

  it("opens light the first time, even when the phone is in dark mode", () => {
    expect(loadTheme().mode).toBe("LIGHT");
    applyTheme();
    expect(root.dataset.mode).toBe("light");
  });

  it("keeps a mode the patient picked", () => {
    saveTheme({ mode: "SYSTEM", palette: "TERRACOTTA" });
    expect(loadTheme().mode).toBe("SYSTEM");
    expect(root.dataset.mode).toBe("dark");
  });

  it("picking a colour does not fix the mode", () => {
    saveTheme({ mode: "LIGHT", palette: "OCEAN" });
    expect(store.has("nmp.mode")).toBe(false);
    expect(store.get("nmp.palette")).toBe("OCEAN");
  });
});
