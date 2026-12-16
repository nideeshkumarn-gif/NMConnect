import { useState } from "react";
import { badMobile, mobile10, mobileProblem, typedMobile } from "../mobile";
import { useApp, useCollection } from "../data";
import { reportCall } from "../reportCall";
import { typedName } from "../names";
import { usePeople } from "./Patients";
import { Dates, Report, SERVICE_TYPES } from "../model";
import { Card, Empty, Modal, Muted, OpenFileButton , ask } from "../ui";

/** Reports published in the app, and whether the ink-signed hard copy has been collected. */
export function Reports() {
  const { staff, run, busy } = useApp();
  const { rows: reports, loading } = useCollection("reports");
  const { rows: appts } = useCollection("appointments");
  const { rows: users } = useCollection("users");
  const { people } = usePeople();
  const [tab, setTab] = useState<"waiting" | "collected">("waiting");
  const [query, setQuery] = useState("");
  const [collecting, setCollecting] = useState<Report | null>(null);

  const nameOf = (r: Report) => r.patientName || appts.find((a) => a.id === r.appointmentId)?.patientName || "";
  const q = query.trim().toLowerCase();
  const waiting = reports.filter((r) => !r.collectedAt).sort((a, b) => a.readyAt - b.readyAt);
  const collected = reports.filter((r) => r.collectedAt).sort((a, b) => b.collectedAt - a.collectedAt);
  const shown = (tab === "waiting" ? waiting : collected).filter((r) => !q || nameOf(r).toLowerCase().includes(q) || r.title.toLowerCase().includes(q)).slice(0, 300);

  return (
    <>
      <div className="title-row">
        <h1>Reports</h1>
        <div className="seg">
          <button className={tab === "waiting" ? "on" : ""} onClick={() => setTab("waiting")}>Hard copy to collect ({waiting.length})</button>
          <button className={tab === "collected" ? "on" : ""} onClick={() => setTab("collected")}>Collected</button>
        </div>
      </div>
      <input className="search" placeholder="Search patient or scan" value={query} onChange={(e) => setQuery(e.target.value)} />
      {tab === "waiting" && waiting.some((r) => reportCall(people, users, r)) && (
        <Muted>📞 Call: the patient uses the iPhone app, which may not alert them. Phone to say the report is ready.</Muted>
      )}
      <Card>
        {loading ? <Empty>Loading…</Empty> : shown.length === 0 ? <Empty>{tab === "waiting" ? "Every hard copy has been collected." : "No collections recorded yet."}</Empty> : (
          <table className="table">
            <thead>
              <tr>
                <th>Patient</th><th>Scan</th><th>Report ready</th>
                {tab === "collected" ? <><th>Collected</th><th>By</th></> : <th>Waiting</th>}
                <th />
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => {
                const gamma = r.type && SERVICE_TYPES[r.type]?.category === "GAMMA";
                const days = Math.floor((Dates.today() - Dates.startOfDay(r.readyAt)) / 86_400_000);
                return (
                  <tr key={r.id} className={tab === "waiting" && days >= 14 ? "row-hl" : ""}>
                    <td><b>{nameOf(r)}</b></td>
                    <td>{r.title}{gamma && <Muted>With images</Muted>}</td>
                    <td className="nowrap">{Dates.date(r.readyAt)}</td>
                    {tab === "collected" ? (
                      <>
                        <td className="nowrap">{Dates.dateTime(r.collectedAt)}</td>
                        <td>{r.collectedBy}{r.collectedByMobile && <Muted>{r.collectedByMobile}</Muted>}</td>
                      </>
                    ) : (
                      <td className="nowrap">{days <= 0 ? "Today" : `${days} day${days > 1 ? "s" : ""}`}</td>
                    )}
                    <td className="actions">
                      {/* Fixed-width slots, so Call, PDF and the button line up in columns on every row. */}
                      {tab === "waiting" && (
                        <span className="slot slot-call">{(() => {
                          const call = reportCall(people, users, r);
                          return call && <span className="call-hint" title={`Uses the ${call.app} app, which may not alert them. Call ${call.mobile} to say the report is ready.`}>📞 Call</span>;
                        })()}</span>
                      )}
                      <span className="slot slot-pdf">
                        {r.fileUrl && <OpenFileButton fileRef={r.fileUrl} label="PDF" />}
                        {!r.fileUrl && r.archivedAt > 0 && <a className="muted" href="#storage" title={r.archivedIn}>PDF archived</a>}
                      </span>
                      {tab === "waiting"
                        ? <button disabled={busy} onClick={() => setCollecting(r)}>Mark collected</button>
                        : <button className="btn-text" disabled={busy} onClick={() => ask({ title: "Mark as not collected?", ok: "Undo collection" }).then((y) => y && run(() => staff.undoCollected(r), "Collection undone."))}>Undo</button>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </Card>
      {collecting && <Collect report={collecting} name={nameOf(collecting)} onClose={() => setCollecting(null)} />}
    </>
  );
}

function Collect({ report, name, onClose }: { report: Report; name: string; onClose: () => void }) {
  const { staff, run, busy } = useApp();
  const [self, setSelf] = useState(true);
  const [who, setWho] = useState("");
  const [mobile, setMobile] = useState("");
  const ok = self || (who.trim() && !mobileProblem(mobile));
  const [tried, setTried] = useState(false);
  return (
    <Modal title="Hard copy collected" onClose={onClose}>
      <div className="card card-soft"><b>{name}</b><div>{report.title} · ready {Dates.date(report.readyAt)}</div></div>
      <div className="field"><span>Collected by</span>
        <div className="seg" style={{ alignSelf: "flex-start" }}>
          <button className={self ? "on" : ""} onClick={() => setSelf(true)}>The patient</button>
          <button className={!self ? "on" : ""} onClick={() => setSelf(false)}>Someone else</button>
        </div>
      </div>
      {!self && (
        <div className="row">
          <input className={tried && !who.trim() ? "missing" : undefined} placeholder="Name (and relation)" value={who} onChange={(e) => setWho(typedName(e))} style={{ flex: 2 }} autoFocus />
          <input className={tried && !!mobileProblem(mobile) ? "missing" : undefined} placeholder="10-digit mobile" inputMode="numeric" value={mobile} onChange={(e) => setMobile(typedMobile(e.target.value))} style={{ flex: 1 }} aria-label="Collector's 10-digit mobile" />
        </div>
      )}
      {!self && badMobile(mobile) && <small className="warn-text">{mobileProblem(mobile)}</small>}
      {!self && tried && !ok && <p className="bad-text" role="alert">Please fill in the boxes marked in red.</p>}
      <Muted>Today's date and time are recorded automatically.</Muted>
      <div className="modal-actions">
        <button className="btn-outline" onClick={onClose}>Cancel</button>
        <button
          disabled={busy}
          onClick={async () => {
            setTried(true);
            if (!ok) return;
            if (await run(() => staff.markCollected(report, self ? "Self" : who.trim(), self ? "" : mobile10(mobile)), "Collection recorded.")) onClose();
          }}
        >
          Save
        </button>
      </div>
    </Modal>
  );
}
