import department from "../../config/department.json";
import { isMobile, whatsAppLink } from "./mobile";
import type { Person } from "./model";

/** WhatsApp chat with "your report is ready" already typed (same words as the Android app); null without a usable mobile. */
export function reportReadyLink(people: Person[], r: { personId?: string; patientId: string; patientName: string }, name = r.patientName) {
  const own = people.find((p) => p.id && p.id === r.personId)?.mobile;
  const mobile = own || people.find((p) => r.patientId && p.accountId === r.patientId && p.relation === "SELF")?.mobile || "";
  if (!isMobile(mobile)) return null;
  const from = [department.name, department.hospital].filter(Boolean).join(", ") || "the Nuclear Medicine department";
  const text = `Dear ${name.trim()}, your report is ready.${r.patientId ? " You can see it in the NMConnect app." : ""} The signed copy can be collected from ${from}.`;
  return `${whatsAppLink(mobile)}?text=${encodeURIComponent(text)}`;
}
