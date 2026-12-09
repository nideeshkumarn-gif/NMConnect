import { useState } from "react";
import { CYCLE_STATUS_LABEL, Cycle, Dates, TherapyPlan, serviceLabel } from "../../model";
import { PrepGuide, RadiationSafety } from "../guides";
import { go } from "../router";
import { useApp } from "../store";
import { Bullets, Card, Field, Muted, Row, SectionTitle, Title } from "../ui";

const nextCycle = (p: TherapyPlan) => p.cycles.filter((c) => c.status === "PLANNED" && c.date > 0).sort((a, b) => a.date - b.date)[0];
const cycleText = (c: Cycle) =>
  c.status === "DONE" ? "Done" + (c.date > 0 ? ` · ${Dates.date(c.date)}` : "")
  : c.status === "PLANNED" ? (c.date > 0 ? Dates.dateTime(c.date) : "Date to be fixed")
  : c.status === "POSTPONED" ? CYCLE_STATUS_LABEL.POSTPONED : "Not going ahead";

export function TherapyScreen() {
  const { therapyPlans, act, run, busy } = useApp();
  const [feeling, setFeeling] = useState("");
  const active = therapyPlans.filter((p) => p.active);
  return (
    <div className="screen">
      {!active.length && <Muted>No therapy planned yet. Your doctor will plan it with you after your consultation, and we'll walk you through every step.</Muted>}
      {active.map((p) => {
        const nxt = nextCycle(p);
        return (
          <Card key={p.id} highlight>
            <Title>{serviceLabel(p.type)}</Title>
            <Muted>For {p.patientName} · {p.cycles.filter((c) => c.status === "DONE").length} of {p.totalCycles} cycles done</Muted>
            <div className="cycles">
              {[...p.cycles].sort((a, b) => a.number - b.number).map((c) => (
                <div key={c.number} className={`cycle ${c === nxt ? "next" : ""} cy-${c.status.toLowerCase()}`}>
                  <span>Cycle {c.number}</span>
                  <span>{cycleText(c)}</span>
                </div>
              ))}
            </div>
            {p.investigationsNeeded && <p className="strong">Before each cycle, please send: {p.investigationsNeeded}</p>}
            <Row>
              <button className="btn-text" onClick={() => go("documents/THERAPY_DOCUMENT")}>Send investigations</button>
              <button className="btn-text" onClick={() => go(`prep/${p.type}`)}>How to prepare</button>
            </Row>
          </Card>
        );
      })}
      {active.length > 0 && (
        <>
          <SectionTitle>How are you feeling?</SectionTitle>
          <Muted>Tell us about appetite, tiredness, pain, dry mouth, or anything new since the last cycle. It helps us plan the next one safely.</Muted>
          <Field label="In your own words">
            <textarea rows={3} value={feeling} onChange={(e) => setFeeling(e.target.value)} />
          </Field>
          <button className="btn" disabled={busy || !feeling.trim()}
            onClick={async () => { if (await run(() => act.sendConditionUpdate(feeling.trim()), "Thank you for telling us. Your care team will read it.")) setFeeling(""); }}>
            Send to the care team
          </button>
        </>
      )}
      {active[0] && (
        <>
          <SectionTitle>Before your {serviceLabel(active[0].type)}</SectionTitle>
          <Bullets items={PrepGuide.forType(active[0].type)} />
        </>
      )}
      <SectionTitle>After therapy</SectionTitle>
      <Bullets items={RadiationSafety.afterTherapy} />
      <button className="btn-outline btn-wide" onClick={() => go("newconsult")}>Ask a doctor (teleconsultation)</button>
    </div>
  );
}
