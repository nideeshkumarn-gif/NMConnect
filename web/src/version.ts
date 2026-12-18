// The version of the web app that is running, for the foot of the staff menu and the patient More page.
// The web apps have no version number of their own, so the label is the day the build was made plus the
// start of the commit it was built from, e.g. "NMConnect web, version of 18/12/2026 (9aa1782)".
declare const __APP_BUILD__: string;
declare const __APP_BUILT_AT__: string;

const BUILD = typeof __APP_BUILD__ === "string" ? __APP_BUILD__ : "";
const BUILT_AT = typeof __APP_BUILT_AT__ === "string" ? __APP_BUILT_AT__ : "";

/** dd/mm/yyyy in India time, or "" if [iso] isn't a date. */
function day(iso: string): string {
  const d = new Date(iso);
  if (!iso || Number.isNaN(d.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", day: "2-digit", month: "2-digit", year: "numeric" }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("day")}/${get("month")}/${get("year")}`;
}

/** The label for a build made at [builtAt] from build id [build] ("<commit>-<time>" on GitHub, "<time>" locally). */
export function versionLabel(builtAt: string, build: string): string {
  const date = day(builtAt);
  if (!date) return "NMConnect web, local test version";
  const commit = build.includes("-") ? build.split("-")[0].slice(0, 7) : "";
  return `NMConnect web, version of ${date}${commit ? ` (${commit})` : ""}`;
}

export const APP_VERSION = versionLabel(BUILT_AT, BUILD);
