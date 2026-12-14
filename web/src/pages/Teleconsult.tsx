import { useEffect, useRef, useState } from "react";
import { useApp, useCollection, useMessages, useMyConsults } from "../data";
import { Advice, Consult, ConsultMessage, Dates, INVESTIGATION_CHIPS, LocalFile, Medicine } from "../model";
import { Card, Empty, Modal, Muted, OpenFileButton, readFile , ask } from "../ui";

const MAX_VOICE_SEC = 180;

/** Opens with patient messages the doctor hasn't answered yet. */
export const awaitingReply = (c: Consult, uid: string) => c.status === "OPEN" && c.lastMessageBy !== uid;

export function Teleconsult() {
  const { user } = useApp();
  const { rows: doctors } = useCollection("doctors");
  const { rows: consults, loading, error } = useMyConsults();
  const [tab, setTab] = useState<"OPEN" | "CLOSED">("OPEN");
  const [openId, setOpenId] = useState<string | null>(null);
  const me = doctors.find((d) => d.uid === user.uid);

  const list = consults
    .filter((c) => c.status === tab)
    .sort((a, b) => Number(awaitingReply(b, user.uid)) - Number(awaitingReply(a, user.uid)) || b.lastMessageAt - a.lastMessageAt);
  const current = consults.find((c) => c.id === openId) ?? null;

  return (
    <>
      <div className="title-row">
        <h1>Teleconsult</h1>
        <div className="seg">
          <button className={tab === "OPEN" ? "on" : ""} onClick={() => setTab("OPEN")}>Open ({consults.filter((c) => c.status === "OPEN").length})</button>
          <button className={tab === "CLOSED" ? "on" : ""} onClick={() => setTab("CLOSED")}>Closed</button>
        </div>
      </div>
      {!me && (
        <div className="notice">
          Your login isn't linked to a doctor yet, so patients can't choose you for a teleconsultation. Go to <a href="#manage">Doctors &amp; holidays</a> and
          press <b>This is me</b> on your card. Only you can see your own teleconsultations.
        </div>
      )}
      {error && <div className="error">{error}</div>}
      <div className="tc">
        <div className="tc-list">
          {loading ? <Empty>Loading…</Empty> : list.length === 0 ? <Empty>{tab === "OPEN" ? "No open teleconsultations." : "None closed yet."}</Empty> : list.map((c) => (
            <button key={c.id} className={`tc-item ${c.id === openId ? "on" : ""}`} onClick={() => setOpenId(c.id)}>
              <div className="row between">
                <b>{c.patientName}</b>
                <small className="muted">{c.lastMessageAt ? Dates.date(c.lastMessageAt) : ""}</small>
              </div>
              <div className="tc-preview">
                {awaitingReply(c, user.uid) && <span className="dot" aria-label="Waiting for your reply" />}
                {c.lastMessagePreview || c.question}
              </div>
            </button>
          ))}
        </div>
        <div className="tc-main">
          {current ? <Conversation key={current.id} c={current} /> : <Card><Empty>Choose a teleconsultation on the left.</Empty></Card>}
        </div>
      </div>
    </>
  );
}

function Conversation({ c }: { c: Consult }) {
  const { staff, run, busy, user } = useApp();
  const messages = useMessages(c.id);
  const [text, setText] = useState("");
  const [advising, setAdvising] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const from = { uid: user.uid, name: c.doctorName || user.name };
  const open = c.status === "OPEN";

  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [messages.length]);

  const send = (msg: Partial<ConsultMessage>, file?: LocalFile) => run(() => staff.sendMessage(c, from, msg, file));

  return (
    <Card className="tc-conv">
      <div className="tc-head">
        <div>
          <h2>{c.patientName}</h2>
          <Muted>{c.patientSummary}</Muted>
          <Muted>Asked {Dates.dateTime(c.createdAt)}{c.preferredDate ? ` · for ${Dates.date(c.preferredDate)}` : ""}</Muted>
        </div>
        {open
          ? <button className="btn-outline" disabled={busy} onClick={() => ask({ title: "Close this teleconsultation?", text: "For new advice the patient books a new one.", ok: "Close session" }).then((y) => y && run(() => staff.closeConsult(c, user.uid), "Teleconsultation closed. The patient has been told."))}>Close session</button>
          : <span className="chip">{c.movedToDoctorName ? `Moved to ${c.movedToDoctorName}` : `Closed ${Dates.date(c.closedAt)}`}</span>}
      </div>
      <div className="tc-question"><b>Question</b><div>{c.question}</div></div>

      <div className="tc-msgs">
        {messages.length === 0 && <Muted>No messages yet.</Muted>}
        {messages.map((m) => <Bubble key={m.id} m={m} />)}
        <div ref={end} />
      </div>

      {open && (
        <div className="tc-compose">
          <textarea
            rows={2}
            placeholder="Write a reply… (Ctrl+Enter to send)"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={async (e) => {
              if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && text.trim()) { if (await send({ kind: "TEXT", text: text.trim() })) setText(""); }
            }}
          />
          <div className="row">
            <button disabled={busy || !text.trim()} onClick={async () => { if (await send({ kind: "TEXT", text: text.trim() })) setText(""); }}>Send</button>
            <VoiceRecorder onDone={(file, sec) => send({ kind: "VOICE", durationSec: sec }, file)} />
            <label className="btn-like">
              Attach file
              <input
                type="file"
                hidden
                accept="application/pdf,image/*"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (f) await run(async () => staff.sendMessage(c, from, { kind: "FILE", text: "" }, await readFile(f)));
                }}
              />
            </label>
            <button className="btn-outline" onClick={() => setAdvising(true)}>Write advice / prescription</button>
          </div>
        </div>
      )}
      {advising && <AdviceEditor onClose={() => setAdvising(false)} onSend={async (advice) => { if (await send({ kind: "ADVICE", advice })) setAdvising(false); }} />}
    </Card>
  );
}

function Bubble({ m }: { m: ConsultMessage }) {
  return (
    <div className={`bubble ${m.fromDoctor ? "me" : ""} ${m.kind === "ADVICE" ? "advice" : ""}`}>
      <div className="bubble-meta">{m.fromName} · {Dates.dateTime(m.createdAt)}</div>
      {m.kind === "TEXT" && <div className="bubble-text">{m.text}</div>}
      {m.kind === "VOICE" && <VoicePlayer fileRef={m.fileUrl} sec={m.durationSec} />}
      {m.kind === "FILE" && (
        <div className="row" style={{ marginTop: 4 }}>
          <OpenFileButton fileRef={m.fileUrl} label={`Open ${m.fileName || "file"}`} />
          {m.text && <span>{m.text}</span>}
        </div>
      )}
      {m.kind === "ADVICE" && m.advice && <AdviceView a={m.advice} />}
    </div>
  );
}

export function AdviceView({ a }: { a: Advice }) {
  const inv = a.investigations.split("\n").map((x) => x.trim()).filter(Boolean);
  return (
    <div className="rx">
      <div className="rx-title">℞ Advice</div>
      {inv.length > 0 && (<><b>Investigations</b><ul>{inv.map((x) => <li key={x}>{x}</li>)}</ul></>)}
      {a.medicines.length > 0 && (
        <>
          <b>Medicines</b>
          <table className="table rx-table">
            <thead><tr><th>Medicine</th><th>Dose</th><th>How often</th><th>For</th></tr></thead>
            <tbody>{a.medicines.map((m, i) => <tr key={i}><td>{m.name}</td><td>{m.dose}</td><td>{m.frequency}</td><td>{m.duration}</td></tr>)}</tbody>
          </table>
        </>
      )}
      {a.advice && (<><b>Advice</b><p>{a.advice}</p></>)}
      {a.followUp && (<><b>Follow-up</b><p>{a.followUp}</p></>)}
    </div>
  );
}

function AdviceEditor({ onClose, onSend }: { onClose: () => void; onSend: (a: Advice) => void }) {
  const { busy } = useApp();
  const [inv, setInv] = useState("");
  const [meds, setMeds] = useState<Medicine[]>([]);
  const [advice, setAdvice] = useState("");
  const [followUp, setFollowUp] = useState("");
  const lines = inv.split("\n").map((x) => x.trim()).filter(Boolean);
  const toggleInv = (x: string) => setInv((lines.includes(x) ? lines.filter((y) => y !== x) : [...lines, x]).join("\n"));
  const setMed = (i: number, k: keyof Medicine, v: string) => setMeds(meds.map((m, j) => (j === i ? { ...m, [k]: v } : m)));
  const cleanMeds = meds.filter((m) => m.name.trim()).map((m) => ({ name: m.name.trim(), dose: m.dose.trim(), frequency: m.frequency.trim(), duration: m.duration.trim() }));
  const empty = !lines.length && !cleanMeds.length && !advice.trim() && !followUp.trim();

  return (
    <Modal title="Advice / prescription" onClose={onClose}>
      <div className="field"><span>Investigations (one per line)</span>
        <div className="chips" style={{ marginTop: 0 }}>
          {INVESTIGATION_CHIPS.map((x) => <button type="button" key={x} className={`choice ${lines.includes(x) ? "on" : ""}`} onClick={() => toggleInv(x)}>{x}</button>)}
        </div>
        <textarea rows={3} value={inv} onChange={(e) => setInv(e.target.value)} />
      </div>
      <div className="field"><span>Medicines</span>
        {meds.map((m, i) => (
          <div className="med-row" key={i}>
            <input placeholder="Medicine and strength" value={m.name} onChange={(e) => setMed(i, "name", e.target.value)} />
            <input placeholder="Dose" value={m.dose} onChange={(e) => setMed(i, "dose", e.target.value)} />
            <input placeholder="How often (e.g. 1-0-1)" value={m.frequency} onChange={(e) => setMed(i, "frequency", e.target.value)} />
            <input placeholder="For (e.g. 5 days)" value={m.duration} onChange={(e) => setMed(i, "duration", e.target.value)} />
            <button className="btn-text" onClick={() => setMeds(meds.filter((_, j) => j !== i))} aria-label="Remove medicine">✕</button>
          </div>
        ))}
        <button type="button" className="btn-outline" style={{ alignSelf: "flex-start" }} onClick={() => setMeds([...meds, { name: "", dose: "", frequency: "", duration: "" }])}>+ Add medicine</button>
      </div>
      <label className="field"><span>Advice</span><textarea rows={3} value={advice} onChange={(e) => setAdvice(e.target.value)} /></label>
      <label className="field"><span>Follow-up</span><input value={followUp} onChange={(e) => setFollowUp(e.target.value)} placeholder="e.g. Review after 2 weeks with reports" /></label>
      <div className="modal-actions">
        <button className="btn-outline" onClick={onClose}>Cancel</button>
        <button disabled={busy || empty} onClick={() => onSend({ investigations: lines.join("\n"), medicines: cleanMeds, advice: advice.trim(), followUp: followUp.trim() })}>Send to patient</button>
      </div>
    </Modal>
  );
}

function VoicePlayer({ fileRef, sec }: { fileRef: string; sec: number }) {
  const { driver, run } = useApp();
  const [url, setUrl] = useState("");
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  if (url) return <audio controls autoPlay src={url} />;
  return (
    <button className="btn-outline" onClick={() => run(async () => {
      const f = await driver.fetchFile(fileRef);
      setUrl(URL.createObjectURL(new Blob([f.bytes as BlobPart], { type: f.mime })));
    })}>
      ▶ Voice note{sec ? ` (${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")})` : ""}
    </button>
  );
}

/** Records a voice note with the computer's microphone, up to 3 minutes. */
function VoiceRecorder({ onDone }: { onDone: (f: LocalFile, sec: number) => Promise<boolean> }) {
  const [rec, setRec] = useState<MediaRecorder | null>(null);
  const [sec, setSec] = useState(0);
  const [preview, setPreview] = useState<{ file: LocalFile; url: string; sec: number } | null>(null);
  const [err, setErr] = useState("");
  const started = useRef(0);

  useEffect(() => {
    if (!rec) return;
    const t = setInterval(() => {
      const s = Math.round((Date.now() - started.current) / 1000);
      setSec(s);
      if (s >= MAX_VOICE_SEC && rec.state === "recording") rec.stop();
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
      const chunks: Blob[] = [];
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
    } catch {
      setErr("Couldn't use the microphone. Please allow it in the browser.");
    }
  };

  if (preview) {
    return (
      <span className="row" style={{ marginTop: 0 }}>
        <audio controls src={preview.url} />
        <button onClick={async () => { if (await onDone(preview.file, preview.sec)) { URL.revokeObjectURL(preview.url); setPreview(null); } }}>Send voice note</button>
        <button className="btn-text" onClick={() => { URL.revokeObjectURL(preview.url); setPreview(null); }}>Discard</button>
      </span>
    );
  }
  if (rec) {
    return <button className="btn-rec" onClick={() => rec.stop()}>■ Stop {Math.floor(sec / 60)}:{String(sec % 60).padStart(2, "0")} / 3:00</button>;
  }
  return (
    <>
      <button className="btn-outline" onClick={start}>🎙 Voice note</button>
      {err && <span className="error" style={{ margin: 0 }}>{err}</span>}
    </>
  );
}

