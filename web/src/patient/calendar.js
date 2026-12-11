import { Dates, serviceLabel } from "../model";
import { DepartmentInfo, PrepGuide } from "./guides";
const stamp = (ms) => new Date(ms).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const esc = (s) => s.replace(/\\/g, "\\\\").replace(/;/g, "\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
/**
 * Free, reliable reminders on iPhone: the visit goes into the phone's own Calendar with alerts
 * the day before and two hours before, which work even when NMConnect is closed.
 */
export function calendarFile(a) {
    const minutes = a.type === "OPD_CONSULT" ? 60 : 180;
    const desc = [
        a.patientName ? `For ${a.patientName}` : "",
        a.doctorName ? `With ${a.doctorName}` : "",
        PrepGuide.whatToExpect(a.type),
        "How to prepare:",
        ...PrepGuide.forType(a.type).map((x) => `• ${x}`),
        `Need to change it? Open NMConnect, or call ${DepartmentInfo.phone}.`,
    ].filter(Boolean).join("\n");
    const ics = [
        "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//NMConnect//Patient//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
        "BEGIN:VEVENT",
        `UID:${a.id}-${a.dateTime}@nmconnect`,
        `DTSTAMP:${stamp(Date.now())}`,
        `DTSTART:${stamp(a.dateTime)}`,
        `DTEND:${stamp(a.dateTime + minutes * 60_000)}`,
        `SUMMARY:${esc(`${serviceLabel(a.type)} · ${DepartmentInfo.name}`)}`,
        `LOCATION:${esc(`${DepartmentInfo.hospital}, ${DepartmentInfo.address}`)}`,
        `DESCRIPTION:${esc(desc)}`,
        "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${esc(`Tomorrow: ${serviceLabel(a.type)} at ${Dates.time(a.dateTime)}`)}`, "TRIGGER:-P1D", "END:VALARM",
        "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${esc(`${serviceLabel(a.type)} at ${Dates.time(a.dateTime)}`)}`, "TRIGGER:-PT2H", "END:VALARM",
        "END:VEVENT", "END:VCALENDAR",
    ].join("\r\n");
    return ics;
}
export function addToCalendar(a) {
    const ics = calendarFile(a);
    // iPhone Safari opens a text/calendar link with "Add to Calendar".
    const link = document.createElement("a");
    link.href = "data:text/calendar;charset=utf-8," + encodeURIComponent(ics);
    link.download = `${serviceLabel(a.type).replace(/[^\w]+/g, "-")}.ics`;
    link.rel = "noopener";
    document.body.appendChild(link);
    link.click();
    link.remove();
}
