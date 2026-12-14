/*
 * Staff job titles (users/{uid}.staffRole). Same list as the Android app (data/StaffRoles.kt).
 * To add or rename a title, change both lists; the key is what is stored, the label is what people see.
 * A stored key that is not in the list is shown as it is, so an old title never breaks a page.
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

/** "Technologist" for "TECHNOLOGIST"; "" when no title is set yet. */
export function staffRoleLabel(key: string | undefined): string {
  if (!key) return "";
  return STAFF_ROLES.find((r) => r.key === key)?.label ?? key.charAt(0) + key.slice(1).toLowerCase().replace(/_/g, " ");
}

/** "Arun Kumar · Technologist", or just the name when no title is set. */
export const withTitle = (name: string, key: string | undefined) => [name, staffRoleLabel(key)].filter(Boolean).join(" · ");
