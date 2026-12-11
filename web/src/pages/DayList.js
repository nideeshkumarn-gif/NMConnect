import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from "react";
import { useApp, useCollection } from "../data";
import { Dates, serviceLabel } from "../model";
import { Card, Empty, Muted, PriorityTag, Section, StatusChip } from "../ui";
import { MobilityChip, usePeople } from "./Patients";
import { PublishReport } from "./PublishReport";
export function DayList() {
    const { staff, run, busy } = useApp();
    const { rows: appts, loading } = useCollection("appointments");
    const { people } = usePeople();
    const [day, setDay] = useState(Dates.today());
    const [reportFor, setReportFor] = useState(null);
    const ofDay = appts.filter((a) => Dates.sameDay(a.dateTime, day));
    const list = ofDay.filter((a) => a.status !== "CANCELLED").sort((a, b) => a.dateTime - b.dateTime);
    const toReport = appts.filter((a) => a.status === "COMPLETED").sort((a, b) => a.dateTime - b.dateTime);
    const nextToken = Math.max(0, ...ofDay.map((a) => a.queueNumber)) + 1;
    const waiting = list.filter((a) => a.status === "CHECKED_IN").length;
    const done = list.filter((a) => a.status === "COMPLETED" || a.status === "REPORT_READY").length;
    const isToday = day === Dates.today();
    const actions = (a) => {
        switch (a.status) {
            case "REQUESTED":
                return (_jsxs(_Fragment, { children: [_jsx("button", { disabled: busy, onClick: () => run(() => staff.setStatus(a, "CONFIRMED"), "Confirmed. The patient has been told."), children: "Confirm" }), _jsx("button", { disabled: busy, className: "btn-outline", onClick: () => confirm(`Decline ${a.patientName}'s ${serviceLabel(a.type)}?`) && run(() => staff.setStatus(a, "CANCELLED"), "Declined. The patient has been told gently."), children: "Decline" })] }));
            case "CONFIRMED":
                return (_jsxs(_Fragment, { children: [_jsx("button", { disabled: busy, onClick: () => run(() => staff.setStatus(a, "CHECKED_IN", nextToken), `Checked in with token ${nextToken}.`), children: "Check in" }), _jsx("button", { disabled: busy, className: "btn-outline", onClick: () => confirm(`Mark ${a.patientName} as did not attend?`) && run(() => staff.setStatus(a, "NO_SHOW")), children: "No-show" })] }));
            case "CHECKED_IN":
                return _jsx("button", { disabled: busy, onClick: () => run(() => staff.setStatus(a, "COMPLETED"), "Marked done."), children: "Mark done" });
            case "COMPLETED":
                return _jsx("button", { disabled: busy, onClick: () => setReportFor(a), children: "Publish report" });
            default:
                return null;
        }
    };
    return (_jsxs(_Fragment, { children: [_jsxs("div", { className: "daybar", children: [_jsx("button", { className: "btn-outline icon", onClick: () => setDay(Dates.addDays(day, -1)), "aria-label": "Previous day", children: "\u2039" }), _jsxs("h1", { children: [isToday ? "Today, " : "", Dates.date(day)] }), _jsx("button", { className: "btn-outline icon", onClick: () => setDay(Dates.addDays(day, 1)), "aria-label": "Next day", children: "\u203A" }), _jsx("input", { type: "date", value: Dates.toInput(day), onChange: (e) => e.target.value && setDay(Dates.fromInput(e.target.value)), "aria-label": "Pick a date" }), !isToday && _jsx("button", { className: "btn-text", onClick: () => setDay(Dates.today()), children: "Back to today" })] }), _jsxs("div", { className: "stats", children: [_jsxs("div", { className: "stat", children: [_jsx("b", { children: list.length }), _jsx("span", { children: "booked" })] }), _jsxs("div", { className: "stat stat-honey", children: [_jsx("b", { children: waiting }), _jsx("span", { children: "waiting" })] }), _jsxs("div", { className: "stat stat-sage", children: [_jsx("b", { children: done }), _jsx("span", { children: "done" })] })] }), _jsx(Card, { children: loading ? _jsx(Empty, { children: "Loading\u2026" }) : list.length === 0 ? _jsx(Empty, { children: "No appointments on this day." }) : (_jsxs("table", { className: "table", children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { children: "Time" }), _jsx("th", { children: "Token" }), _jsx("th", { children: "Patient" }), _jsx("th", { children: "Service" }), _jsx("th", { children: "Doctor" }), _jsx("th", { children: "Status" }), _jsx("th", {})] }) }), _jsx("tbody", { children: list.map((a) => (_jsxs("tr", { className: a.status === "CHECKED_IN" ? "row-hl" : "", children: [_jsx("td", { className: "nowrap", children: Dates.time(a.dateTime) }), _jsx("td", { children: a.queueNumber > 0 ? a.queueNumber : "" }), _jsxs("td", { children: [_jsx("b", { children: a.patientName }), _jsx(PriorityTag, { a: a }), (() => { const p = people.find((x) => x.id && x.id === a.personId); return p && p.mobility !== "WALKING" ? _jsxs(_Fragment, { children: [" ", _jsx(MobilityChip, { m: p.mobility })] }) : null; })(), a.status === "CONFIRMED" && a.patientConfirmedAt > 0 && _jsxs(_Fragment, { children: [" ", _jsx("span", { className: "chip chip-completed", children: "Patient confirmed" })] }), a.notes && _jsx(Muted, { children: a.notes })] }), _jsx("td", { children: serviceLabel(a.type) }), _jsx("td", { children: a.doctorName }), _jsx("td", { children: _jsx(StatusChip, { status: a.status }) }), _jsx("td", { className: "actions", children: actions(a) })] }, a.id))) })] })) }), toReport.length > 0 && (_jsx(Section, { title: "Awaiting report", count: toReport.length, children: _jsx(Card, { children: _jsx("table", { className: "table", children: _jsx("tbody", { children: toReport.map((a) => (_jsxs("tr", { children: [_jsx("td", { className: "nowrap", children: Dates.date(a.dateTime) }), _jsx("td", { children: _jsx("b", { children: a.patientName }) }), _jsx("td", { children: serviceLabel(a.type) }), _jsx("td", { className: "actions", children: _jsx("button", { onClick: () => setReportFor(a), children: "Publish report" }) })] }, a.id))) }) }) }) })), reportFor && _jsx(PublishReport, { appointment: reportFor, onClose: () => setReportFor(null) })] }));
}
