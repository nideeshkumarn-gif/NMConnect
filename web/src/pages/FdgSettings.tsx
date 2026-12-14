import { useState } from "react";
import { useApp } from "../data";
import { Dates } from "../model";
import { DEFAULT_RULES, RULE_LIMITS, describeRuleChanges, rulesFrom, type FdgRules } from "../fdgSuggest";
import { Card, Muted, Section, ask } from "../ui";
import { useFdgRules } from "./Suggest";

type NumKey = keyof typeof RULE_LIMITS;

/** Reporting times offered: every 15 minutes from 6:00 AM to 2:00 PM. */
const TIMES = Array.from({ length: 33 }, (_, i) => {
  const m = 6 * 60 + i * 15;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
});
const timeLabel = (t: string) => Dates.slotLabel(t.split(":").map(Number) as [number, number]);

/**
 * Settings → FDG planning (round 18). The numbers the suggested FDG dates work with: places per day for OPD and
 * ward/ICU, the points that decide who goes first, sharing unused places, and the reporting time. Everyone on the
 * staff can see them; only an Admin can change them. Each change is written to the access log.
 */
export function FdgSettings() {
  const { staff, run, busy, user } = useApp();
  const { rules, saved, updatedByName, updatedAt } = useFdgRules();
  const [draft, setDraft] = useState<FdgRules | null>(null);
  const f = draft ?? rules;
  const admin = !!user.admin;
  const changes = draft ? describeRuleChanges(rules, rulesFrom({ ...draft })) : "";
  const set = (patch: Partial<FdgRules>) => setDraft({ ...f, ...patch });

  const num = (k: NumKey, label: string, hint?: string) => (
    <label className="field fdg-num" key={k}>
      <span>{label}</span>
      <input
        type="number" inputMode="numeric" min={RULE_LIMITS[k][0]} max={RULE_LIMITS[k][1]} value={String(f[k])} disabled={!admin}
        onChange={(e) => set({ [k]: e.target.value === "" ? 0 : Number(e.target.value) } as Partial<FdgRules>)}
        aria-label={label}
      />
      {hint && <small className="muted">{hint}</small>}
    </label>
  );

  const save = async () => {
    const next = rulesFrom({ ...f });
    const what = describeRuleChanges(rules, next);
    if (!what && saved) { setDraft(null); return; }
    if (!(await ask({ title: "Save FDG planning settings?", text: (what || "Saves the default values") + ". Suggested dates change straight away for everyone. Dates already booked stay as they are.", ok: "Save" }))) return;
    if (await run(() => staff.saveFdgRules(rules, next, user), "FDG planning settings saved.")) setDraft(null);
  };

  return (
    <Section title="FDG planning">
      <Card>
        <Muted>
          The numbers used for the suggested FDG PET-CT dates on Scan planning. Suggestions change straight away; dates
          already booked stay as they are. {admin ? "Each change is written to the access log." : "Only an Admin can change these."}
        </Muted>
        {saved && updatedAt > 0 && <Muted>Last changed by {updatedByName || "an Admin"} on {Dates.dateTime(updatedAt)}.</Muted>}
        {!saved && <Muted>Using the default values.</Muted>}

        <h3 className="fdg-h">Places per FDG day</h3>
        <div className="fdg-grid">
          {num("opdPerDay", "OPD patients")}
          {num("wardPerDay", "Ward / ICU patients")}
        </div>
        <Muted>{f.opdPerDay + f.wardPerDay} a day in all; the FDG calendar shows this as the day's limit.</Muted>

        <label className="field fdg-time">
          <span>Reporting time for everyone</span>
          <select value={f.reportTime} disabled={!admin} onChange={(e) => set({ reportTime: e.target.value })}>
            {(TIMES.includes(f.reportTime) ? TIMES : [f.reportTime, ...TIMES]).map((t) => <option key={t} value={t}>{timeLabel(t)}</option>)}
          </select>
          <small className="muted">Staff can still pick another time for one patient.</small>
        </label>

        <h3 className="fdg-h">Who goes first</h3>
        <label className="check">
          <input type="checkbox" checked={f.icuFirst} disabled={!admin} onChange={(e) => set({ icuFirst: e.target.checked })} />
          ICU patients go before ward patients, whatever their points
        </label>
        <Muted>Within each pool, the patient with more points goes first. Points are added up from:</Muted>
        <div className="fdg-grid">
          {num("fresh", "Fresh case")}
          {num("recurrence", "Recurrence")}
          {num("interim", "Interim response")}
          {num("followUp", "Follow-up")}
          {num("notSet", "Category not set")}
          {num("urgent", "Urgent (reason given)")}
          {num("perWaitDay", "Each day waiting")}
          {num("maxWaitPoints", "Most points for waiting")}
          {num("dischargeSoon", "Ward/ICU going home soon")}
          {num("dischargeSoonDays", "\"Soon\" means within (days)")}
        </div>

        <h3 className="fdg-h">Sharing unused places</h3>
        <label className="check">
          <input type="checkbox" checked={f.spillOver} disabled={!admin} onChange={(e) => set({ spillOver: e.target.checked })} />
          Places one pool hasn't used may go to the other pool
        </label>
        {f.spillOver && <div className="fdg-grid">{num("spillDaysBefore", "From how many days before the scan", "1 = the day before")}</div>}

        <h3 className="fdg-h">Other</h3>
        <div className="fdg-grid">{num("horizonDays", "Look for a free day up to (days ahead)")}</div>
        <Muted>
          Which days FDG runs (e.g. Mon, Wed, Fri) and extra or closed days are set on Scan planning → the calendar's
          usual days. Holidays are set above. Discharge date, "not before" and days a patient can't come are set per
          patient with the Limits button on each suggestion.
        </Muted>

        {admin && (
          <div className="row">
            <button disabled={busy || (!draft && saved)} onClick={save}>{saved ? "Save" : "Save these values"}</button>
            {draft && <button className="btn-outline" disabled={busy} onClick={() => setDraft(null)}>Undo changes</button>}
            <button className="btn-text" disabled={busy} onClick={() => setDraft({ ...DEFAULT_RULES })} title="Fills in the default values; press Save to keep them">Reset to defaults</button>
          </div>
        )}
        {admin && changes && <Muted>Not saved yet: {changes}.</Muted>}
      </Card>
    </Section>
  );
}
