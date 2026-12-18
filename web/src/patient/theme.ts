// Appearance, chosen only in More → Appearance (never asked at start-up). Same choices as the Android app:
// Phone default / Light / Dark, and five colour themes. Saved on this phone. Light until the user picks otherwise.

export type Mode = "SYSTEM" | "LIGHT" | "DARK";
export const MODE_LABEL: Record<Mode, string> = { SYSTEM: "Phone default", LIGHT: "Light", DARK: "Dark" };

interface Pal { label: string; light: string[]; dark: string[] }
// [primary, primaryContainer, secondary, secondaryContainer, background], from ui/common/Theme.kt
export const PALETTES = {
  TERRACOTTA: { label: "Warm terracotta", light: ["#B5543C", "#FFE3D6", "#5E8466", "#DDEBDD", "#FFF8F2"], dark: ["#FFB59E", "#7A3523", "#B4D3B9", "#3B5A42", "#1C1715"] },
  OCEAN: { label: "Calm ocean", light: ["#1F6F8B", "#CDEBF5", "#C0675A", "#FFE1DB", "#F6FAFC"], dark: ["#8FD1EA", "#0D4F66", "#FFB4A8", "#6B2F27", "#0F1A1F"] },
  LAVENDER: { label: "Soft lavender", light: ["#6B5CA5", "#E8E1FF", "#A0577A", "#FFD8E8", "#FBF8FF"], dark: ["#CBBEFF", "#4C3F86", "#FFB0CF", "#6E2F4E", "#16141D"] },
  FOREST: { label: "Quiet forest", light: ["#3F6F4F", "#D4ECD9", "#8C6A3F", "#F3E3CC", "#F7FAF5"], dark: ["#A6D6B3", "#1F4F31", "#E8C79C", "#5A4424", "#121915"] },
  GRAPHITE: { label: "Elegant graphite", light: ["#3E4A59", "#DDE3EC", "#B08D57", "#F4E7D0", "#F8F9FB"], dark: ["#BCC7D6", "#2A3644", "#E3C48F", "#5A4520", "#121418"] },
} satisfies Record<string, Pal>;
export type PaletteKey = keyof typeof PALETTES;

const media = window.matchMedia("(prefers-color-scheme: dark)");

export function loadTheme(): { mode: Mode; palette: PaletteKey } {
  const m = localStorage.getItem("nmp.mode") as Mode | null;
  const p = localStorage.getItem("nmp.palette") as PaletteKey | null;
  return { mode: m && m in MODE_LABEL ? m : "LIGHT", palette: p && p in PALETTES ? p : "TERRACOTTA" };
}

const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mix = (a: string, b: string, t: number) => {
  const [x, y] = [hex(a), hex(b)];
  return "#" + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, "0")).join("");
};

export function applyTheme(t = loadTheme()) {
  const dark = t.mode === "DARK" || (t.mode === "SYSTEM" && media.matches);
  const p = PALETTES[t.palette];
  const [primary, container, second, secondSoft, bg] = dark ? p.dark : p.light;
  const ink = dark ? "#F3ECE8" : "#1F1B19";
  const vars: Record<string, string> = dark
    ? {
        "--accent": primary, "--accent-soft": container, "--accent-ink": mix(primary, "#000000", 0.75), "--on-soft": mix(primary, "#ffffff", 0.55),
        "--second": second, "--second-soft": secondSoft,
        "--bg": bg, "--surface": mix(bg, "#ffffff", 0.06), "--surface-2": mix(bg, "#ffffff", 0.11), "--text": ink,
        "--muted": mix(ink, bg, 0.35), "--line": mix(bg, "#ffffff", 0.16), "--shadow": "0 1px 2px rgba(0,0,0,.35), 0 8px 24px rgba(0,0,0,.25)",
      }
    : {
        "--accent": primary, "--accent-soft": container, "--accent-ink": "#ffffff", "--on-soft": mix(primary, "#000000", 0.45),
        "--second": second, "--second-soft": secondSoft,
        "--bg": bg, "--surface": "#ffffff", "--surface-2": mix(bg, container, 0.35), "--text": ink,
        "--muted": "#5B5450", "--line": mix(bg, "#B8AFA9", 0.4), "--shadow": "0 1px 2px rgba(51,36,29,.05), 0 6px 20px rgba(51,36,29,.06)",
      };
  const root = document.documentElement;
  for (const [k, v] of Object.entries(vars)) root.style.setProperty(k, v);
  root.dataset.mode = dark ? "dark" : "light";
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", bg);
}

/** Saves only what changed, so picking a colour never fixes the light / dark mode. */
export function saveTheme(t: { mode: Mode; palette: PaletteKey }) {
  const was = loadTheme();
  if (t.mode !== was.mode) localStorage.setItem("nmp.mode", t.mode);
  if (t.palette !== was.palette) localStorage.setItem("nmp.palette", t.palette);
  applyTheme(t);
}

export function initTheme() {
  applyTheme();
  media.addEventListener("change", () => applyTheme());
}
