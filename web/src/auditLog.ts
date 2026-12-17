import { REQUEST_KIND_LABEL, STATUS_LABEL, serviceLabel, type AppointmentStatus, type RequestKind, type ServiceType } from "./model";

const p2 = (n: number) => String(n).padStart(2, "0");

/** "16/12/2026, 6:05 PM": day first, as the department writes dates. 0 means no date yet. */
export function stamp(ms: number): string {
  if (!ms) return "no date yet";
  const d = new Date(ms);
  const h = d.getHours() % 12 || 12;
  return `${p2(d.getDate())}/${p2(d.getMonth() + 1)}/${d.getFullYear()}, ${h}:${p2(d.getMinutes())} ${d.getHours() < 12 ? "AM" : "PM"}`;
}

type Visit = { patientName: string; type: ServiceType; dateTime: number };
const why = (reason: string) => (reason.trim() ? `. Reason: ${reason.trim()}` : "");

/** The "Details" text of each kind of entry: the patient's name first, then what happened, with dates as dd/mm/yyyy. */
export const AuditText = {
  added: (name: string) => name.trim(),
  booked: (v: Visit, at = v.dateTime) => `${v.patientName}: ${serviceLabel(v.type)} on ${stamp(at)}`,
  waitlisted: (v: Pick<Visit, "patientName" | "type">) => `${v.patientName}: ${serviceLabel(v.type)}, no date yet`,
  moved: (v: Visit, to: number, reason = "") => `${v.patientName}: ${serviceLabel(v.type)} moved from ${stamp(v.dateTime)} to ${stamp(to)}${why(reason)}`,
  unplanned: (v: Visit, reason = "") => `${v.patientName}: ${serviceLabel(v.type)} taken off ${stamp(v.dateTime)}${why(reason)}`,
  status: (v: Visit, s: AppointmentStatus) =>
    s === "CANCELLED" ? `${v.patientName}: ${serviceLabel(v.type)} on ${stamp(v.dateTime)}` : `${v.patientName}: ${serviceLabel(v.type)} on ${stamp(v.dateTime)}, now ${STATUS_LABEL[s]}`,
  answered: (r: { patientName: string; appointmentLabel?: string; kind: RequestKind }, approve: boolean) =>
    `${r.patientName}: ${REQUEST_KIND_LABEL[r.kind]}${r.appointmentLabel ? ` (${r.appointmentLabel})` : ""}, ${approve ? "approved" : "declined"}`,
};
