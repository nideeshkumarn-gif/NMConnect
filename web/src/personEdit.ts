import { MOBILITY_LABEL, PERSON_CATEGORY_LABEL, Person, RELATION_LABEL, SEX_LABEL } from "./model";

/** Patient fields staff can correct, with the words used in the audit log and the "you changed" summary. */
const FIELDS: [keyof Person, string, (v: unknown) => string][] = [
  ["name", "name", String],
  ["age", "age", (v) => (v ? String(v) : "")],
  ["sex", "sex", (v) => (v === "OTHER" ? "" : SEX_LABEL[v as Person["sex"]] ?? "")],
  ["mobile", "mobile", String],
  ["hospitalId", "hospital ID", String],
  ["relation", "relation", (v) => RELATION_LABEL[v as Person["relation"]] ?? ""],
  ["category", "Serving/Veteran/Civilian", (v) => PERSON_CATEGORY_LABEL[v as Person["category"]] ?? ""],
  ["servingRank", "rank", String],
  ["servingName", "Ser/Vet name", String],
  ["serviceNumber", "service number", String],
  ["unit", "unit", String],
  ["mobility", "mobility", (v) => MOBILITY_LABEL[v as Person["mobility"]] ?? ""],
  ["residence", "residence", String],
  ["travelTime", "time to reach hospital", String],
];

export type PersonChange = { field: keyof Person; label: string; from: string; to: string };

/** What staff changed in a patient's details, field by field (blank and missing count as the same). */
export function personChanges(before: Person, after: Person): PersonChange[] {
  const out: PersonChange[] = [];
  for (const [field, label, show] of FIELDS) {
    const from = (before[field] == null ? "" : show(before[field])).trim();
    const to = (after[field] == null ? "" : show(after[field])).trim();
    if (from !== to) out.push({ field, label, from, to });
  }
  return out;
}

/** "name: Rajesh Kumr → Rajesh Kumar; age: 54 → 45" for the audit log. */
export function describeChanges(changes: PersonChange[]): string {
  return changes.map((c) => `${c.label}: ${c.from || "(blank)"} → ${c.to || "(blank)"}`).join("; ");
}

/** Last 10 digits, so "+91 98450 12345" and "9845012345" count as the same mobile. */
const digits = (m: string) => m.replace(/\D/g, "").slice(-10);

/**
 * Why staff should stop and check before saving, or "" when nothing needs a second look.
 * A patient who uses the app entered these details themselves and sees them in the app.
 */
export function editWarning(before: Person, after: Person): string {
  const usesApp = !!before.accountId;
  const mobileChanged = digits(before.mobile) !== digits(after.mobile);
  if (usesApp && mobileChanged) {
    return "This patient uses the app and entered this mobile number themselves. Please check the new number with the patient before saving. Their app login (email) does not change.";
  }
  if (usesApp && before.name.trim() !== after.name.trim()) {
    return "This patient uses the app and will see the corrected name there. Please check the spelling with the patient.";
  }
  return "";
}
