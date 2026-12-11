import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { Dates, SERVICE_TYPES, serviceLabel } from "../../model";
import { useApp } from "../store";
import { Card, Empty, Muted, SectionTitle, Title, useFileViewer } from "../ui";
export function ReportsScreen() {
    const { reports, appointments, loaded } = useApp();
    const files = useFileViewer();
    const inProgress = appointments.filter((a) => a.status === "COMPLETED");
    return (_jsxs("div", { className: "screen", children: [inProgress.length > 0 && (_jsxs(_Fragment, { children: [_jsx(SectionTitle, { children: "Being reported" }), inProgress.map((a) => (_jsxs(Card, { children: [_jsx(Title, { children: serviceLabel(a.type) }), _jsxs(Muted, { children: ["Your scan on ", Dates.date(a.dateTime), " was completed successfully. Your report will be uploaded here as soon as it's ready."] })] }, a.id)))] })), _jsx(SectionTitle, { children: "Ready" }), loaded && !reports.length && _jsx(Empty, { children: "No reports yet. We'll let you know the moment one is ready." }), reports.map((r) => {
                const gamma = r.type && SERVICE_TYPES[r.type]?.category === "GAMMA";
                return (_jsxs(Card, { highlight: r.collectedAt === 0, children: [_jsx(Title, { children: r.title }), r.patientName && _jsxs(Muted, { children: ["For ", r.patientName] }), _jsxs(Muted, { children: ["Ready on ", Dates.date(r.readyAt)] }), r.summary && _jsx("p", { className: "prewrap", children: r.summary }), r.fileUrl && _jsx("button", { className: "btn", onClick: () => files.open(r.fileUrl), children: "Open report" }), r.collectedAt === 0
                            ? _jsxs("p", { className: "strong", children: ["Please collect the ink-signed hard copy of this report", gamma ? ", with the scan images," : "", " from the department. The copy in the app is for your convenience."] })
                            : _jsxs("p", { className: "accent-text", children: ["Hard copy collected on ", Dates.date(r.collectedAt), r.collectedBy && r.collectedBy !== "Self" ? ` by ${r.collectedBy}` : ""] })] }, r.id));
            }), _jsx(Muted, { children: "Reports can be hard to read. Please go over yours with your doctor, or visit our OPD, and we'll gladly explain." }), files.view] }));
}
