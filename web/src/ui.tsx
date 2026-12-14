import { ReactNode, useEffect, useState } from "react";
import { useApp } from "./data";
import type { AppointmentStatus, LocalFile, Source } from "./model";
import { MAX_FILE_BYTES, SERVICE_TYPES, SOURCE_LABEL, STATUS_LABEL, serviceGroup, serviceLabel, serviceMatches } from "./model";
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
export function ScanName({ type }: { type: ServiceType }) {
  return <span className="scan-name"><ScanKindTag type={type} />{serviceLabel(type)}</span>;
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
export function OpenFileButton({ fileRef, label = "Open" }: { fileRef: string; label?: string }) {
  const { driver, run } = useApp();
  return (
    <button
      className="btn-outline"
      onClick={() => {
        // Open the tab now so the browser doesn't block it as a pop-up.
        const win = window.open("", "_blank");
        run(async () => openLocalFile(await driver.fetchFile(fileRef), win)).then((ok) => !ok && win?.close());
      }}
    >
      {label}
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

/** Ward / ICU and priority reason, shown next to a patient's name. */
export function PriorityTag({ a }: { a: { source: Source; priorityReason: string } }) {
  if (a.source === "OPD" && !a.priorityReason) return null;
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
