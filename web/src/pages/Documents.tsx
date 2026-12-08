import { useState } from "react";
import { useApp, useCollection } from "../data";
import { DOC_KIND_LABEL, Dates } from "../model";
import { Card, Empty, Muted, openLocalFile } from "../ui";

export function Documents() {
  const { staff, driver, run, busy } = useApp();
  const { rows: docs, loading } = useCollection("documents");
  const [showAll, setShowAll] = useState(false);
  const sorted = [...docs].sort((a, b) => b.uploadedAt - a.uploadedAt);
  const unreviewed = sorted.filter((d) => !d.reviewed);
  const shown = showAll ? sorted.slice(0, 200) : unreviewed;

  return (
    <>
      <div className="title-row">
        <h1>Documents from patients</h1>
        <div className="seg">
          <button className={!showAll ? "on" : ""} onClick={() => setShowAll(false)}>New ({unreviewed.length})</button>
          <button className={showAll ? "on" : ""} onClick={() => setShowAll(true)}>All</button>
        </div>
      </div>
      <Card>
        {loading ? <Empty>Loading…</Empty> : shown.length === 0 ? <Empty>{showAll ? "No documents received." : "All caught up. No new documents."}</Empty> : (
          <table className="table">
            <thead><tr><th>Received</th><th>Patient</th><th>Type</th><th>File</th><th /></tr></thead>
            <tbody>
              {shown.map((d) => (
                <tr key={d.id} className={!d.reviewed ? "row-hl" : ""}>
                  <td className="nowrap">{Dates.dateTime(d.uploadedAt)}</td>
                  <td><b>{d.patientName}</b></td>
                  <td>{DOC_KIND_LABEL[d.kind]}</td>
                  <td>{d.fileName}{d.note && <Muted>{d.note}</Muted>}</td>
                  <td className="actions">
                    {d.fileUrl && (
                      <button
                        className="btn-outline"
                        onClick={() => {
                          // Open the tab now so the browser doesn't block it as a pop-up.
                          const win = window.open("", "_blank");
                          run(async () => openLocalFile(await driver.fetchFile(d.fileUrl), win)).then((ok) => !ok && win?.close());
                        }}
                      >
                        Open
                      </button>
                    )}
                    {d.reviewed ? <span className="chip chip-completed">Reviewed</span> : (
                      <button disabled={busy} onClick={() => run(() => staff.markReviewed(d), "Marked reviewed. The patient has been thanked.")}>Mark reviewed</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </>
  );
}
