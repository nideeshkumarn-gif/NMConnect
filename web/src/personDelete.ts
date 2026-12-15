/**
 * Admin only: removing a test patient and everything that belongs to them (round 19).
 *
 * A patient's data is spread over many collections, so the dashboard first gathers a plan (what would go), shows it,
 * and only then deletes. Running the delete again after a failure half way simply gathers what is left.
 * Kept free of Firebase so it can be unit tested; Staff.planDeletePerson / deletePerson in backend.ts do the reads
 * and writes. Same rules as data/PersonDelete.kt in the Android app.
 */
import type { Collection, Row } from "./backend";

/** Collections whose records carry personId (the patient profile). */
export const DELETE_BY_PERSON = ["appointments", "reports", "followUpRequests", "followUps", "therapyPlans", "staffNotes"] as const;
/** Collections whose records carry patientId (the app account), cleared only when the whole account goes. */
export const DELETE_BY_ACCOUNT = ["appointments", "reports", "followUpRequests", "followUps", "therapyPlans", "changeRequests", "documents"] as const;
/** Collections whose records hang off one appointment. */
export const DELETE_BY_APPOINTMENT = ["reports", "followUpRequests", "followUps", "staffNotes", "changeRequests"] as const;

export interface DeleteRecord { col: Collection; id: string }
export interface DeleteReply { requestId: string; id: string }

export interface DeletePlan {
  name: string;
  /** people/{id} records: the profile and any reception records joined into it. */
  profileIds: string[];
  /** users/{uid} to remove ("" = the app account stays, e.g. family members are still on it). */
  accountUid: string;
  /** Email of that app account, so the Admin can find its login in the Firebase console. */
  accountEmail: string;
  /** Other profiles still on the same app account (then the account and its login stay). */
  otherProfiles: string[];
  records: DeleteRecord[];
  replies: DeleteReply[];
  /** Stored PDFs and photos ("fs://id"). */
  files: string[];
  notifications: string[];
  /** Freed scan times this account had asked for: the claim is cleared. */
  claims: string[];
}

export const fileRefs = (r: Row) =>
  [r.requisitionUrl, r.fileUrl].filter((u): u is string => typeof u === "string" && u.startsWith("fs://"));

/** Adds a record once. */
export function addRecord(plan: Pick<DeletePlan, "records">, col: Collection, id: string) {
  if (!plan.records.some((r) => r.col === col && r.id === id)) plan.records.push({ col, id });
}

/**
 * A record found through an appointment is removed only if it is for the same patient (or nobody), so a mistake in
 * an old record can never pull in another patient's data.
 */
export const samePatient = (r: Row, uid: string) => !r.patientId || r.patientId === uid;

const plural = (n: number, one: string, many = one + "s") => `${n} ${n === 1 ? one : many}`;

/** Plain lines for the confirm box: what will be removed. */
export function describePlan(p: DeletePlan): string[] {
  const n = (col: Collection) => p.records.filter((r) => r.col === col).length;
  const lines = [
    plural(p.profileIds.length, "patient record"),
    n("appointments") && plural(n("appointments"), "scan or visit"),
    n("reports") && plural(n("reports"), "report"),
    n("followUpRequests") && plural(n("followUpRequests"), "follow-up question") + (p.replies.length ? ` with ${plural(p.replies.length, "reply", "replies")}` : ""),
    n("followUps") && plural(n("followUps"), "staff follow-up note"),
    n("therapyPlans") && plural(n("therapyPlans"), "therapy plan"),
    n("staffNotes") && plural(n("staffNotes"), "staff note"),
    n("changeRequests") && plural(n("changeRequests"), "change request"),
    n("documents") && plural(n("documents"), "uploaded document"),
    p.files.length && plural(p.files.length, "stored file") + " (PDFs and photos)",
    p.notifications.length && plural(p.notifications.length, "app message"),
    p.claims.length && plural(p.claims.length, "freed-time request"),
    p.accountUid && `their app account record${p.accountEmail ? ` (${p.accountEmail})` : ""}`,
  ];
  return lines.filter((x): x is string => typeof x === "string" && x.length > 0);
}

/** The typed name must match the patient's name (case and extra spaces ignored). */
export const nameMatches = (typed: string, name: string) => {
  const norm = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();
  return norm(typed).length > 0 && norm(typed) === norm(name);
};

/** One line for the access log. */
export function auditDetail(p: DeletePlan) {
  return `${p.name}: deleted as a test patient. ${describePlan(p).join(", ")}`;
}
