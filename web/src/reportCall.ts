import { isMobile, mobile10 } from "./mobile";
import type { Person, UserProfile } from "./model";

/**
 * "Call when the report is ready": patients on the iPhone (web) app may not notice the in-app alert, so staff
 * phone them instead. Returns the 10-digit mobile to call and the app they use, or null for anyone else (Android
 * app users, patients without the app, or no usable mobile). Same rule as the Android staff app (ReportCall.kt).
 */
export function reportCall(people: Person[], users: UserProfile[], r: { personId?: string; patientId: string }) {
  if (!r.patientId) return null;
  const account = users.find((u) => u.uid === r.patientId);
  const app = account?.appUsed;
  if (app !== "IPHONE" && app !== "WEB") return null;
  const own = people.find((p) => p.id && p.id === r.personId)?.mobile || "";
  const mobile = isMobile(own) ? own : account?.phone || "";
  return isMobile(mobile) ? { mobile: mobile10(mobile), app: app === "IPHONE" ? "iPhone" : "web" } : null;
}
