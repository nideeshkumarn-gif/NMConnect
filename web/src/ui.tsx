import { ReactNode, useEffect, useRef, useState } from "react";
import { useApp } from "./data";
import type { AppointmentStatus, LocalFile, Source } from "./model";
import { Dates, MAX_FILE_BYTES, SERVICE_TYPES, SOURCE_LABEL, STATUS_LABEL, serviceGroup, serviceLabel, serviceMatches, shortServiceLabel } from "./model";
import type { ServiceType } from "./model";

export function StatusChip({ status }: { status: AppointmentStatus }) {
  return <span className={`chip chip-${status.toLowerCase()}`}>{STATUS_LABEL[status]}</span>;
}

/** Small coloured tag for the scan kind: blue = PET, magenta = gamma. Nothing for OPD, therapy etc. */
export function ScanKindTag({ type }: { type: ServiceType }) {
  const c = SERVICE_TYPES[type]?.category;
  if (c !== "PET" && c !== "GAMMA") return null;
  return <span className={`kind-tag kind-${c.toLowerCase()}`}>{c === "PET" ? "PET" : "Gamma"}</span>;
}

/** The scan name with its PET / Gamma tag in front. */
export function ScanName({ type, short }: { type: ServiceType; short?: boolean }) {
  return <span className="scan-name"><ScanKindTag type={type} />{short ? shortServiceLabel(type) : serviceLabel(type)}</span>;
}

export function Card({ children, highlight, className = "" }: { children: ReactNode; highlight?: boolean; className?: string }) {
  return <div className={`card ${highlight ? "card-hl" : ""} ${className}`}>{children}</div>;
}

export function Section({ title, count, children, actions }: { title: string; count?: number; children: ReactNode; actions?: ReactNode }) {
  return (
    <section className="section">
      <div className="section-head">
        <h2>
          {title}
          {count !== undefined && <span className="count">{count}</span>}
        </h2>
        {actions}
      </div>
      {children}
    </section>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty">{children}</div>;
}

export function Muted({ children }: { children: ReactNode }) {
  return <div className="muted">{children}</div>;
}

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <div className="modal-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-head">
          <h2>{title}</h2>
          <button className="btn-text" onClick={onClose} aria-label="Close">✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Chips<T>({ options, value, label, onChange }: {
  options: readonly T[]; value: T | null; label: (t: T) => string; onChange: (t: T) => void;
}) {
  return (
    <div className="chips">
      {options.map((o) => (
        <button type="button" key={label(o)} className={`choice ${o === value ? "on" : ""}`} onClick={() => onChange(o)}>
          {label(o)}
        </button>
      ))}
    </div>
  );
}

export async function readFile(f: File): Promise<LocalFile> {
  if (f.size > MAX_FILE_BYTES) throw new Error("Files can be up to 5 MB.");
  return { name: f.name, mime: f.type || "application/octet-stream", bytes: new Uint8Array(await f.arrayBuffer()) };
}

/** Opens a downloaded file in a new tab (PDFs and images show in the browser). */
export function openLocalFile(file: LocalFile, win: Window | null) {
  const url = URL.createObjectURL(new Blob([file.bytes as BlobPart], { type: file.mime }));
  if (win) win.location.href = url;
  else {
    const a = document.createElement("a");
    a.href = url;
    a.download = file.name;
    a.click();
  }
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Downloads a file stored in Firestore and opens it in a new tab. */
export function OpenFileButton({ fileRef, label = "Open", icon }: { fileRef: string; label?: string; icon?: boolean }) {
  const { driver, run } = useApp();
  return (
    <button
      className={icon ? "btn-outline icon-btn" : "btn-outline"}
      title={icon ? label : undefined}
      aria-label={icon ? label : undefined}
      onClick={(e) => {
        e.stopPropagation();
        // Open the tab now so the browser doesn't block it as a pop-up.
        const win = window.open("", "_blank");
        run(async () => openLocalFile(await driver.fetchFile(fileRef), win)).then((ok) => !ok && win?.close());
      }}
    >
      {icon ? <Sym name="form" /> : label}
    </button>
  );
}

export function PriorityFields({ source, reason, onSource, onReason }: {
  source: Source; reason: string; onSource: (s: Source) => void; onReason: (r: string) => void;
}) {
  return (
    <>
      <div className="field"><span>Patient is from</span>
        <Chips options={["OPD", "WARD", "ICU"] as Source[]} value={source} label={(s) => SOURCE_LABEL[s]} onChange={onSource} />
      </div>
      <label className="field"><span>Reason for priority (optional)</span>
        <input value={reason} onChange={(e) => onReason(e.target.value)} placeholder="e.g. pre-surgery staging, surgery on Monday" />
      </label>
    </>
  );
}

/** Ward / ICU and priority reason, shown next to a patient's name. `icons`: small symbols, words in the tooltip. */
export function PriorityTag({ a, icons }: { a: { source: Source; priorityReason: string }; icons?: boolean }) {
  if (a.source === "OPD" && !a.priorityReason) return null;
  if (icons) return (
    <span className="prio">
      {a.source === "ICU" && <Badge sym="icu" tone="bad" label="ICU patient" />}
      {a.source === "WARD" && <Badge sym="ward" tone="warn" label="Ward patient" />}
      {a.priorityReason && <Badge sym="flag" tone="bad" label={`Priority: ${a.priorityReason}`} />}
    </span>
  );
  return (
    <span className="prio">
      {a.source !== "OPD" && <span className={`chip ${a.source === "ICU" ? "chip-cancelled" : "chip-requested"}`}>{SOURCE_LABEL[a.source]}</span>}
      {a.priorityReason && <span className="prio-reason" title={a.priorityReason}>⚑ {a.priorityReason}</span>}
    </span>
  );
}

/**
 * Scan choice. Gamma scans (long list) get a search box and small body-system headings
 * ("Bone", "Heart"...); search ignores hyphens and also matches the group and keywords (e.g. "MPI").
 */
export function ScanChips({ options, value, onChange }: { options: readonly ServiceType[]; value: ServiceType | null | undefined; onChange: (t: ServiceType) => void }) {
  const [q, setQ] = useState("");
  const grouped = options.some((t) => serviceGroup(t));
  if (!grouped) return <Chips options={options} value={value ?? null} label={serviceLabel} onChange={onChange} />;
  const shown = options.filter((t) => serviceMatches(t, q));
  const groups = shown.reduce<{ name: string; items: ServiceType[] }[]>((acc, t) => {
    const g = serviceGroup(t);
    if (acc.length && acc[acc.length - 1].name === g) acc[acc.length - 1].items.push(t);
    else acc.push({ name: g, items: [t] });
    return acc;
  }, []);
  return (
    <div className="scan-chips">
      <input type="search" placeholder="Search scans (e.g. bone, MPI, renal)" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search scans" />
      {groups.length === 0 && <p className="muted">Nothing matches "{q}".</p>}
      {groups.map((g) => (
        <div key={g.name}>
          <div className="scan-group">{g.name}</div>
          <Chips options={g.items} value={value ?? null} label={serviceLabel} onChange={onChange} />
        </div>
      ))}
    </div>
  );
}

/** Small line symbols used to keep busy lists short. Each one always comes with a tooltip and a screen-reader label. */
const SYMS: Record<string, string> = {
  note: "M21 11.5a8.4 8.4 0 0 1-9 8.4 8.6 8.6 0 0 1-3.8-.9L3 21l1.9-5.7A8.5 8.5 0 0 1 12 3a8.4 8.4 0 0 1 9 8.5z",
  form: "M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M8 13h8M8 17h5",
  unplan: "M9 14 4 9l5-5M4 9h11a5 5 0 0 1 0 10h-3",
  icu: "M3 12h4l2-5 4 10 2-5h6",
  ward: "M4 21V5a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v16M2 21h20M12 7v6M9 10h6M10 21v-4h4v4",
  flag: "M5 21V4M5 4h11l-2 4 2 4H5",
  warn: "M12 3 2 20h20zM12 10v4M12 17v.01",
  check: "M20 6 9 17l-5-5",
  reception: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM19 8v6M22 11h-6",
  wheelchair: "M12 4.5a1.5 1.5 0 1 0 0-.01M11 8v6h5l2 5M11 11h5M8 11.5a5 5 0 1 0 6.5 6.5",
  bed: "M3 7v12M3 15h18v4M21 15v-3a3 3 0 0 0-3-3h-7v6M7 12.5a1.5 1.5 0 1 0 0-.01",
  suggest: "M12 3l2.4 5.6L20 9.3l-4.3 3.9 1.2 5.8L12 16l-4.9 3 1.2-5.8L4 9.3l5.6-.7z",
  expand: "M8 6l6 6-6 6",
  clock: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2",
  limits: "M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0M14 4v4M8 10v4M16 16v4",
  calendar: "M8 2v4M16 2v4M3 9h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z",
  x: "M6 6l12 12M18 6 6 18",
  info: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v6M12 7.5v.01",
  swap: "M7 4 3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7",
  text: "M4 6h16M4 12h16M4 18h10",
  link: "M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7",
  closed: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM17 8l5 5M22 8l-5 5",
  reactivate: "M21 12a9 9 0 1 1-2.6-6.4M21 4v5h-5",
  trash: "M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6M10 11v6M14 11v6",
  edit: "M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z",
  download: "M12 3v12M7 10l5 5 5-5M4 21h16",
  print: "M6 9V3h12v6M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2M6 14h12v7H6z",
};

export function Sym({ name }: { name: keyof typeof SYMS | string }) {
  return <svg className="sym" viewBox="0 0 24 24" aria-hidden><path d={SYMS[name]} /></svg>;
}

/** A coloured round symbol with its meaning in the tooltip, e.g. ICU, Ward, priority flag, missing details. */
export function Badge({ sym, tone, label, count }: { sym: string; tone: "bad" | "warn" | "ok" | "info"; label: string; count?: number }) {
  return (
    <span className={`badge badge-${tone}`} title={label} role="img" aria-label={label}>
      <Sym name={sym} />{count !== undefined && <b>{count}</b>}
    </span>
  );
}

/** Square button that shows only a symbol (plus an optional count); the words are in the tooltip and aria-label. */
export function IconButton({ sym, label, count, onClick, disabled }: { sym: string; label: string; count?: number; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" className="btn-outline icon-btn" title={label} aria-label={label} onClick={(e) => { e.stopPropagation(); onClick(); }} disabled={disabled}>
      <Sym name={sym} />{count ? <span className="icon-count">{count}</span> : null}
    </button>
  );
}

/** "Wed 16 Dec" (year only when it isn't this year): short enough to stay on one line. */
export function shortDate(ms: number): string {
  const d = new Date(ms);
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", ...(sameYear ? {} : { year: "numeric" }) }).replace(",", "");
}

/**
 * Simple in-app question instead of the browser's confirm() box (which shows the site address and plain OK/Cancel).
 * `await ask({ title, text, ok })` resolves true when the person presses the main button.
 */
export type AskOptions = { title: string; text?: string; ok: string; cancel?: string; danger?: boolean };
type Pending = AskOptions & { resolve: (yes: boolean) => void };
let showAsk: ((p: Pending) => void) | null = null;

export function ask(o: AskOptions): Promise<boolean> {
  return new Promise((resolve) => (showAsk ? showAsk({ ...o, resolve }) : resolve(window.confirm(o.title))));
}

/** Mounted once at the top of the app; shows whatever ask() is waiting on. Esc = cancel, Enter = main button. */
export function AskHost() {
  const [cur, setCur] = useState<Pending | null>(null);
  useEffect(() => { showAsk = setCur; return () => { showAsk = null; }; }, []);
  useEffect(() => {
    if (!cur) return;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") { cur.resolve(false); setCur(null); } };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [cur]);
  if (!cur) return null;
  const done = (yes: boolean) => { cur.resolve(yes); setCur(null); };
  return (
    <div className="modal-back" onMouseDown={(e) => e.target === e.currentTarget && done(false)}>
      <div className="modal ask" role="alertdialog" aria-modal="true" aria-labelledby="ask-title" aria-describedby={cur.text ? "ask-text" : undefined}>
        <h2 id="ask-title">{cur.title}</h2>
        {cur.text && <p id="ask-text" className="muted">{cur.text}</p>}
        <form className="ask-actions" onSubmit={(e) => { e.preventDefault(); done(true); }}>
          <button type="button" className="btn-outline" onClick={() => done(false)}>{cur.cancel ?? "Cancel"}</button>
          <button type="submit" className={cur.danger ? "btn-danger" : undefined} autoFocus>{cur.ok}</button>
        </form>
      </div>
    </div>
  );
}

/**
 * A date box that always reads day first, dd/mm/yyyy, whatever the computer's language (the browser's own date box
 * follows the computer and shows mm/dd/yyyy on many). Type the date, or press the calendar to pick it.
 * [value], [min] and [max] are "yyyy-mm-dd", the same as an <input type="date">, so pages keep their state as it was;
 * [onChange] gets "yyyy-mm-dd", or "" when the box is cleared. A date outside [min]..[max] is marked and not passed on.
 */
export function DateInput({ value, onChange, min, max, disabled, label }: {
  value: string; onChange: (v: string) => void; min?: string; max?: string; disabled?: boolean; label?: string;
}) {
  const [text, setText] = useState(() => Dates.isoToDmy(value));
  const picker = useRef<HTMLInputElement>(null);
  // Follow a change made elsewhere (the calendar, or the page clearing the box after Add).
  useEffect(() => { if (Dates.dmyToIso(text) !== value) setText(Dates.isoToDmy(value)); }, [value]);
  const iso = Dates.dmyToIso(text);
  const outside = !!iso && ((!!min && iso < min) || (!!max && iso > max));
  const bad = text.trim() !== "" && (!iso || outside);
  const hint = outside
    ? (min && iso < min ? `Please pick ${Dates.isoToDmy(min)} or later` : `Please pick ${Dates.isoToDmy(max ?? "")} or earlier`)
    : "Type the date as dd/mm/yyyy, or pick it from the calendar";
  const open = () => {
    const el = picker.current;
    if (!el) return;
    try { el.showPicker(); } catch { el.focus(); el.click(); }
  };
  return (
    <span className="date-input">
      <input type="text" inputMode="numeric" autoComplete="off" placeholder="dd/mm/yyyy" maxLength={10} value={text} disabled={disabled}
        aria-label={label} aria-invalid={bad || undefined} title={hint} className={bad ? "need" : undefined}
        onChange={(e) => {
          const t = Dates.typedDmy(e.target.value);
          setText(t);
          const v = Dates.dmyToIso(t);
          if (v && !((min && v < min) || (max && v > max))) onChange(v);
          else if (!t.trim()) onChange("");
        }}
        onBlur={() => { if (!iso && text.trim()) setText(Dates.isoToDmy(value)); }} />
      <button type="button" className="date-pick" title="Pick from the calendar" aria-label="Pick from the calendar" disabled={disabled} onClick={open}>
        <Sym name="calendar" />
      </button>
      <input ref={picker} type="date" className="date-native" tabIndex={-1} aria-hidden value={value} min={min} max={max} disabled={disabled}
        onChange={(e) => { onChange(e.target.value); setText(Dates.isoToDmy(e.target.value)); }} />
    </span>
  );
}

const pad2 = (n: number) => String(n).padStart(2, "0");
/** "8:30" or "14:0" (the form the planning screens keep) to "08:30" / "14:00" for an <input type="time">. */
export const toTimeInput = (v: string) => { const [h, m] = v.split(":").map(Number); return Number.isNaN(h) ? "" : `${pad2(h)}:${pad2(m || 0)}`; };

/**
 * Reporting time: one of the usual times, or "Other time…", which shows a time box where any time can be typed
 * or picked. The value is "H:M" as the planning screens keep it ("8:30", "13:15"); "" = not chosen yet.
 */
export function TimeSelect({ value, onChange, label = "Reporting time", allowEmpty = false, slots = Dates.slots }: {
  value: string; onChange: (v: string) => void; label?: string; allowEmpty?: boolean; slots?: [number, number][];
}) {
  const inList = slots.some((s) => s.join(":") === value);
  const [other, setOther] = useState(!!value && !inList);
  const showOther = other || (!!value && !inList);
  return (
    <span className="time-select">
      <select value={showOther ? "other" : value} aria-label={label}
        onChange={(e) => {
          if (e.target.value === "other") { setOther(true); if (!value) onChange("9:0"); }
          else { setOther(false); onChange(e.target.value); }
        }}>
        {allowEmpty && <option value="">Time…</option>}
        {slots.map((s) => <option key={s.join(":")} value={s.join(":")}>{Dates.slotLabel(s)}</option>)}
        <option value="other">Other time…</option>
      </select>
      {showOther && (
        <input type="time" value={toTimeInput(value)} aria-label={`${label}: any time`} title="Type or pick any time"
          onChange={(e) => { const [h, m] = e.target.value.split(":").map(Number); if (!Number.isNaN(h)) onChange(`${h}:${m || 0}`); }} />
      )}
    </span>
  );
}
