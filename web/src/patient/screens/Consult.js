import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useRef, useState } from "react";
import { DAY_NAMES, Dates, isoWeekday } from "../../model";
import { canTeleconsult } from "../actions";
import { pickFile, toLocalFile } from "../files";
import { go } from "../router";
import { useApp, useMessages } from "../store";
import { Card, Chips, DayPicker, Empty, Field, Icon, Muted, Row, SectionTitle, Sheet, Title, useFileViewer } from "../ui";
import { MAX_VOICE_SEC, VoiceRecorder, mmss } from "../voice";
export function ConsultsScreen() {
    const { consults, user, loaded } = useApp();
    const open = consults.filter((c) => c.status === "OPEN");
    const closed = consults.filter((c) => c.status !== "OPEN");
    return (_jsxs("div", { className: "screen", children: [_jsxs(Card, { highlight: true, children: [_jsx(Title, { children: "Ask a doctor from home" }), _jsx(Muted, { children: "Live far away? Send your latest reports and your question. Your doctor replies here with messages, voice notes and, if needed, investigations or medicines. Only you and that doctor can see the conversation." }), _jsx("button", { className: "btn", onClick: () => go("newconsult"), children: "Start a teleconsultation" })] }), _jsx(SectionTitle, { children: "Open" }), loaded && !open.length && _jsx(Empty, { children: "No open teleconsultations." }), open.map((c) => {
                const forYou = !!c.lastMessageBy && c.lastMessageBy !== user.uid;
                return (_jsxs(Card, { highlight: forYou, onClick: () => go(`consult/${c.id}`), children: [_jsx(Title, { children: c.doctorName }), _jsxs(Muted, { children: ["For ", c.patientName, " \u00B7 started ", Dates.date(c.createdAt)] }), _jsxs("p", { className: forYou ? "strong" : "", children: [forYou ? "New: " : "You: ", c.lastMessagePreview] })] }, c.id));
            }), closed.length > 0 && (_jsxs(_Fragment, { children: [_jsx(SectionTitle, { children: "Earlier" }), closed.map((c) => (_jsxs(Card, { onClick: () => go(`consult/${c.id}`), children: [_jsx(Title, { children: c.doctorName }), _jsx(Muted, { children: c.movedToDoctorName ? `Moved to ${c.movedToDoctorName}` : `Closed ${Dates.date(c.closedAt)} · tap to read the advice again` })] }, c.id)))] }))] }));
}
export function NewConsultScreen() {
    const { people, doctors, holidays, act, run, busy } = useApp();
    const [personId, setPersonId] = useState(null);
    const [doctorId, setDoctorId] = useState(null);
    const [date, setDate] = useState(null);
    const [question, setQuestion] = useState("");
    const [files, setFiles] = useState([]);
    const person = people.find((p) => p.id === personId) ?? people[0];
    const available = doctors.filter(canTeleconsult);
    const doctor = available.find((d) => d.id === doctorId);
    const add = async (accept) => {
        const f = await pickFile(accept);
        if (!f)
            return;
        const r = await run(() => toLocalFile(f));
        if (r)
            setFiles((x) => [...x, r.value].slice(0, 5));
    };
    return (_jsxs("div", { className: "screen", children: [_jsx(SectionTitle, { children: "Who is this for?" }), _jsx(Chips, { options: people, value: person, label: (p) => p.name, onChange: (p) => setPersonId(p.id) }), _jsx(SectionTitle, { children: "Which doctor?" }), !available.length && _jsx(Muted, { children: "Teleconsultation isn't available just yet. Please call us, or book an OPD visit." }), available.map((d) => (_jsxs(Card, { highlight: d.id === doctorId, onClick: () => { setDoctorId(d.id); setDate(null); }, children: [_jsx(Title, { children: d.name }), _jsx(Muted, { children: [d.designation, "Replies on " + [...d.opdDays].sort().map((x) => DAY_NAMES[x - 1]).join(", ")].filter(Boolean).join(" · ") }), !d.availableToday && _jsxs(Muted, { children: ["Not in today", d.note ? `: ${d.note}` : ""] })] }, d.id))), doctor && (_jsxs(_Fragment, { children: [_jsx("span", { className: "field-label", children: "Day for the consultation" }), _jsx(DayPicker, { value: date, onChange: setDate, selectable: (d) => doctor.opdDays.includes(isoWeekday(d)) && !holidays.some((h) => Dates.sameDay(h.date, d)) })] })), _jsx(SectionTitle, { children: "Your question" }), _jsx(Field, { label: "What would you like advice about?", hint: "For example: new symptoms, latest test results, whether to continue a medicine.", children: _jsx("textarea", { rows: 4, value: question, onChange: (e) => setQuestion(e.target.value) }) }), _jsx(SectionTitle, { children: "Latest investigation reports" }), _jsxs(Row, { children: [_jsx("button", { className: "btn-outline", disabled: files.length >= 5 || busy, onClick: () => add("image/*"), children: "Add photo" }), _jsx("button", { className: "btn-outline", disabled: files.length >= 5 || busy, onClick: () => add("application/pdf"), children: "Add PDF" })] }), files.map((f, i) => (_jsxs("div", { className: "file-row", children: [_jsxs("span", { children: ["\uD83D\uDCCE ", f.name] }), _jsx("button", { className: "btn-text", onClick: () => setFiles((x) => x.filter((_, j) => j !== i)), children: "Remove" })] }, i))), _jsx(Muted, { children: "Up to 5 files, 5 MB each. Blood tests, scans, discharge summaries all help." }), _jsx("button", { className: "btn btn-wide", disabled: busy || !person || !doctor || date === null || !question.trim(), onClick: async () => {
                    if (!person || !doctor || date === null)
                        return;
                    const r = await run(() => act.startConsult(person, doctor, date, question.trim(), files), "Sent. Your doctor will reply here.");
                    if (r)
                        go(`consult/${r.value}`, true);
                }, children: busy ? "Sending…" : "Send to the doctor" }), _jsx(Muted, { children: "Each teleconsultation is for one question. Once it's closed, you can book a new one anytime." })] }));
}
export function ConsultChat({ id }) {
    const { consults, user, doctors, act, run, busy, toast } = useApp();
    const c = consults.find((x) => x.id === id);
    const messages = useMessages(id);
    const files = useFileViewer();
    const [text, setText] = useState("");
    const [confirmClose, setConfirmClose] = useState(false);
    const [chooseDoctor, setChooseDoctor] = useState(false);
    const [recording, setRecording] = useState(false);
    const [seconds, setSeconds] = useState(0);
    const recorder = useRef(null);
    const end = useRef(null);
    useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [messages?.length]);
    useEffect(() => {
        if (!recording)
            return;
        setSeconds(0);
        const t = setInterval(() => setSeconds((s) => s + 1), 1000);
        return () => clearInterval(t);
    }, [recording]);
    useEffect(() => () => recorder.current?.cancel(), []);
    if (!c)
        return _jsx("div", { className: "screen", children: _jsx(Muted, { children: "Loading\u2026" }) });
    const open = c.status === "OPEN";
    const stopAndSend = async () => {
        const r = recorder.current;
        recorder.current = null;
        setRecording(false);
        const res = await r?.stop();
        if (res)
            await run(() => act.send(c, "VOICE", "", res.file, res.sec));
    };
    const startRecording = async () => {
        try {
            const r = new VoiceRecorder();
            await r.start(() => void stopAndSend());
            recorder.current = r;
            setRecording(true);
        }
        catch {
            toast("Please allow the microphone for NMConnect (Settings → Safari → Microphone) to send a voice note.");
        }
    };
    const attach = async () => {
        const f = await pickFile("image/*,application/pdf");
        if (!f)
            return;
        await run(async () => act.send(c, "FILE", "", await toLocalFile(f)));
    };
    const others = doctors.filter((d) => canTeleconsult(d) && d.id !== c.doctorId);
    return (_jsxs("div", { className: "chat", children: [_jsxs("div", { className: "chat-list", children: [_jsxs(Card, { children: [_jsx(Title, { children: c.doctorName }), _jsxs(Muted, { children: ["For ", c.patientName] }), c.preferredDate > 0 && _jsxs(Muted, { children: ["Asked for ", Dates.date(c.preferredDate)] }), !open
                                ? _jsx("p", { className: "warn-text", children: c.movedToDoctorName ? `Moved to ${c.movedToDoctorName}` : `Closed on ${Dates.date(c.closedAt)}` })
                                : _jsx(Muted, { children: "Your doctor will reply here, usually on the day you chose. For an emergency, please go to the nearest hospital." })] }), messages === null && _jsx(Muted, { children: "Loading messages\u2026" }), messages?.map((m) => _jsx(Bubble, { m: m, mine: m.fromUid === user.uid, onOpen: () => files.open(m.fileUrl) }, m.id)), _jsx("div", { ref: end })] }), open ? (_jsxs("div", { className: "composer", children: [_jsxs(Row, { children: [_jsx("button", { className: "btn-text", onClick: () => setChooseDoctor(true), children: "Another doctor" }), _jsx("button", { className: "btn-text", onClick: () => setConfirmClose(true), children: "Close session" })] }), recording ? (_jsxs("div", { className: "rec", children: [_jsx("span", { className: "rec-dot", "aria-hidden": true }), " ", _jsxs("span", { className: "rec-time", children: ["Recording ", mmss(seconds), " / ", mmss(MAX_VOICE_SEC)] }), _jsx("button", { className: "btn-text", onClick: () => { recorder.current?.cancel(); recorder.current = null; setRecording(false); }, children: "Cancel" }), _jsx("button", { className: "btn", onClick: () => void stopAndSend(), children: "Send" })] })) : (_jsxs("form", { className: "compose-row", onSubmit: async (e) => {
                            e.preventDefault();
                            if (text.trim() && await run(() => act.send(c, "TEXT", text.trim())))
                                setText("");
                        }, children: [_jsx("button", { type: "button", className: "icon-btn", "aria-label": "Attach a report or photo", disabled: busy, onClick: attach, children: _jsx(Icon, { name: "clip" }) }), _jsx("textarea", { rows: 1, placeholder: "Type a message", value: text, onChange: (e) => setText(e.target.value) }), text.trim()
                                ? _jsx("button", { className: "icon-btn send", "aria-label": "Send", disabled: busy, children: _jsx(Icon, { name: "send" }) })
                                : _jsx("button", { type: "button", className: "icon-btn send", "aria-label": "Record a voice note", disabled: busy, onClick: startRecording, children: _jsx(Icon, { name: "mic" }) })] }))] })) : (_jsxs("div", { className: "composer", children: [_jsx(Muted, { children: "This teleconsultation is closed." }), _jsx("button", { className: "btn btn-wide", onClick: () => go("newconsult"), children: "Book a new teleconsultation" })] })), confirmClose && (_jsxs(Sheet, { title: "Close this teleconsultation?", onClose: () => setConfirmClose(false), children: [_jsx("p", { children: "You won't be able to send more messages here. For fresh advice you can book a new teleconsultation." }), _jsxs(Row, { children: [_jsx("button", { className: "btn", onClick: async () => { setConfirmClose(false); await run(() => act.closeConsult(c), "Closed. Take care."); }, children: "Close" }), _jsx("button", { className: "btn-text", onClick: () => setConfirmClose(false), children: "Keep open" })] })] })), chooseDoctor && (_jsxs(Sheet, { title: "Consult another doctor", onClose: () => setChooseDoctor(false), children: [_jsxs(Muted, { children: ["If ", c.doctorName, " can't reply, another doctor can help. Your question and reports go with it; this chat will be closed."] }), !others.length && _jsx(Muted, { children: "No other doctor is taking teleconsultations right now." }), _jsx("div", { className: "stack", children: others.map((d) => (_jsxs("button", { className: "btn-outline btn-wide", disabled: busy, onClick: async () => {
                                setChooseDoctor(false);
                                const r = await run(() => act.switchDoctor(c, d), `Moved to ${d.name}`);
                                if (r)
                                    go(`consult/${r.value}`, true);
                            }, children: [d.name, d.availableToday ? "" : " (not in today)"] }, d.id))) })] })), files.view] }));
}
function Bubble({ m, mine, onOpen }) {
    return (_jsx("div", { className: `bubble-row ${mine ? "mine" : ""}`, children: _jsxs("div", { className: `bubble ${m.kind === "ADVICE" ? "advice" : mine ? "me" : "them"}`, children: [!mine && _jsx("div", { className: "bubble-from", children: m.fromName }), m.kind === "TEXT" && _jsx("p", { className: "prewrap", children: m.text }), m.kind === "FILE" && (_jsxs(_Fragment, { children: [_jsxs("b", { children: ["\uD83D\uDCCE ", m.fileName] }), m.text && _jsx("p", { children: m.text }), _jsx("button", { className: "btn-text", onClick: onOpen, children: "Open" })] })), m.kind === "VOICE" && _jsx(VoiceNote, { m: m }), m.kind === "ADVICE" && m.advice && _jsx(AdviceView, { a: m.advice }), _jsx("div", { className: "bubble-time", children: Dates.dateTime(m.createdAt) })] }) }));
}
function VoiceNote({ m }) {
    const { driver, toast } = useApp();
    const [url, setUrl] = useState(null);
    const [loading, setLoading] = useState(false);
    useEffect(() => () => { if (url)
        URL.revokeObjectURL(url); }, [url]);
    if (url)
        return _jsx("audio", { controls: true, autoPlay: true, src: url });
    return (_jsxs("button", { className: "voice", disabled: loading, onClick: async () => {
            setLoading(true);
            try {
                const f = await driver.fetchFile(m.fileUrl);
                setUrl(URL.createObjectURL(new Blob([f.bytes], { type: f.mime || "audio/mp4" })));
            }
            catch {
                toast("Sorry, this voice note couldn't be loaded. Please try again.");
            }
            finally {
                setLoading(false);
            }
        }, children: [_jsx(Icon, { name: "play", size: 18 }), " ", loading ? "Loading…" : `Voice note · ${mmss(m.durationSec)}`] }));
}
/** The doctor's advice, laid out like a prescription. */
function AdviceView({ a }) {
    const tests = a.investigations.split("\n").map((x) => x.trim()).filter(Boolean);
    return (_jsxs("div", { className: "rx", children: [_jsx("h4", { children: "Advice & prescription" }), tests.length > 0 && (_jsxs(_Fragment, { children: [_jsx("b", { children: "Investigations advised" }), _jsx("ul", { children: tests.map((t) => _jsx("li", { children: t }, t)) })] })), a.medicines.length > 0 && (_jsxs(_Fragment, { children: [_jsx("b", { children: "\u211E Medicines" }), _jsx("ol", { children: a.medicines.map((med, i) => (_jsxs("li", { children: [_jsxs("span", { className: "rx-med", children: [med.name, med.dose ? `  ${med.dose}` : ""] }), [med.frequency, med.duration].filter(Boolean).length > 0 && _jsx("span", { className: "rx-how", children: [med.frequency, med.duration].filter(Boolean).join(" · ") })] }, i))) })] })), a.advice && (_jsxs(_Fragment, { children: [_jsx("b", { children: "Advice" }), _jsx("p", { className: "prewrap", children: a.advice })] })), a.followUp && (_jsxs(_Fragment, { children: [_jsx("b", { children: "Follow-up" }), _jsx("p", { children: a.followUp })] }))] }));
}
