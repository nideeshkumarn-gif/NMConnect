import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from "react";
import { useApp, useCollection, useReplies } from "../data";
import { Dates, Messages, isScan, serviceLabel } from "../model";
import { Card, Chips, Empty, Modal, Muted, OpenFileButton, readFile } from "../ui";
/** Scans done this long ago without any follow-up record are suggested for a first follow-up. */
const FIRST_AFTER_DAYS = 7;
const LOOK_BACK_DAYS = 180;
export function useFollowUpsDue() {
    const { rows: appts } = useCollection("appointments");
    const { rows: fus } = useCollection("followUps");
    const today = Dates.today();
    const tracked = new Set(fus.map((f) => f.appointmentId));
    const fresh = appts
        .filter((a) => isScan(a.type) && (a.status === "COMPLETED" || a.status === "REPORT_READY") && !tracked.has(a.id)
        && a.dateTime <= Dates.addDays(today, -FIRST_AFTER_DAYS) && a.dateTime >= Dates.addDays(today, -LOOK_BACK_DAYS))
        .map((a) => ({ a, f: undefined, key: "a" + a.id }));
    const dueOpen = fus
        .filter((f) => f.status === "OPEN" && (!f.nextDate || f.nextDate <= today))
        .map((f) => ({ a: appts.find((x) => x.id === f.appointmentId), f, key: f.id }));
    return { due: [...dueOpen, ...fresh], fus, appts };
}
export function FollowUps() {
    const { busy } = useApp();
    const { due, fus, appts } = useFollowUpsDue();
    const [tab, setTab] = useState("due");
    const [editing, setEditing] = useState(null);
    const [asking, setAsking] = useState(null);
    const { rows: requests } = useCollection("followUpRequests");
    const answered = requests.filter((q) => q.status === "ANSWERED").length;
    const withAppt = (f) => ({ a: appts.find((x) => x.id === f.appointmentId), f, key: f.id });
    const rows = tab === "due" ? due
        : fus.filter((f) => f.status === (tab === "open" ? "OPEN" : "CLOSED")).sort((a, b) => (a.nextDate || Infinity) - (b.nextDate || Infinity) || b.updatedAt - a.updatedAt).map(withAppt);
    return (_jsxs(_Fragment, { children: [_jsxs("div", { className: "title-row", children: [_jsx("h1", { children: "Follow-ups" }), _jsxs("div", { className: "seg", children: [_jsxs("button", { className: tab === "due" ? "on" : "", onClick: () => setTab("due"), children: ["Due now (", due.length, ")"] }), _jsx("button", { className: tab === "open" ? "on" : "", onClick: () => setTab("open"), children: "Open" }), _jsx("button", { className: tab === "closed" ? "on" : "", onClick: () => setTab("closed"), children: "Closed" }), _jsxs("button", { className: tab === "asked" ? "on" : "", onClick: () => setTab("asked"), children: ["Asked in app", answered ? ` (${answered} new)` : ""] })] })] }), tab === "asked" ? _jsx(Requests, { requests: requests }) : _jsxs(_Fragment, { children: [_jsxs("p", { className: "muted", style: { marginTop: -8, marginBottom: 18 }, children: ["Histopathology, investigations and how patients are doing. Scans appear here ", FIRST_AFTER_DAYS, " days after the scan."] }), _jsx(Card, { children: rows.length === 0 ? _jsx(Empty, { children: tab === "due" ? "Nothing due. Well done." : "None." }) : (_jsxs("table", { className: "table", children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { children: "Patient" }), _jsx("th", { children: "Scan" }), _jsx("th", { children: "Histopathology" }), _jsx("th", { children: "Investigations" }), _jsx("th", { children: "Present condition" }), _jsx("th", { children: "Next" }), _jsx("th", {})] }) }), _jsx("tbody", { children: rows.map((r) => {
                                        const name = r.f?.patientName || r.a?.patientName || "";
                                        const type = r.f?.type || r.a?.type;
                                        return (_jsxs("tr", { children: [_jsxs("td", { children: [_jsx("b", { children: name }), r.f?.reason && _jsxs(Muted, { children: [r.f.source === "REPORTER" ? "From reporting: " : "", r.f.reason] }), r.f && _jsxs(Muted, { children: ["Updated ", Dates.date(r.f.updatedAt), r.f.updatedBy ? ` by ${r.f.updatedBy}` : ""] })] }), _jsxs("td", { children: [type ? serviceLabel(type) : "", r.a?.dateTime ? _jsx(Muted, { children: Dates.date(r.a.dateTime) }) : null] }), _jsx("td", { children: r.f?.histopathStatus || _jsx(Muted, { children: "\u2014" }) }), _jsx("td", { children: r.f?.investigations || _jsx(Muted, { children: "\u2014" }) }), _jsx("td", { children: r.f?.presentCondition || _jsx(Muted, { children: "\u2014" }) }), _jsx("td", { className: "nowrap", children: r.f?.nextDate ? Dates.date(r.f.nextDate) : r.f ? "" : _jsx("span", { className: "chip chip-requested", children: "First follow-up" }) }), _jsxs("td", { className: "actions", children: [r.a && (_jsx("button", { className: "btn-outline", disabled: busy, onClick: () => setAsking(r.a), children: "Ask patient" })), _jsx("button", { onClick: () => setEditing(r), children: "Update" })] })] }, r.key));
                                    }) })] })) })] }), editing && _jsx(Editor, { row: editing, onClose: () => setEditing(null) }), asking && _jsx(AskPatient, { a: asking, onClose: () => setAsking(null), onSent: () => { setAsking(null); setTab("asked"); } })] }));
}
function Editor({ row, onClose }) {
    const { staff, run, busy, user } = useApp();
    const a = row.a;
    const base = row.f ?? {
        id: "", appointmentId: a?.id ?? "", patientId: a?.patientId ?? "", personId: a?.personId ?? "", patientName: a?.patientName ?? "",
        type: a?.type ?? "OPD_CONSULT", histopathStatus: "", investigations: "", presentCondition: "", notes: "", nextDate: 0,
        status: "OPEN", updatedAt: 0, updatedBy: "",
    };
    const [f, setF] = useState(base);
    const [next, setNext] = useState(base.nextDate ? Dates.toInput(base.nextDate) : "");
    const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
    return (_jsxs(Modal, { title: `Follow-up: ${f.patientName}`, onClose: onClose, children: [_jsxs("div", { className: "card card-soft", children: [serviceLabel(f.type), a?.dateTime ? ` · ${Dates.date(a.dateTime)}` : ""] }), _jsxs("label", { className: "field", children: [_jsx("span", { children: "Histopathology" }), _jsx("input", { value: f.histopathStatus, onChange: set("histopathStatus"), placeholder: "e.g. Adenocarcinoma, Gleason 7" })] }), _jsx(Chips, { options: ["Awaited", "Received", "Not done", "Not applicable"], value: f.histopathStatus, label: (x) => x, onChange: (x) => setF({ ...f, histopathStatus: x }) }), _jsxs("label", { className: "field", children: [_jsx("span", { children: "Other investigations" }), _jsx("input", { value: f.investigations, onChange: set("investigations"), placeholder: "e.g. CECT done, PSA 2.1" })] }), _jsxs("label", { className: "field", children: [_jsx("span", { children: "Present condition" }), _jsx("input", { value: f.presentCondition, onChange: set("presentCondition"), placeholder: "e.g. Stable, on chemotherapy" })] }), _jsxs("label", { className: "field", children: [_jsx("span", { children: "Notes" }), _jsx("textarea", { rows: 3, value: f.notes, onChange: set("notes") })] }), _jsxs("div", { className: "row", children: [_jsxs("label", { className: "field", style: { margin: 0 }, children: [_jsx("span", { children: "Next follow-up" }), _jsx("input", { type: "date", value: next, onChange: (e) => setNext(e.target.value) })] }), _jsxs("label", { className: "switch", style: { marginTop: 22 }, children: [_jsx("input", { type: "checkbox", checked: f.status === "CLOSED", onChange: (e) => setF({ ...f, status: e.target.checked ? "CLOSED" : "OPEN" }) }), _jsx("span", { children: "Follow-up complete (close)" })] })] }), _jsxs("div", { className: "modal-actions", children: [_jsx("button", { className: "btn-outline", onClick: onClose, children: "Cancel" }), _jsx("button", { disabled: busy, onClick: async () => {
                            const saved = { ...f, nextDate: next ? Dates.fromInput(next) : 0 };
                            if (await run(() => staff.saveFollowUp(saved, user.name || user.email), "Follow-up saved."))
                                onClose();
                        }, children: "Save" })] })] }));
}
function AskPatient({ a, onClose, onSent }) {
    const { staff, run, busy, user } = useApp();
    const [msg, setMsg] = useState(Messages.followUpQuestion());
    return (_jsxs(Modal, { title: `Ask ${a.patientName}`, onClose: onClose, children: [_jsxs(Muted, { children: [serviceLabel(a.type), a.dateTime ? ` · ${Dates.date(a.dateTime)}` : "", ". The patient sees this in the app and can reply or send documents."] }), _jsxs("label", { className: "field", children: [_jsx("span", { children: "Message" }), _jsx("textarea", { rows: 3, value: msg, onChange: (e) => setMsg(e.target.value) })] }), _jsx(Chips, { options: ["Please send your histopathology report and tell us how you are.", "Please send your latest blood test results.", "How are you feeling now?"], value: msg, label: (x) => x, onChange: setMsg }), _jsxs("div", { className: "modal-actions", children: [_jsx("button", { className: "btn-outline", onClick: onClose, children: "Cancel" }), _jsx("button", { disabled: busy || !msg.trim(), onClick: async () => { if (await run(() => staff.askForFollowUp(a, msg, user.name || user.email), `Sent to ${a.patientName}.`))
                            onSent(); }, children: "Send" })] })] }));
}
const REQ_ORDER = { ANSWERED: 0, OPEN: 1, CLOSED: 2 };
const REQ_CHIP = { ANSWERED: ["chip-confirmed", "Replied"], OPEN: ["chip-requested", "Waiting"], CLOSED: ["", "Closed"] };
function Requests({ requests }) {
    const [open, setOpen] = useState(null);
    const list = [...requests].sort((x, y) => REQ_ORDER[x.status] - REQ_ORDER[y.status] || Math.max(y.lastReplyAt, y.createdAt) - Math.max(x.lastReplyAt, x.createdAt));
    const current = open && requests.find((q) => q.id === open.id);
    return (_jsxs(Card, { children: [list.length === 0 ? _jsx(Empty, { children: "No questions sent to patients yet. Use Ask patient, or send one from the reporting apps." }) : (_jsxs("table", { className: "table", children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { children: "Patient" }), _jsx("th", { children: "Scan" }), _jsx("th", { children: "Asked" }), _jsx("th", { children: "Status" }), _jsx("th", {})] }) }), _jsx("tbody", { children: list.map((q) => (_jsxs("tr", { children: [_jsxs("td", { children: [_jsx("b", { children: q.patientName }), _jsxs(Muted, { children: [q.createdBy, " \u00B7 ", Dates.date(q.createdAt)] })] }), _jsx("td", { children: serviceLabel(q.type) }), _jsx("td", { style: { maxWidth: 360 }, children: q.message }), _jsxs("td", { className: "nowrap", children: [_jsx("span", { className: `chip ${REQ_CHIP[q.status][0]}`, children: REQ_CHIP[q.status][1] }), q.lastReplyAt > 0 && _jsx(Muted, { children: Dates.date(q.lastReplyAt) })] }), _jsx("td", { className: "actions", children: _jsx("button", { onClick: () => setOpen(q), children: "Open" }) })] }, q.id))) })] })), current && _jsx(RequestThread, { q: current, onClose: () => setOpen(null) })] }));
}
function RequestThread({ q, onClose }) {
    const { staff, run, busy, user } = useApp();
    const replies = useReplies(q.id);
    const [text, setText] = useState("");
    const from = { uid: user.uid, name: user.name || user.email };
    return (_jsxs(Modal, { title: `Follow-up: ${q.patientName}`, onClose: onClose, children: [_jsxs("div", { className: "card card-soft", children: [_jsx("b", { children: serviceLabel(q.type) }), _jsx("div", { children: q.message }), _jsxs(Muted, { children: [q.createdBy, " \u00B7 ", Dates.dateTime(q.createdAt)] })] }), _jsxs("div", { className: "tc-msgs", style: { maxHeight: 340 }, children: [replies.length === 0 && _jsx(Muted, { children: "No reply yet." }), replies.map((m) => (_jsxs("div", { className: `bubble ${m.fromStaff ? "me" : ""}`, children: [_jsxs("div", { className: "bubble-meta", children: [m.fromName, " \u00B7 ", Dates.dateTime(m.createdAt)] }), m.text && _jsx("div", { className: "bubble-text", children: m.text }), m.fileUrl && _jsx("div", { className: "row", style: { marginTop: 4 }, children: _jsx(OpenFileButton, { fileRef: m.fileUrl, label: `Open ${m.fileName || "file"}` }) })] }, m.id)))] }), q.status !== "CLOSED" && (_jsxs(_Fragment, { children: [_jsxs("label", { className: "field", children: [_jsx("span", { children: "Reply" }), _jsx("textarea", { rows: 2, value: text, onChange: (e) => setText(e.target.value) })] }), _jsxs("div", { className: "row", children: [_jsx("button", { disabled: busy || !text.trim(), onClick: async () => { if (await run(() => staff.replyFollowUp(q, from, text), "Reply sent."))
                                    setText(""); }, children: "Send" }), _jsxs("label", { className: "btn-like", children: ["Attach file", _jsx("input", { type: "file", hidden: true, accept: "application/pdf,image/*", onChange: async (e) => {
                                            const f = e.target.files?.[0];
                                            e.target.value = "";
                                            if (f)
                                                await run(async () => staff.replyFollowUp(q, from, text, await readFile(f)), "File sent.");
                                        } })] })] })] })), _jsxs("div", { className: "modal-actions", children: [q.status === "CLOSED"
                        ? _jsx("button", { className: "btn-outline", disabled: busy, onClick: () => run(() => staff.setFollowUpRequestStatus(q, "OPEN"), "Reopened."), children: "Reopen" })
                        : _jsx("button", { className: "btn-outline", disabled: busy, onClick: () => run(() => staff.setFollowUpRequestStatus(q, "CLOSED"), "Closed."), children: "Close follow-up" }), _jsx("button", { onClick: onClose, children: "Done" })] })] }));
}
