import { useMemo, useState } from "react";
import { useApp, useCollection } from "../data";
import { Appointment, Dates, PET_CATEGORY_LABEL, Source, scanDayFor } from "../model";
import { FDG_SETTINGS_ID, FdgRules, POOL_LABEL, Suggestion, rulesFrom, suggestFdgDates } from "../fdgSuggest";
import { Badge, Card, Empty, IconButton, Modal, Muted, PriorityFields, PriorityTag, Sym, shortDate , ask } from "../ui";
import { dragAppt } from "./Calendar";

/** Rules in force: Settings → FDG planning, or the defaults (3 OPD + 3 ward/ICU, 8:30 AM...). */
export function useFdgRules(): { rules: FdgRules; saved: boolean; updatedByName: string; updatedAt: number } {
  const { rows: settings } = useCollection("settings");
  const { rows: scanDays } = useCollection("scanDays");
  return useMemo(() => {
    const doc = settings.find((r) => r.id === FDG_SETTINGS_ID) ?? null;
    return {
      rules: rulesFrom(doc, scanDayFor("PET_CT_FDG", scanDays)), saved: !!doc,
      updatedByName: typeof doc?.updatedByName === "string" ? doc.updatedByName : "", updatedAt: typeof doc?.updatedAt === "number" ? doc.updatedAt : 0,
    };
  }, [settings, scanDays]);
}

/** Live suggestions for every waiting FDG patient. Recomputed whenever anything changes (e.g. a cancellation). */
export function useFdgSuggestions() {
  const { rows: appts } = useCollection("appointments");
  const { rows: scanDays } = useCollection("scanDays");
  const { rows: holidays } = useCollection("holidays");
  const { rules } = useFdgRules();
  return useMemo(() => {
    const sd = scanDayFor("PET_CT_FDG", scanDays);
    const list = suggestFdgDates({ waiting: appts, appointments: appts, scanDay: sd, holidays, today: Dates.today(), rules });
    return { list, byId: new Map(list.map((s) => [s.appointmentId, s])), rules };
  }, [appts, scanDays, holidays, rules]);
}

/** Violet badge: "Suggested Wed, 16 Dec 2026". */
export function SuggestedBadge({ s, short }: { s: Suggestion | undefined; short?: boolean }) {
  if (!s) return null;
  if (!s.day) return <span className="pl-badge pl-suggest-problem" title={s.problem}>{short ? "No fit" : "No date fits"}</span>;
  if (short) return <span className="pl-badge pl-suggested" title={`Suggested ${Dates.date(s.day)}. Not booked: confirm it in Suggested FDG dates.`}>✦ {shortDate(s.day)}</span>;
  return <span className="pl-badge pl-suggested" title="Suggested date. Confirm it in Suggested FDG dates.">Suggested {Dates.date(s.day)}</span>;
}

/**
 * "Suggested FDG dates": each waiting FDG patient gets a suggested day and time. Nothing changes until staff
 * press Confirm (one patient) or Confirm all; then each patient is told, as with any planned date.
 */
export function FdgSuggestions({ onDragType }: { onDragType?: (a: Appointment) => void }) {
  const { staff, run, busy } = useApp();
  const { rows: appts } = useCollection("appointments");
  const { rows: holidays } = useCollection("holidays");
  const { list, rules } = useFdgSuggestions();
  const DEFAULT_TIME = rules.reportTime.split(":").map(Number) as [number, number];
  const [editing, setEditing] = useState<Appointment | null>(null);
  /** Reporting time staff picked for a patient, "h:m". Default 8:30 AM: every FDG patient comes in the morning. */
  const [timeFor, setTimeFor] = useState<Record<string, string>>({});
  const timeOf = (a: Appointment, s: Suggestion) => {
    const [h, m] = (timeFor[a.id] ?? DEFAULT_TIME.join(":")).split(":").map(Number);
    return Dates.at(s.day, h, m);
  };
  const byId = new Map(appts.map((a) => [a.id, a]));
  const rows = list.map((s) => ({ s, a: byId.get(s.appointmentId)! })).filter((r) => r.a);
  const ok = rows.filter((r) => r.s.day > 0).sort((x, y) => x.s.dateTime - y.s.dateTime);
  const stuck = rows.filter((r) => !r.s.day);
  const days = [...new Set(ok.map((r) => r.s.day))];
  const cap = { OPD: rules.opdPerDay, WARD: rules.wardPerDay };
  const perDay = cap.OPD + cap.WARD;
  const timeWord = Dates.slotLabel(DEFAULT_TIME);
  const confirm = (items: typeof ok) =>
    run(() => staff.confirmSuggestions(items.map(({ a, s }) => ({ a, dateTime: timeOf(a, s) })), holidays),
      items.length === 1 ? `Planned ${items[0].a.patientName} for ${Dates.dateTime(timeOf(items[0].a, items[0].s))}. They have been told.` : `Planned ${items.length} patients. Each has been told.`);

  const [openRows, setOpenRows] = useState<Set<string>>(new Set());
  const toggle = (id: string) => setOpenRows((o) => { const n = new Set(o); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const spill = rules.spillOver ? ` From ${rules.spillDaysBefore === 1 ? "the day" : `${rules.spillDaysBefore} days`} before, places one pool hasn't used go to the other.` : "";
  const howItWorks = `Each FDG day has ${perDay} places: ${cap.OPD} for OPD and ${cap.WARD} for ward / ICU. ${rules.icuFirst ? "ICU goes first in its pool, then" : "Within each pool,"} by category (fresh case, recurrence, interim, follow-up), waiting days and the urgent flag.${spill} Drag a patient onto a calendar day to plan another day. Only the date is suggested: everyone is asked for ${timeWord} unless you pick another time (▸ on the row). Nothing is booked until you confirm. An Admin can change these in Settings → FDG planning.`;

  return (
    <Card>
      <div className="board-head">
        <span className="muted board-hint">
          Each day: {cap.OPD} OPD + {cap.WARD} ward/ICU, all at {timeWord}. Nothing is booked until you confirm.{" "}
          <span className="info-tip" title={howItWorks} role="img" aria-label={howItWorks} tabIndex={0}><Sym name="info" /></span>
        </span>
        {ok.length > 1 && <button disabled={busy} onClick={() => ask({ title: `Book all ${ok.length} suggested dates?`, text: "Each patient is told their date.", ok: `Book ${ok.length}` }).then((y) => y && confirm(ok))}>Confirm all {ok.length}</button>}
      </div>
      {rows.length === 0 ? <Empty>No FDG patients waiting for a date.</Empty> : (
        <div className="plan-list fdg-list">
          <table className="table zebra-rows one-line-rows">
            <thead><tr><th>Day</th><th>Patient</th><th>Category</th><th title="Days waiting since the request">Waiting</th><th /></tr></thead>
            <tbody>
              {(() => {
                let n = 0;
                const row = (s: Suggestion, a: Appointment, first: { day: number; list: typeof ok } | null) => {
                  const open = openRows.has(a.id);
                  const t = timeFor[a.id] ?? DEFAULT_TIME.join(":");
                  const custom = t !== DEFAULT_TIME.join(":");
                  const cls = `pl-row-suggested ${n++ % 2 ? "alt" : ""}`;
                  const opd = first ? first.list.filter((r) => r.s.pool === "OPD").length : 0;
                  const out = [
                    <tr key={a.id} className={`${cls} draggable`} draggable onDragStart={(e) => { dragAppt(e, a); onDragType?.(a); }}>
                      <td className="nowrap">
                        {s.day ? (first && <span title={`${Dates.date(first.day)}: ${first.list.length} suggested, ${opd} OPD and ${first.list.length - opd} ward/ICU`}>
                          <span className="pl-badge pl-suggested">{shortDate(first.day)}</span> <span className="muted small">{opd}+{first.list.length - opd}</span></span>)
                          : <span className="pl-badge pl-suggest-problem" title={s.problem}>No date fits</span>}
                      </td>
                      <td className="pl-name">
                        <button className="btn-text row-fold" onClick={() => toggle(a.id)} aria-expanded={open} aria-label={open ? "Hide details" : "Show details and time"} title={open ? "Hide details" : "Show details and time"}>{open ? "▾" : "▸"}</button>
                        <b title={s.reasons.join(" · ")}>{a.patientName}</b>
                        <PriorityTag a={a} icons />
                        {limitsLine(a) && <Badge sym="calendar" tone="info" label={`Limits: ${limitsLine(a)}`} />}
                        {s.spill && <Badge sym="swap" tone="info" label={`Released place from the ${s.pool === "OPD" ? "ward / ICU" : "OPD"} pool`} />}
                      </td>
                      <td>{a.petCategory ? <span className="cat-tag">{PET_CATEGORY_LABEL[a.petCategory]}</span> : <span className="muted" title="Category not set">?</span>}</td>
                      <td className="nowrap muted" title={s.reasons.join(" · ")}>{waitDays(a)}</td>
                      <td className="actions nowrap icon-actions">
                        {custom && s.day > 0 && <span className="time-tag" title="Reporting time you picked"><Sym name="clock" />{Dates.slotLabel(t.split(":").map(Number) as [number, number])}</span>}
                        <IconButton sym="limits" label="Limits: ward/ICU, urgent reason, discharge date, not before, days they can't come" onClick={() => setEditing(a)} />
                        {s.day > 0 && <button className="btn-sm" disabled={busy} onClick={() => confirm([{ s, a }])} title={`Book ${Dates.date(s.day)} at ${Dates.slotLabel(t.split(":").map(Number) as [number, number])} and tell the patient`}>Confirm</button>}
                      </td>
                    </tr>,
                  ];
                  if (open) out.push(
                    <tr key={a.id + "-d"} className={`${cls} pl-detail`}>
                      <td />
                      <td colSpan={4}>
                        <div className="pl-detail-grid">
                          <span>{POOL_LABEL[s.pool]} place{s.spill ? " (released from the other pool)" : ""}</span>
                          {s.reasons.map((r) => <span key={r}>{r}</span>)}
                          {limitsLine(a) && <span>{limitsLine(a)}</span>}
                          {s.day > 0 && (
                            <label className="inline-field">Time
                              <select value={t} onChange={(e) => setTimeFor({ ...timeFor, [a.id]: e.target.value })} aria-label={`Reporting time for ${a.patientName}`}>
                                {[...(Dates.slots.some((x) => x.join(":") === DEFAULT_TIME.join(":")) ? [] : [DEFAULT_TIME]), ...Dates.slots].map((x) => <option key={x.join(":")} value={x.join(":")}>{Dates.slotLabel(x)}</option>)}
                              </select>
                            </label>
                          )}
                          {!s.day && <span className="warn-text">{s.problem}</span>}
                        </div>
                      </td>
                    </tr>,
                  );
                  return out;
                };
                return [
                  ...days.flatMap((d) => { const list = ok.filter((r) => r.s.day === d); return list.flatMap(({ s, a }, i) => row(s, a, i === 0 ? { day: d, list } : null)); }),
                  ...stuck.flatMap(({ s, a }) => row(s, a, null)),
                ];
              })()}
            </tbody>
          </table>
        </div>
      )}
      {stuck.length > 0 && <p className="waiting-note">⚠ {stuck.map((r) => `${r.a.patientName}: ${r.s.problem}`).join(" ")}</p>}
      {editing && <LimitsDialog a={editing} onClose={() => setEditing(null)} />}
    </Card>
  );
}

/** "3 d" since the request came in. */
function waitDays(a: Appointment) {
  if (!a.createdAt) return "";
  const d = Math.max(0, Math.round((Dates.today() - Dates.startOfDay(a.createdAt)) / 86_400_000));
  return d === 0 ? "today" : `${d} d`;
}

function limitsLine(a: Appointment) {
  return [
    a.dischargeBy ? `Discharge ${Dates.date(a.dischargeBy)}` : "",
    a.notBefore ? `Not before ${Dates.date(a.notBefore)}` : "",
    a.unavailableDates?.length ? `Can't come ${a.unavailableDates.map((d) => Dates.date(d)).join(", ")}` : "",
  ].filter(Boolean).join(" · ");
}

/** Where the patient is, the urgent reason, and the dates the suggestion must respect. */
function LimitsDialog({ a, onClose }: { a: Appointment; onClose: () => void }) {
  const { staff, run, busy } = useApp();
  const [source, setSource] = useState<Source>(a.source);
  const [reason, setReason] = useState(a.priorityReason);
  const [discharge, setDischarge] = useState(a.dischargeBy ? Dates.toInput(a.dischargeBy) : "");
  const [notBefore, setNotBefore] = useState(a.notBefore ? Dates.toInput(a.notBefore) : "");
  const [away, setAway] = useState<number[]>(a.unavailableDates ?? []);
  const [awayPick, setAwayPick] = useState("");
  const save = async () => {
    const ok = await run(async () => {
      if (source !== a.source || reason.trim() !== a.priorityReason) await staff.setPriority(a, source, reason.trim());
      await staff.setPlanLimits(a, {
        dischargeBy: source !== "OPD" && discharge ? Dates.fromInput(discharge) : 0,
        notBefore: notBefore ? Dates.fromInput(notBefore) : 0,
        unavailableDates: away.filter((d) => d >= Dates.today()).sort((x, y) => x - y),
      });
    }, "Saved. The suggestion has been worked out again.");
    if (ok) onClose();
  };
  return (
    <Modal title={`Planning limits: ${a.patientName}`} onClose={onClose}>
      <PriorityFields source={source} reason={reason} onSource={setSource} onReason={setReason} />
      <Muted>A reason for priority marks the patient as urgent (+50).</Muted>
      {source !== "OPD" && (
        <label className="field"><span>Expected discharge (scan must be on or before)</span>
          <input type="date" value={discharge} min={Dates.toInput(Date.now())} onChange={(e) => setDischarge(e.target.value)} />
        </label>
      )}
      <label className="field"><span>Not before (e.g. after chemotherapy)</span>
        <input type="date" value={notBefore} min={Dates.toInput(Date.now())} onChange={(e) => setNotBefore(e.target.value)} />
      </label>
      <div className="field"><span>Days the patient can't come</span>
        <div className="row" style={{ marginTop: 0 }}>
          <input type="date" value={awayPick} min={Dates.toInput(Date.now())} onChange={(e) => setAwayPick(e.target.value)} aria-label="Day the patient can't come" />
          <button className="btn-outline" disabled={!awayPick} onClick={() => { const d = Dates.fromInput(awayPick); if (!away.includes(d)) setAway([...away, d]); setAwayPick(""); }}>Add</button>
        </div>
        <div className="chips">
          {away.sort((x, y) => x - y).map((d) => (
            <button key={d} className="chip" onClick={() => setAway(away.filter((x) => x !== d))} title="Remove">{Dates.date(d)} ✕</button>
          ))}
        </div>
      </div>
      <div className="modal-actions">
        <button className="btn-outline" onClick={onClose}>Cancel</button>
        <button disabled={busy} onClick={save}>Save</button>
      </div>
    </Modal>
  );
}
