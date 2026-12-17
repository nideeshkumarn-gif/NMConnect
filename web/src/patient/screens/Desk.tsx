import { useEffect, useRef, useState } from "react";
import { Desk, ENQUIRY_TOPICS, EnquiryMessage, TEXT_MAX, liveNotices, patientStatus, toEnquiryMessage } from "../../desk";
import { Dates } from "../../model";
import { go } from "../router";
import { useApp } from "../store";
import { Card, Chips, Empty, Field, Icon, Muted, Row, SectionTitle, Sheet, Title } from "../ui";

/** Notices from the department (e.g. "FDG PET-CT scans paused"), shown at the top of Home until staff end them. */
export function NoticeCards() {
  const { notices } = useApp();
  return (
    <>
      {liveNotices(notices).map((n) => (
        <Card key={"pn" + n.id} highlight>
          <Title>{n.title}</Title>
          {n.text && <p className="prewrap">{n.text}</p>}
          <Muted>From the department · {Dates.date(n.createdAt)}</Muted>
        </Card>
      ))}
    </>
  );
}

/** "The department replied" cards on Home, like teleconsult replies. */
export function EnquiryReplies() {
  const { enquiries } = useApp();
  return (
    <>
      {enquiries.filter((e) => e.status === "ANSWERED").map((e) => (
        <Card key={"eq" + e.id} highlight onClick={() => go(`enquiry/${e.id}`)}>
          <Title>{e.lastByName || "The department"} answered your question</Title>
          <Muted>{e.lastPreview} · tap to read</Muted>
        </Card>
      ))}
    </>
  );
}

/** Your questions to the department, and a form to ask a new one. */
export function EnquiriesScreen() {
  const { enquiries, people, user, driver, run, busy, loaded } = useApp();
  const [personId, setPersonId] = useState<string | null>(null);
  const [topic, setTopic] = useState<string | null>(null);
  const [text, setText] = useState("");
  const person = people.find((p) => p.id === personId) ?? people[0];
  const active = enquiries.filter((e) => e.status !== "CLOSED");
  const closed = enquiries.filter((e) => e.status === "CLOSED");
  const send = async () => {
    if (!person) return;
    const r = await run(
      () => Desk.ask(driver, user, { personId: person.id, name: person.name || user.name, mobile: person.mobile || user.phone }, topic ?? "", text),
      "Sent. Any of our team can answer, and you'll get a message here.",
    );
    if (r) { setText(""); setTopic(null); go(`enquiry/${r.value}`); }
  };
  return (
    <div className="screen">
      <Card highlight>
        <Title>Ask us a question</Title>
        <Muted>For general questions: scan availability, preparing for a visit, reports or anything else. Anyone in our team can answer. For a doctor's advice on your health, please use Teleconsult. For an emergency, go to the nearest hospital.</Muted>
      </Card>
      {people.length > 1 && (
        <>
          <SectionTitle>Who is this about?</SectionTitle>
          <Chips options={people} value={person} label={(p) => p.name} onChange={(p) => setPersonId(p.id)} />
        </>
      )}
      <SectionTitle>Topic (optional)</SectionTitle>
      <Chips options={[...ENQUIRY_TOPICS]} value={topic} label={(t) => t} onChange={(t) => setTopic(t === topic ? null : t)} />
      <Field label="Your question">
        <textarea rows={4} maxLength={TEXT_MAX} value={text} onChange={(e) => setText(e.target.value)} />
      </Field>
      <button className="btn btn-wide" disabled={busy || !text.trim()} onClick={send}>{busy ? "Sending…" : "Send question"}</button>

      <SectionTitle>Your questions</SectionTitle>
      {loaded && !active.length && <Empty>You haven't asked anything yet.</Empty>}
      {active.map((e) => (
        <Card key={e.id} highlight={e.status === "ANSWERED"} onClick={() => go(`enquiry/${e.id}`)}>
          <Title>{e.topic || "Question"}</Title>
          <Muted>{patientStatus(e)} · {Dates.date(e.lastMessageAt)}</Muted>
          <p>{e.lastPreview || e.text}</p>
        </Card>
      ))}
      {closed.length > 0 && (
        <>
          <SectionTitle>Earlier</SectionTitle>
          {closed.map((e) => (
            <Card key={e.id} onClick={() => go(`enquiry/${e.id}`)}>
              <Title>{e.topic || "Question"}</Title>
              <Muted>Closed · {Dates.date(e.lastMessageAt)}</Muted>
            </Card>
          ))}
        </>
      )}
    </div>
  );
}

function useThread(id: string) {
  const { driver } = useApp();
  const [rows, setRows] = useState<EnquiryMessage[] | null>(null);
  useEffect(() => {
    setRows(null);
    return driver.listenSub("enquiries", id, "messages", (r) => setRows(r.map(toEnquiryMessage).sort((a, b) => a.createdAt - b.createdAt)), () => setRows([]));
  }, [driver, id]);
  return rows;
}

/** One question and its replies. */
export function EnquiryChat({ id }: { id: string }) {
  const { enquiries, user, driver, run, busy } = useApp();
  const e = enquiries.find((x) => x.id === id);
  const messages = useThread(id);
  const [text, setText] = useState("");
  const [confirmClose, setConfirmClose] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [messages?.length]);
  if (!e) return <div className="screen"><Muted>Loading…</Muted></div>;
  const open = e.status !== "CLOSED";
  return (
    <div className="chat">
      <div className="chat-list">
        <Card>
          <Title>{e.topic || "Your question"}</Title>
          <Muted>For {e.patientName} · asked {Dates.date(e.createdAt)}</Muted>
          <p className={e.status === "ANSWERED" ? "strong" : "muted"}>{patientStatus(e)}</p>
        </Card>
        {messages === null && <Muted>Loading messages…</Muted>}
        {messages?.map((m) => {
          const mine = !m.fromStaff;
          return (
            <div key={m.id} className={`bubble-row ${mine ? "mine" : ""}`}>
              <div className={`bubble ${mine ? "me" : "them"}`}>
                {!mine && <div className="bubble-from">{m.fromName}</div>}
                <p className="prewrap">{m.text}</p>
                <div className="bubble-time">{Dates.dateTime(m.createdAt)}</div>
              </div>
            </div>
          );
        })}
        <div ref={end} />
      </div>
      {open ? (
        <div className="composer">
          <Row><button className="btn-text" onClick={() => setConfirmClose(true)}>I have my answer, close this</button></Row>
          <form className="compose-row" onSubmit={async (x) => {
            x.preventDefault();
            if (text.trim() && await run(() => Desk.patientWrite(driver, user, e, text))) setText("");
          }}>
            <textarea rows={1} maxLength={TEXT_MAX} placeholder="Type a message" value={text} onChange={(x) => setText(x.target.value)} />
            <button className="icon-btn send" aria-label="Send" disabled={busy || !text.trim()}><Icon name="send" /></button>
          </form>
        </div>
      ) : (
        <div className="composer">
          <Muted>This question is closed.</Muted>
          <button className="btn btn-wide" onClick={() => go("ask")}>Ask another question</button>
        </div>
      )}
      {confirmClose && (
        <Sheet title="Close this question?" onClose={() => setConfirmClose(false)}>
          <p>You can always ask a new question.</p>
          <Row>
            <button className="btn" onClick={async () => { setConfirmClose(false); await run(() => Desk.close(driver, e.patientName || user.name, e), "Closed. Take care."); }}>Close</button>
            <button className="btn-text" onClick={() => setConfirmClose(false)}>Keep open</button>
          </Row>
        </Sheet>
      )}
    </div>
  );
}
