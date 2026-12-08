import { ReactNode, useEffect } from "react";
import type { AppointmentStatus, LocalFile } from "./model";
import { MAX_FILE_BYTES, STATUS_LABEL } from "./model";

export function StatusChip({ status }: { status: AppointmentStatus }) {
  return <span className={`chip chip-${status.toLowerCase()}`}>{STATUS_LABEL[status]}</span>;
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
