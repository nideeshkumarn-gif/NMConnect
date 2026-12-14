import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useApp, useCollection, useMyConsults } from "../data";
import { Dates } from "../model";
import type { UserProfile } from "../model";
import { Card, Empty, Modal, Muted, Sym } from "../ui";
import { usePeople } from "./Patients";
import type { DrillItem, Preset, StatRange, StatRow, StatTable, Stats } from "../stats";
import { PRESET_LABEL, computeStats, drillCsv, presetRange, rangeLabel, statsCsv, statsFileName } from "../stats";
import { downloadText } from "../worklist";

/**
 * Who may open a number to see the patients behind it: doctors and Admins. Everyone else on the staff sees the
 * numbers only. (Same rule in the app: ui/staff/StaffStats.kt.)
 */
export const canSeePatients = (u: Pick<UserProfile, "admin" | "staffRole">) => !!u.admin || u.staffRole === "DOCTOR";

const PRESETS: Preset[] = ["TODAY", "WEEK", "MONTH", "LAST_MONTH", "YEAR", "CUSTOM"];

export function Statistics() {
  const { user, driver } = useApp();
  const { rows: appointments } = useCollection("appointments");
  const { rows: reports } = useCollection("reports");
  const { rows: changeRequests } = useCollection("changeRequests");
  const { rows: openSlots } = useCollection("openSlots");
  const { rows: followUps } = useCollection("followUps");
  const { rows: followUpRequests } = useCollection("followUpRequests");
  const { rows: therapyPlans } = useCollection("therapyPlans");
  const { rows: myConsults } = useMyConsults();
  const { people } = usePeople();

  const [preset, setPreset] = useState<Preset>("MONTH");
  const [from, setFrom] = useState(() => Dates.toInput(presetRange("MONTH").from));
  const [to, setTo] = useState(() => Dates.toInput(Dates.today()));
  const range: StatRange = preset === "CUSTOM"
    ? { from: from ? Dates.fromInput(from) : Dates.today(), to: Dates.addDays(to ? Dates.fromInput(to) : Dates.today(), 1) }
    : presetRange(preset);
  const bad = range.to <= range.from;

  const stats = useMemo(
    () => computeStats({ appointments, reports, people, changeRequests, openSlots, followUps, followUpRequests, therapyPlans, myConsults }, bad ? { from: range.from, to: range.from + 1 } : range),
    [appointments, reports, people, changeRequests, openSlots, followUps, followUpRequests, therapyPlans, myConsults, range.from, range.to, bad],
  );
  const [drill, setDrill] = useState<{ title: string; items: DrillItem[] } | null>(null);
  const [printing, setPrinting] = useState(false);
  const may = canSeePatients(user);
  const open = (title: string, items?: DrillItem[]) => (may && items?.length ? () => setDrill({ title, items }) : undefined);

  return (
    <>
      <div className="row between stats-head">
        <div>
          <h1 style={{ marginBottom: 2 }}>Statistics</h1>
          <p className="muted" style={{ margin: 0 }}>{rangeLabel(range)}</p>
        </div>
        <div className="row" style={{ marginTop: 0 }}>
          <button className="btn-outline" onClick={() => downloadText(statsFileName(range), statsCsv(stats))} title="Download all these numbers as a CSV file for Excel. No patient names." disabled={bad}>
            <Sym name="download" /> CSV
          </button>
          <button className="btn-outline" onClick={() => setPrinting(true)} title="Print these numbers. No patient names." disabled={bad}><Sym name="print" /> Print</button>
        </div>
      </div>

      <div className="row stats-range" role="group" aria-label="Period">
        <div className="seg-sm">
          {PRESETS.map((p) => <button key={p} className={p === preset ? "on" : ""} onClick={() => setPreset(p)}>{PRESET_LABEL[p]}</button>)}
        </div>
        {preset === "CUSTOM" && (
          <span className="row" style={{ marginTop: 0 }}>
            <input type="date" aria-label="From" value={from} max={to} onChange={(e) => setFrom(e.target.value)} />
            <span className="muted">to</span>
            <input type="date" aria-label="To" value={to} min={from} onChange={(e) => setTo(e.target.value)} />
          </span>
        )}
      </div>
      {bad && <div className="error">The first date must be on or before the last date.</div>}
      <Muted>{may ? "Numbers only. Tap a row with ▸ to see the patients behind it." : "Numbers only, no patient names. Doctors and Admins can open a row to see the patients."}</Muted>

      <div className="tiles stat-tiles">
        {stats.tiles.map((t) => {
          const click = open(t.label, t.items);
          return (
            <div key={t.label} className={`tile stat-tile ${click ? "clickable" : ""}`} onClick={click} role={click ? "button" : undefined} tabIndex={click ? 0 : undefined}
              onKeyDown={(e) => click && e.key === "Enter" && click()}>
              <b>{t.value}</b><span>{t.label}</span>{t.sub && <small>{t.sub}</small>}
            </div>
          );
        })}
      </div>

      <Card className="stats-chart-card"><DayChart stats={stats} /></Card>

      <div className="stats-grid">
        {stats.tables.map((t) => <TableCard key={t.id} t={t} open={open} />)}
      </div>

      {drill && (
        <Modal title={drill.title} onClose={() => setDrill(null)}>
          <p className="muted" style={{ marginTop: 0 }}>{drill.items.length} · {rangeLabel(range)}</p>
          <div className="drill-list">
            <table className="table dense">
              <thead><tr><th>Patient</th><th>Hospital ID</th><th>What</th><th>Date</th></tr></thead>
              <tbody>
                {[...drill.items].sort((a, b) => a.when - b.when).map((i, k) => (
                  <tr key={k}><td><b>{i.name}</b></td><td className="nowrap">{i.hid}</td><td><span className="clip" title={i.what}>{i.what}</span></td><td className="nowrap">{i.when ? Dates.date(i.when) : ""}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="modal-actions">
            <button className="btn-outline" title="Download this list with names. This goes in the access log." onClick={() => {
              driver.audit("EXPORT_LIST", { detail: `Statistics: ${drill.title}, ${rangeLabel(range)} (${drill.items.length})` });
              downloadText(statsFileName(range).replace("statistics", `statistics-${drill.title.replace(/[^A-Za-z0-9]+/g, "-")}`), drillCsv(`${drill.title}, ${rangeLabel(range)}`, drill.items));
            }}><Sym name="download" /> CSV with names</button>
            <button onClick={() => setDrill(null)}>Close</button>
          </div>
        </Modal>
      )}
      {printing && <PrintStats stats={stats} onDone={() => setPrinting(false)} />}
    </>
  );
}

function TableCard({ t, open }: { t: StatTable; open: (title: string, items?: DrillItem[]) => (() => void) | undefined }) {
  const empty = t.rows.every((r) => r.values.every((v) => v === 0 || v === "–" || v === "" || v === "0%"));
  return (
    <section className="section stats-section">
      <div className="section-head"><h2>{t.title}</h2></div>
      <Card>
        {t.rows.length === 0 || empty ? <Empty>Nothing in this period.</Empty> : (
          <table className="table stat-table">
            <thead><tr><th />{t.columns.map((c, i) => <th key={i} className="num">{c}</th>)}</tr></thead>
            <tbody>{t.rows.map((r, i) => <Line key={i} r={r} click={open(`${t.title}: ${r.label}`, r.items)} />)}</tbody>
          </table>
        )}
        {t.note && <Muted>{t.note}</Muted>}
      </Card>
    </section>
  );
}

function Line({ r, click }: { r: StatRow; click?: () => void }) {
  const total = r.label === "All" || r.label === "All scans";
  return (
    <tr className={`${r.level ? "sub" : ""} ${total ? "total" : ""} ${click ? "clickable" : ""}`} onClick={click} tabIndex={click ? 0 : undefined}
      onKeyDown={(e) => click && e.key === "Enter" && click()} title={click ? "See the patients" : undefined}>
      <td className="stat-label">{r.label}{click && <span className="drill" aria-hidden> ▸</span>}</td>
      {r.values.map((v, i) => <td key={i} className="num">{v}</td>)}
    </tr>
  );
}

/** Visits done per day (or month): PET, gamma and the rest stacked, the day's total on hover. */
function DayChart({ stats }: { stats: Stats }) {
  const bars = stats.bars;
  const max = Math.max(1, ...bars.map((b) => b.pet + b.gamma + b.other));
  if (!bars.length) return <Empty>No working days in this period.</Empty>;
  const every = Math.ceil(bars.length / 16);
  return (
    <div className="daychart">
      <div className="row between" style={{ alignItems: "center" }}>
        <h2 style={{ margin: 0, fontSize: "1rem" }}>Visits done per {stats.barsBy}</h2>
        <div className="load-legend"><span><i className="lg lg-pet" />PET</span><span><i className="lg lg-gamma" />Gamma</span><span><i className="lg lg-other" />Therapy & OPD</span></div>
      </div>
      <div className="dc-plot" role="img" aria-label={`Visits done per ${stats.barsBy}. The tables below have the numbers.`}>
        <span className="dc-max">{max}</span>
        {bars.map((b, i) => {
          const n = b.pet + b.gamma + b.other;
          return (
            <div key={b.start} className="dc-col" title={`${b.label}: ${n} done (${b.pet} PET, ${b.gamma} gamma, ${b.other} therapy / OPD)`}>
              <div className="dc-stack" style={{ height: `${(n / max) * 100}%` }}>
                {b.other > 0 && <i className="bar-other" style={{ flex: b.other }} />}
                {b.gamma > 0 && <i className="bar-gamma" style={{ flex: b.gamma }} />}
                {b.pet > 0 && <i className="bar-pet" style={{ flex: b.pet }} />}
              </div>
              <span className="dc-x">{i % every === 0 ? b.label : ""}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function PrintStats({ stats, onDone }: { stats: Stats; onDone: () => void }) {
  const { user } = useApp();
  const done = useRef(onDone);
  useEffect(() => {
    const t = setTimeout(() => { window.print(); done.current(); }, 300);
    return () => clearTimeout(t);
  }, []);
  return createPortal(
    <div className="print-sheet stats-print">
      <header>
        <h1>Department of Nuclear Medicine</h1>
        <h2>Statistics · {rangeLabel(stats.range)}</h2>
        <p>Printed {Dates.dateTime(Date.now())} by {user.name || user.email}</p>
      </header>
      <section>
        <h3>Summary</h3>
        <table><tbody>{stats.tiles.map((t) => <tr key={t.label}><td>{t.label}</td><td className="num">{t.value}</td><td>{t.sub}</td></tr>)}</tbody></table>
      </section>
      {stats.tables.map((t) => (
        <section key={t.id}>
          <h3>{t.title}</h3>
          <table>
            <thead><tr><th />{t.columns.map((c, i) => <th key={i} className="num">{c}</th>)}</tr></thead>
            <tbody>{t.rows.map((r, i) => <tr key={i}><td style={r.level ? { paddingLeft: "14pt" } : undefined}>{r.label}</td>{r.values.map((v, k) => <td key={k} className="num">{v}</td>)}</tr>)}</tbody>
          </table>
          {t.note && <div>{t.note}</div>}
        </section>
      ))}
    </div>,
    document.body,
  );
}
