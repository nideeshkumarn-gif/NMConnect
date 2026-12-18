import { useEffect, useRef, useState } from "react";
import { Advice, ConsultMessage, DAY_NAMES, Dates, LocalFile, isoWeekday } from "../../model";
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
  return (
    <div className="screen">
      <Card highlight>
        <Title>Ask a doctor from home</Title>
        <Muted>Live far away? Send your latest reports and your question. Your doctor replies here with messages, voice notes and, if needed, investigations or medicines. Only you and that doctor can see the conversation.</Muted>
        <button className="btn" onClick={() => go("newconsult")}>Start a teleconsultation</button>
      </Card>
      <SectionTitle>Open</SectionTitle>
      {loaded && !open.length && <Empty>No open teleconsultations.</Empty>}
      {open.map((c) => {
        const forYou = !!c.lastMessageBy && c.lastMessageBy !== user.uid;
        return (
          <Card key={c.id} highlight={forYou} onClick={() => go(`consult/${c.id}`)}>
            <Title>{c.doctorName}</Title>
            <Muted>For {c.patientName} · started {Dates.date(c.createdAt)}</Muted>
            <p className={forYou ? "strong" : ""}>{forYou ? "New: " : "You: "}{c.lastMessagePreview}</p>
          </Card>
        );
      })}
      {closed.length > 0 && (
        <>
          <SectionTitle>Earlier</SectionTitle>
          {closed.map((c) => (
            <Card key={c.id} onClick={() => go(`consult/${c.id}`)}>
              <Title>{c.doctorName}</Title>
              <Muted>{c.movedToDoctorName ? `Moved to ${c.movedToDoctorName}` : `Closed ${Dates.date(c.closedAt)} · tap to read the advice again`}</Muted>
            </Card>
          ))}
        </>
      )}
    </div>
  );
}

export function NewConsultScreen() {
  const { people, doctors, holidays, act, run, busy } = useApp();
  const [personId, setPersonId] = useState<string | null>(null);
  const [doctorId, setDoctorId] = useState<string | null>(null);
  const [date, setDate] = useState<number | null>(null);
  const [question, setQuestion] = useState("");
  const [files, setFiles] = useState<LocalFile[]>([]);
  const person = people.find((p) => p.id === personId) ?? people[0];
  const available = doctors.filter(canTeleconsult);
  const doctor = available.find((d) => d.id === doctorId);
  const add = async (accept: string) => {
    const f = await pickFile(accept);
    if (!f) return;
    const r = await run(() => toLocalFile(f));
    if (r) setFiles((x) => [...x, r.value].slice(0, 5));
  };
  return (
    <div className="screen">
      <SectionTitle>Who is this for?</SectionTitle>
      <Chips options={people} value={person} label={(p) => p.name} onChange={(p) => setPersonId(p.id)} />
      <SectionTitle>Which doctor?</SectionTitle>
      {!available.length && <Muted>Teleconsultation isn't available just yet. Please call us, or book an OPD visit.</Muted>}
      {available.map((d) => (
        <Card key={d.id} highlight={d.id === doctorId} onClick={() => { setDoctorId(d.id); setDate(null); }}>
          <Title>{d.name}</Title>
          <Muted>{[d.designation, "Replies on " + [...d.teleDays].sort().map((x) => DAY_NAMES[x - 1]).join(", ")].filter(Boolean).join(" · ")}</Muted>
          {!d.teleAvailable && <Muted>Not taking teleconsultations right now{d.teleNote ? `: ${d.teleNote}` : ""}</Muted>}
        </Card>
      ))}
      {doctor && (
        <>
          <span className="field-label">Day for the consultation</span>
          <DayPicker value={date} onChange={setDate}
            selectable={(d) => doctor.teleDays.includes(isoWeekday(d)) && !holidays.some((h) => Dates.sameDay(h.date, d))} />
        </>
      )}
      <SectionTitle>Your question</SectionTitle>
      <Field label="What would you like advice about?" hint="For example: new symptoms, latest test results, whether to continue a medicine.">
        <textarea rows={4} value={question} onChange={(e) => setQuestion(e.target.value)} />
      </Field>
      <SectionTitle>Latest investigation reports</SectionTitle>
      <Row>
        <button className="btn-outline" disabled={files.length >= 5 || busy} onClick={() => add("image/*")}>Add photo</button>
        <button className="btn-outline" disabled={files.length >= 5 || busy} onClick={() => add("application/pdf")}>Add PDF</button>
      </Row>
      {files.map((f, i) => (
        <div className="file-row" key={i}>
          <span>📎 {f.name}</span>
          <button className="btn-text" onClick={() => setFiles((x) => x.filter((_, j) => j !== i))}>Remove</button>
        </div>
      ))}
      <Muted>Up to 5 files, 5 MB each. Blood tests, scans, discharge summaries all help.</Muted>
      <button className="btn btn-wide" disabled={busy || !person || !doctor || date === null || !question.trim()}
        onClick={async () => {
          if (!person || !doctor || date === null) return;
          const r = await run(() => act.startConsult(person, doctor, date, question.trim(), files), "Sent. Your doctor will reply here.");
          if (r) go(`consult/${r.value}`, true);
        }}>
        {busy ? "Sending…" : "Send to the doctor"}
      </button>
      <Muted>Each teleconsultation is for one question. Once it's closed, you can book a new one anytime.</Muted>
    </div>
  );
}

export function ConsultChat({ id }: { id: string }) {
  const { consults, user, doctors, act, run, busy, toast } = useApp();
  const c = consults.find((x) => x.id === id);
  const messages = useMessages(id);
  const files = useFileViewer();
  const [text, setText] = useState("");
  const [confirmClose, setConfirmClose] = useState(false);
  const [chooseDoctor, setChooseDoctor] = useState(false);
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const recorder = useRef<VoiceRecorder | null>(null);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [messages?.length]);
  useEffect(() => {
    if (!recording) return;
    setSeconds(0);
    const t = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [recording]);
  useEffect(() => () => recorder.current?.cancel(), []);

  if (!c) return <div className="screen"><Muted>Loading…</Muted></div>;
  const open = c.status === "OPEN";

  const stopAndSend = async () => {
    const r = recorder.current;
    recorder.current = null;
    setRecording(false);
    const res = await r?.stop();
    if (res) await run(() => act.send(c, "VOICE", "", res.file, res.sec));
  };
  const startRecording = async () => {
    try {
      const r = new VoiceRecorder();
      await r.start(() => void stopAndSend());
      recorder.current = r;
      setRecording(true);
    } catch {
      toast("Please allow the microphone for NMConnect (Settings → Safari → Microphone) to send a voice note.");
    }
  };
  const attach = async () => {
    const f = await pickFile("image/*,application/pdf");
    if (!f) return;
    await run(async () => act.send(c, "FILE", "", await toLocalFile(f)));
  };
  const others = doctors.filter((d) => canTeleconsult(d) && d.id !== c.doctorId);

  return (
    <div className="chat">
      <div className="chat-list">
        <Card>
          <Title>{c.doctorName}</Title>
          <Muted>For {c.patientName}</Muted>
          {c.preferredDate > 0 && <Muted>Asked for {Dates.date(c.preferredDate)}</Muted>}
          {!open
            ? <p className="warn-text">{c.movedToDoctorName ? `Moved to ${c.movedToDoctorName}` : `Closed on ${Dates.date(c.closedAt)}`}</p>
            : <Muted>Your doctor will reply here, usually on the day you chose. For an emergency, please go to the nearest hospital.</Muted>}
        </Card>
        {messages === null && <Muted>Loading messages…</Muted>}
        {messages?.map((m) => <Bubble key={m.id} m={m} mine={m.fromUid === user.uid} onOpen={() => files.open(m.fileUrl)} />)}
        <div ref={end} />
      </div>
      {open ? (
        <div className="composer">
          <Row>
            <button className="btn-text" onClick={() => setChooseDoctor(true)}>Another doctor</button>
            <button className="btn-text" onClick={() => setConfirmClose(true)}>Close session</button>
          </Row>
          {recording ? (
            <div className="rec">
              <span className="rec-dot" aria-hidden /> <span className="rec-time">Recording {mmss(seconds)} / {mmss(MAX_VOICE_SEC)}</span>
              <button className="btn-text" onClick={() => { recorder.current?.cancel(); recorder.current = null; setRecording(false); }}>Cancel</button>
              <button className="btn" onClick={() => void stopAndSend()}>Send</button>
            </div>
          ) : (
            <form className="compose-row" onSubmit={async (e) => {
              e.preventDefault();
              if (text.trim() && await run(() => act.send(c, "TEXT", text.trim()))) setText("");
            }}>
              <button type="button" className="icon-btn" aria-label="Attach a report or photo" disabled={busy} onClick={attach}><Icon name="clip" /></button>
              <textarea rows={1} placeholder="Type a message" value={text} onChange={(e) => setText(e.target.value)} />
              {text.trim()
                ? <button className="icon-btn send" aria-label="Send" disabled={busy}><Icon name="send" /></button>
                : <button type="button" className="icon-btn send" aria-label="Record a voice note" disabled={busy} onClick={startRecording}><Icon name="mic" /></button>}
            </form>
          )}
        </div>
      ) : (
        <div className="composer">
          <Muted>This teleconsultation is closed.</Muted>
          <button className="btn btn-wide" onClick={() => go("newconsult")}>Book a new teleconsultation</button>
        </div>
      )}

      {confirmClose && (
        <Sheet title="Close this teleconsultation?" onClose={() => setConfirmClose(false)}>
          <p>You won't be able to send more messages here. For fresh advice you can book a new teleconsultation.</p>
          <Row>
            <button className="btn" onClick={async () => { setConfirmClose(false); await run(() => act.closeConsult(c), "Closed. Take care."); }}>Close</button>
            <button className="btn-text" onClick={() => setConfirmClose(false)}>Keep open</button>
          </Row>
        </Sheet>
      )}
      {chooseDoctor && (
        <Sheet title="Consult another doctor" onClose={() => setChooseDoctor(false)}>
          <Muted>If {c.doctorName} can't reply, another doctor can help. Your question and reports go with it; this chat will be closed.</Muted>
          {!others.length && <Muted>No other doctor is taking teleconsultations right now.</Muted>}
          <div className="stack">
            {others.map((d) => (
              <button key={d.id} className="btn-outline btn-wide" disabled={busy} onClick={async () => {
                setChooseDoctor(false);
                const r = await run(() => act.switchDoctor(c, d), `Moved to ${d.name}`);
                if (r) go(`consult/${r.value}`, true);
              }}>{d.name}{d.teleAvailable ? "" : " (not taking teleconsultations now)"}</button>
            ))}
          </div>
        </Sheet>
      )}
      {files.view}
    </div>
  );
}

function Bubble({ m, mine, onOpen }: { m: ConsultMessage; mine: boolean; onOpen: () => void }) {
  return (
    <div className={`bubble-row ${mine ? "mine" : ""}`}>
      <div className={`bubble ${m.kind === "ADVICE" ? "advice" : mine ? "me" : "them"}`}>
        {!mine && <div className="bubble-from">{m.fromName}</div>}
        {m.kind === "TEXT" && <p className="prewrap">{m.text}</p>}
        {m.kind === "FILE" && (
          <>
            <b>📎 {m.fileName}</b>
            {m.text && <p>{m.text}</p>}
            <button className="btn-text" onClick={onOpen}>Open</button>
          </>
        )}
        {m.kind === "VOICE" && <VoiceNote m={m} />}
        {m.kind === "ADVICE" && m.advice && <AdviceView a={m.advice} />}
        <div className="bubble-time">{Dates.dateTime(m.createdAt)}</div>
      </div>
    </div>
  );
}

function VoiceNote({ m }: { m: ConsultMessage }) {
  const { driver, toast } = useApp();
  const [url, setUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  if (url) return <audio controls autoPlay src={url} />;
  return (
    <button className="voice" disabled={loading} onClick={async () => {
      setLoading(true);
      try {
        const f = await driver.fetchFile(m.fileUrl);
        setUrl(URL.createObjectURL(new Blob([f.bytes as BlobPart], { type: f.mime || "audio/mp4" })));
      } catch {
        toast("Sorry, this voice note couldn't be loaded. Please try again.");
      } finally {
        setLoading(false);
      }
    }}>
      <Icon name="play" size={18} /> {loading ? "Loading…" : `Voice note · ${mmss(m.durationSec)}`}
    </button>
  );
}

/** The doctor's advice, laid out like a prescription. */
function AdviceView({ a }: { a: Advice }) {
  const tests = a.investigations.split("\n").map((x) => x.trim()).filter(Boolean);
  return (
    <div className="rx">
      <h4>Advice &amp; prescription</h4>
      {tests.length > 0 && (<><b>Investigations advised</b><ul>{tests.map((t) => <li key={t}>{t}</li>)}</ul></>)}
      {a.medicines.length > 0 && (
        <>
          <b>℞ Medicines</b>
          <ol>
            {a.medicines.map((med, i) => (
              <li key={i}>
                <span className="rx-med">{med.name}{med.dose ? `  ${med.dose}` : ""}</span>
                {[med.frequency, med.duration].filter(Boolean).length > 0 && <span className="rx-how">{[med.frequency, med.duration].filter(Boolean).join(" · ")}</span>}
              </li>
            ))}
          </ol>
        </>
      )}
      {a.advice && (<><b>Advice</b><p className="prewrap">{a.advice}</p></>)}
      {a.followUp && (<><b>Follow-up</b><p>{a.followUp}</p></>)}
    </div>
  );
}


