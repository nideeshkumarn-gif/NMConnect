import { useState } from "react";

export type Mode = "system" | "light" | "dark";
export const ACCENTS = {
  terracotta: { label: "Terracotta", color: "#b5543c" },
  sage: { label: "Sage", color: "#4f7a5a" },
  ocean: { label: "Ocean", color: "#2f6f8f" },
  plum: { label: "Plum", color: "#7a4a7e" },
} as const;
export type Accent = keyof typeof ACCENTS;

const media = window.matchMedia("(prefers-color-scheme: dark)");
// Light until the user picks otherwise in the picker (not the computer's dark mode).
const load = () => ({
  mode: (localStorage.getItem("nm.mode") as Mode) || "light",
  accent: (localStorage.getItem("nm.accent") as Accent) || "terracotta",
});

function apply({ mode, accent }: { mode: Mode; accent: Accent }) {
  const dark = mode === "dark" || (mode === "system" && media.matches);
  document.documentElement.dataset.mode = dark ? "dark" : "light";
  document.documentElement.dataset.accent = accent in ACCENTS ? accent : "terracotta";
}

/** Call once at start-up so the first paint already has the right theme. */
export function initTheme() {
  apply(load());
  media.addEventListener("change", () => apply(load()));
}

export function ThemePicker() {
  const [t, setTheme] = useState(load);
  // Saved only when the user taps a choice, so opening the picker never fixes a mode they did not pick.
  const setT = (next: typeof t) => {
    if (next.mode !== t.mode) localStorage.setItem("nm.mode", next.mode);
    if (next.accent !== t.accent) localStorage.setItem("nm.accent", next.accent);
    setTheme(next);
    apply(next);
  };
  return (
    <div className="theme-picker">
      <span className="theme-label">Mode</span>
      <div className="seg-sm" role="group" aria-label="Appearance">
        {(["system", "light", "dark"] as Mode[]).map((m) => (
          <button type="button" key={m} className={t.mode === m ? "on" : ""} onClick={() => setT({ ...t, mode: m })}>
            {m === "system" ? "Auto" : m === "light" ? "Light" : "Dark"}
          </button>
        ))}
      </div>
      <span className="theme-label">Colour</span>
      <div className="swatches" role="group" aria-label="Colour theme">
        {(Object.keys(ACCENTS) as Accent[]).map((a) => (
          <button
            type="button"
            key={a}
            className={`swatch ${t.accent === a ? "on" : ""}`}
            style={{ background: ACCENTS[a].color }}
            title={ACCENTS[a].label}
            aria-label={`${ACCENTS[a].label} colour theme`}
            aria-pressed={t.accent === a}
            onClick={() => setT({ ...t, accent: a })}
          />
        ))}
      </div>
    </div>
  );
}

const paths: Record<string, string> = {
  stats: "M4 20V10M10 20V4M16 20v-7M22 20H2",
  staff: "M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zM9 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM5.5 16a3.5 3.5 0 0 1 7 0M15 9h3M15 13h3",
  storage: "M12 3c4.4 0 8 1.3 8 3s-3.6 3-8 3-8-1.3-8-3 3.6-3 8-3zM4 6v6c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6",
  teleconsult: "M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2zM8 9h8M8 13h5",
  therapy: "M10.5 20.5 3.5 13.5a5 5 0 0 1 7-7l7 7a5 5 0 0 1-7 7zM7 10l7 7",
  desk: "M4 4h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-6l-5 4v-4H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM12 7.5a1.8 1.8 0 0 1 1.7 2.4c-.3.8-1.2 1-1.6 1.6M12 13.5v.01",
  team: "M21 11.5a8.4 8.4 0 0 1-9 8.4 8.6 8.6 0 0 1-3.8-.9L3 21l1.9-5.7A8.5 8.5 0 0 1 12 3a8.4 8.4 0 0 1 9 8.5zM8 10h8M8 14h5",
  home: "M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z",
  reports: "M9 12h6M9 16h6M17 21H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h7l5 5v11a2 2 0 0 1-2 2zM12 3v5h5",
  followups: "M22 12h-4l-3 9L9 3l-3 9H2",
  today: "M8 2v4M16 2v4M3 9h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z",
  planning: "M9 11l3 3 8-8M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9",
  requests: "M22 12h-6l-2 3h-4l-2-3H2M5.5 5h13l3.5 7v6a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-6z",
  patients: "M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM23 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8",
  documents: "M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M8 13h8M8 17h5",
  manage: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z",
};

export function Icon({ name }: { name: string }) {
  return <svg viewBox="0 0 24 24" aria-hidden><path d={paths[name]} /></svg>;
}
