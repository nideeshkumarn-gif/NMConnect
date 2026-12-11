import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useRef, useState } from "react";
import { useApp, useCollection, useMessages, useMyConsults } from "../data";
import { Dates, INVESTIGATION_CHIPS } from "../model";
import { Card, Empty, Modal, Muted, OpenFileButton, readFile } from "../ui";
const MAX_VOICE_SEC = 180;
/** Opens with patient messages the doctor hasn't answered yet. */
export const awaitingReply = (c, uid) => c.status === "OPEN" && c.lastMessageBy !== uid;
export function Teleconsult() {
    const { user } = useApp();
    const { rows: doctors } = useCollection("doctors");
    const { rows: consults, loading, error } = useMyConsults();
    const [tab, setTab] = useState("OPEN");
    const [openId, setOpenId] = useState(null);
    const me = doctors.find((d) => d.uid === user.uid);
    const list = consults
        .filter((c) => c.status === tab)
        .sort((a, b) => Number(awaitingReply(b, user.uid)) - Number(awaitingReply(a, user.uid)) || b.lastMessageAt - a.lastMessageAt);
    const current = consults.find((c) => c.id === openId) ?? null;
    return (_jsxs(_Fragment, { children: [_jsxs("div", { className: "title-row", children: [_jsx("h1", { children: "Teleconsult" }), _jsxs("div", { className: "seg", children: [_jsxs("button", { className: tab === "OPEN" ? "on" : "", onClick: () => setTab("OPEN"), children: ["Open (", consults.filter((c) => c.status === "OPEN").length, ")"] }), _jsx("button", { className: tab === "CLOSED" ? "on" : "", onClick: () => setTab("CLOSED"), children: "Closed" })] })] }), !me && (_jsxs("div", { className: "notice", children: ["Your login isn't linked to a doctor yet, so patients can't choose you for a teleconsultation. Go to ", _jsx("a", { href: "#manage", children: "Doctors & holidays" }), " and press ", _jsx("b", { children: "This is me" }), " on your card. Only you can see your own teleconsultations."] })), error && _jsx("div", { className: "error", children: error }), _jsxs("div", { className: "tc", children: [_jsx("div", { className: "tc-list", children: loading ? _jsx(Empty, { children: "Loading\u2026" }) : list.length === 0 ? _jsx(Empty, { children: tab === "OPEN" ? "No open teleconsultations." : "None closed yet." }) : list.map((c) => (_jsxs("button", { className: `tc-item ${c.id === openId ? "on" : ""}`, onClick: () => setOpenId(c.id), children: [_jsxs("div", { className: "row between", children: [_jsx("b", { children: c.patientName }), _jsx("small", { className: "muted", children: c.lastMessageAt ? Dates.date(c.lastMessageAt) : "" })] }), _jsxs("div", { className: "tc-preview", children: [awaitingReply(c, user.uid) && _jsx("span", { className: "dot", "aria-label": "Waiting for your reply" }), c.lastMessagePreview || c.question] })] }, c.id))) }), _jsx("div", { className: "tc-main", children: current ? _jsx(Conversation, { c: current }, current.id) : _jsx(Card, { children: _jsx(Empty, { children: "Choose a teleconsultation on the left." }) }) })] })] }));
}
function Conversation({ c }) {
    const { staff, run, busy, user } = useApp();
    const messages = useMessages(c.id);
    const [text, setText] = useState("");
    const [advising, setAdvising] = useState(false);
    const end = useRef(null);
    const from = { uid: user.uid, name: c.doctorName || user.name };
    const open = c.status === "OPEN";
    useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [messages.length]);
    const send = (msg, file) => run(() => staff.sendMessage(c, from, msg, file));
    return (_jsxs(Card, { className: "tc-conv", children: [_jsxs("div", { className: "tc-head", children: [_jsxs("div", { children: [_jsx("h2", { children: c.patientName }), _jsx(Muted, { children: c.patientSummary }), _jsxs(Muted, { children: ["Asked ", Dates.dateTime(c.createdAt), c.preferredDate ? ` · for ${Dates.date(c.preferredDate)}` : ""] })] }), open
                        ? _jsx("button", { className: "btn-outline", disabled: busy, onClick: () => confirm("Close this teleconsultation? The patient will need to book a new one for fresh advice.") && run(() => staff.closeConsult(c, user.uid), "Teleconsultation closed. The patient has been told."), children: "Close session" })
                        : _jsx("span", { className: "chip", children: c.movedToDoctorName ? `Moved to ${c.movedToDoctorName}` : `Closed ${Dates.date(c.closedAt)}` })] }), _jsxs("div", { className: "tc-question", children: [_jsx("b", { children: "Question" }), _jsx("div", { children: c.question })] }), _jsxs("div", { className: "tc-msgs", children: [messages.length === 0 && _jsx(Muted, { children: "No messages yet." }), messages.map((m) => _jsx(Bubble, { m: m }, m.id)), _jsx("div", { ref: end })] }), open && (_jsxs("div", { className: "tc-compose", children: [_jsx("textarea", { rows: 2, placeholder: "Write a reply\u2026 (Ctrl+Enter to send)", value: text, onChange: (e) => setText(e.target.value), onKeyDown: async (e) => {
                            if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && text.trim()) {
                                if (await send({ kind: "TEXT", text: text.trim() }))
                                    setText("");
                            }
                        } }), _jsxs("div", { className: "row", children: [_jsx("button", { disabled: busy || !text.trim(), onClick: async () => { if (await send({ kind: "TEXT", text: text.trim() }))
                                    setText(""); }, children: "Send" }), _jsx(VoiceRecorder, { onDone: (file, sec) => send({ kind: "VOICE", durationSec: sec }, file) }), _jsxs("label", { className: "btn-like", children: ["Attach file", _jsx("input", { type: "file", hidden: true, accept: "application/pdf,image/*", onChange: async (e) => {
                                            const f = e.target.files?.[0];
                                            e.target.value = "";
                                            if (f)
                                                await run(async () => staff.sendMessage(c, from, { kind: "FILE", text: "" }, await readFile(f)));
                                        } })] }), _jsx("button", { className: "btn-outline", onClick: () => setAdvising(true), children: "Write advice / prescription" })] })] })), advising && _jsx(AdviceEditor, { onClose: () => setAdvising(false), onSend: async (advice) => { if (await send({ kind: "ADVICE", advice }))
                    setAdvising(false); } })] }));
}
function Bubble({ m }) {
    return (_jsxs("div", { className: `bubble ${m.fromDoctor ? "me" : ""} ${m.kind === "ADVICE" ? "advice" : ""}`, children: [_jsxs("div", { className: "bubble-meta", children: [m.fromName, " \u00B7 ", Dates.dateTime(m.createdAt)] }), m.kind === "TEXT" && _jsx("div", { className: "bubble-text", children: m.text }), m.kind === "VOICE" && _jsx(VoicePlayer, { fileRef: m.fileUrl, sec: m.durationSec }), m.kind === "FILE" && (_jsxs("div", { className: "row", style: { marginTop: 4 }, children: [_jsx(OpenFileButton, { fileRef: m.fileUrl, label: `Open ${m.fileName || "file"}` }), m.text && _jsx("span", { children: m.text })] })), m.kind === "ADVICE" && m.advice && _jsx(AdviceView, { a: m.advice })] }));
}
export function AdviceView({ a }) {
    const inv = a.investigations.split("\n").map((x) => x.trim()).filter(Boolean);
    return (_jsxs("div", { className: "rx", children: [_jsx("div", { className: "rx-title", children: "\u211E Advice" }), inv.length > 0 && (_jsxs(_Fragment, { children: [_jsx("b", { children: "Investigations" }), _jsx("ul", { children: inv.map((x) => _jsx("li", { children: x }, x)) })] })), a.medicines.length > 0 && (_jsxs(_Fragment, { children: [_jsx("b", { children: "Medicines" }), _jsxs("table", { className: "table rx-table", children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { children: "Medicine" }), _jsx("th", { children: "Dose" }), _jsx("th", { children: "How often" }), _jsx("th", { children: "For" })] }) }), _jsx("tbody", { children: a.medicines.map((m, i) => _jsxs("tr", { children: [_jsx("td", { children: m.name }), _jsx("td", { children: m.dose }), _jsx("td", { children: m.frequency }), _jsx("td", { children: m.duration })] }, i)) })] })] })), a.advice && (_jsxs(_Fragment, { children: [_jsx("b", { children: "Advice" }), _jsx("p", { children: a.advice })] })), a.followUp && (_jsxs(_Fragment, { children: [_jsx("b", { children: "Follow-up" }), _jsx("p", { children: a.followUp })] }))] }));
}
function AdviceEditor({ onClose, onSend }) {
    const { busy } = useApp();
    const [inv, setInv] = useState("");
    const [meds, setMeds] = useState([]);
    const [advice, setAdvice] = useState("");
    const [followUp, setFollowUp] = useState("");
    const lines = inv.split("\n").map((x) => x.trim()).filter(Boolean);
    const toggleInv = (x) => setInv((lines.includes(x) ? lines.filter((y) => y !== x) : [...lines, x]).join("\n"));
    const setMed = (i, k, v) => setMeds(meds.map((m, j) => (j === i ? { ...m, [k]: v } : m)));
    const cleanMeds = meds.filter((m) => m.name.trim()).map((m) => ({ name: m.name.trim(), dose: m.dose.trim(), frequency: m.frequency.trim(), duration: m.duration.trim() }));
    const empty = !lines.length && !cleanMeds.length && !advice.trim() && !followUp.trim();
    return (_jsxs(Modal, { title: "Advice / prescription", onClose: onClose, children: [_jsxs("div", { className: "field", children: [_jsx("span", { children: "Investigations (one per line)" }), _jsx("div", { className: "chips", style: { marginTop: 0 }, children: INVESTIGATION_CHIPS.map((x) => _jsx("button", { type: "button", className: `choice ${lines.includes(x) ? "on" : ""}`, onClick: () => toggleInv(x), children: x }, x)) }), _jsx("textarea", { rows: 3, value: inv, onChange: (e) => setInv(e.target.value) })] }), _jsxs("div", { className: "field", children: [_jsx("span", { children: "Medicines" }), meds.map((m, i) => (_jsxs("div", { className: "med-row", children: [_jsx("input", { placeholder: "Medicine and strength", value: m.name, onChange: (e) => setMed(i, "name", e.target.value) }), _jsx("input", { placeholder: "Dose", value: m.dose, onChange: (e) => setMed(i, "dose", e.target.value) }), _jsx("input", { placeholder: "How often (e.g. 1-0-1)", value: m.frequency, onChange: (e) => setMed(i, "frequency", e.target.value) }), _jsx("input", { placeholder: "For (e.g. 5 days)", value: m.duration, onChange: (e) => setMed(i, "duration", e.target.value) }), _jsx("button", { className: "btn-text", onClick: () => setMeds(meds.filter((_, j) => j !== i)), "aria-label": "Remove medicine", children: "\u2715" })] }, i))), _jsx("button", { type: "button", className: "btn-outline", style: { alignSelf: "flex-start" }, onClick: () => setMeds([...meds, { name: "", dose: "", frequency: "", duration: "" }]), children: "+ Add medicine" })] }), _jsxs("label", { className: "field", children: [_jsx("span", { children: "Advice" }), _jsx("textarea", { rows: 3, value: advice, onChange: (e) => setAdvice(e.target.value) })] }), _jsxs("label", { className: "field", children: [_jsx("span", { children: "Follow-up" }), _jsx("input", { value: followUp, onChange: (e) => setFollowUp(e.target.value), placeholder: "e.g. Review after 2 weeks with reports" })] }), _jsxs("div", { className: "modal-actions", children: [_jsx("button", { className: "btn-outline", onClick: onClose, children: "Cancel" }), _jsx("button", { disabled: busy || empty, onClick: () => onSend({ investigations: lines.join("\n"), medicines: cleanMeds, advice: advice.trim(), followUp: followUp.trim() }), children: "Send to patient" })] })] }));
}
function VoicePlayer({ fileRef, sec }) {
    const { driver, run } = useApp();
    const [url, setUrl] = useState("");
    useEffect(() => () => { if (url)
        URL.revokeObjectURL(url); }, [url]);
    if (url)
        return _jsx("audio", { controls: true, autoPlay: true, src: url });
    return (_jsxs("button", { className: "btn-outline", onClick: () => run(async () => {
            const f = await driver.fetchFile(fileRef);
            setUrl(URL.createObjectURL(new Blob([f.bytes], { type: f.mime })));
        }), children: ["\u25B6 Voice note", sec ? ` (${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")})` : ""] }));
}
/** Records a voice note with the computer's microphone, up to 3 minutes. */
function VoiceRecorder({ onDone }) {
    const [rec, setRec] = useState(null);
    const [sec, setSec] = useState(0);
    const [preview, setPreview] = useState(null);
    const [err, setErr] = useState("");
    const started = useRef(0);
    useEffect(() => {
        if (!rec)
            return;
        const t = setInterval(() => {
            const s = Math.round((Date.now() - started.current) / 1000);
            setSec(s);
            if (s >= MAX_VOICE_SEC && rec.state === "recording")
                rec.stop();
        }, 250);
        return () => clearInterval(t);
    }, [rec]);
    const start = async () => {
        setErr("");
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            // The phones play AAC (.m4a); browsers that can't record it use Opus in WebM, which Android also plays.
            const mime = ["audio/mp4", "audio/webm;codecs=opus", "audio/webm"].find((m) => MediaRecorder.isTypeSupported(m)) ?? "";
            const r = new MediaRecorder(stream, { ...(mime ? { mimeType: mime } : {}), audioBitsPerSecond: 32000 });
            const chunks = [];
            r.ondataavailable = (e) => chunks.push(e.data);
            r.onstop = async () => {
                stream.getTracks().forEach((t) => t.stop());
                const type = (r.mimeType || mime || "audio/webm").split(";")[0];
                const blob = new Blob(chunks, { type });
                const bytes = new Uint8Array(await blob.arrayBuffer());
                const s = Math.max(1, Math.round((Date.now() - started.current) / 1000));
                setPreview({ file: { name: type === "audio/mp4" ? "voice.m4a" : "voice.webm", mime: type, bytes }, url: URL.createObjectURL(blob), sec: s });
                setRec(null);
            };
            started.current = Date.now();
            setSec(0);
            r.start();
            setRec(r);
        }
        catch {
            setErr("Couldn't use the microphone. Please allow it in the browser.");
        }
    };
    if (preview) {
        return (_jsxs("span", { className: "row", style: { marginTop: 0 }, children: [_jsx("audio", { controls: true, src: preview.url }), _jsx("button", { onClick: async () => { if (await onDone(preview.file, preview.sec)) {
                        URL.revokeObjectURL(preview.url);
                        setPreview(null);
                    } }, children: "Send voice note" }), _jsx("button", { className: "btn-text", onClick: () => { URL.revokeObjectURL(preview.url); setPreview(null); }, children: "Discard" })] }));
    }
    if (rec) {
        return _jsxs("button", { className: "btn-rec", onClick: () => rec.stop(), children: ["\u25A0 Stop ", Math.floor(sec / 60), ":", String(sec % 60).padStart(2, "0"), " / 3:00"] });
    }
    return (_jsxs(_Fragment, { children: [_jsx("button", { className: "btn-outline", onClick: start, children: "\uD83C\uDF99 Voice note" }), err && _jsx("span", { className: "error", style: { margin: 0 }, children: err })] }));
}
