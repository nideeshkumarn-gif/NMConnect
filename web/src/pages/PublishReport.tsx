import { useState } from "react";
import { useApp } from "../data";
import { Appointment, Dates, LocalFile, serviceLabel } from "../model";
import { Modal, Muted, readFile } from "../ui";
import { reportReadyLink } from "../reportMessage";
import { usePeople } from "./Patients";

export function PublishReport({ appointment: a, onClose }: { appointment: Appointment; onClose: () => void }) {
  const { staff, run, busy } = useApp();
  const [summary, setSummary] = useState("");
  const [file, setFile] = useState<LocalFile | null>(null);
  const [fileError, setFileError] = useState("");
  const [published, setPublished] = useState(false);
  const { people } = usePeople();
  const whatsApp = reportReadyLink(people, a);

  if (published && whatsApp) return (
    <Modal title="Report published" onClose={onClose}>
      <Muted>Send the patient a WhatsApp message too? It opens typed and ready; you press send.</Muted>
      <div className="modal-actions">
        <button className="btn-outline" onClick={onClose}>Done</button>
        <a className="btn-link" target="_blank" rel="noreferrer" href={whatsApp} onClick={() => setTimeout(onClose, 0)}>Send WhatsApp</a>
      </div>
    </Modal>
  );

  return (
    <Modal title="Publish report" onClose={onClose}>
      <div className="card card-soft">
        <b>{a.patientName}</b>
        <div>{serviceLabel(a.type)} · {Dates.date(a.dateTime)}</div>
      </div>
      <label className="field">
        <span>Impression / message to patient (optional)</span>
        <textarea rows={5} value={summary} onChange={(e) => setSummary(e.target.value)} />
      </label>
      <label className="field">
        <span>Signed report PDF (up to 5 MB)</span>
        <input
          type="file"
          accept="application/pdf"
          onChange={async (e) => {
            setFileError("");
            const f = e.target.files?.[0];
            if (!f) return setFile(null);
            try { setFile(await readFile(f)); } catch (err) { setFile(null); setFileError((err as Error).message); e.target.value = ""; }
          }}
        />
      </label>
      {fileError && <div className="error">{fileError}</div>}
      {!file && !summary.trim() && <Muted>Add a PDF, a message, or both.</Muted>}
      <div className="modal-actions">
        <button className="btn-outline" onClick={onClose}>Cancel</button>
        <button
          disabled={busy || (!file && !summary.trim())}
          onClick={async () => {
            if (await run(() => staff.publishReport(a, summary.trim(), file), "Report published. The patient has been told.")) { if (whatsApp) setPublished(true); else onClose(); }
          }}
        >
          {busy ? "Publishing…" : "Publish and notify patient"}
        </button>
      </div>
    </Modal>
  );
}
