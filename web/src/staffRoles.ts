/*
 * Staff job titles (users/{uid}.staffRole). Same list as the Android app (data/StaffRoles.kt).
 * To add or rename a title, change both lists; the key is what is stored, the label is what people see.
 * A stored value that is not a key in the list is a custom title the Admin typed (e.g. "Medical physicist") and is
 * shown exactly as typed.
 * Schema: /mnt/project-files/schema/firestore-schema-round12.md
 */
export const STAFF_ROLES = [
  { key: "DOCTOR", label: "Doctor" },
  { key: "TECHNOLOGIST", label: "Technologist" },
  { key: "NURSING_OFFICER", label: "Nursing officer" },
  { key: "RECEPTION", label: "Reception" },
  { key: "OFFICE", label: "Office / admin staff" },
  { key: "OTHER", label: "Other" },
] as const;

/** "Technologist" for "TECHNOLOGIST"; a custom title as typed; "" when no title is set yet. */
export function staffRoleLabel(key: string | undefined): string {
  if (!key) return "";
  return STAFF_ROLES.find((r) => r.key === key)?.label ?? key;
}

/** Longest custom job title (the database rules allow the same). */
export const CUSTOM_TITLE_MAX = 40;

/** True when the title is one of the list's keys (not a custom one). */
export const isListedTitle = (v: string) => STAFF_ROLES.some((r) => r.key === v);

/** A typed custom title tidied for saving: single spaces, trimmed, at most CUSTOM_TITLE_MAX characters. */
export const cleanCustomTitle = (t: string) => t.replace(/\s+/g, " ").trim().slice(0, CUSTOM_TITLE_MAX);

/** "Arun Kumar · Technologist", or just the name when no title is set. */
export const withTitle = (name: string, key: string | undefined) => [name, staffRoleLabel(key)].filter(Boolean).join(" · ");
