import { Dates, SERVICE_TYPES, serviceLabel } from "../../model";
import { useApp } from "../store";
import { Card, Empty, Muted, SectionTitle, Title, useFileViewer } from "../ui";

export function ReportsScreen() {
  const { reports, appointments, loaded, act, run, busy } = useApp();
  const files = useFileViewer();
  const inProgress = appointments.filter((a) => a.status === "COMPLETED");
  return (
    <div className="screen">
      {inProgress.length > 0 && (
        <>
          <SectionTitle>Being reported</SectionTitle>
          {inProgress.map((a) => (
            <Card key={a.id}>
              <Title>{serviceLabel(a.type)}</Title>
              <Muted>Your scan on {Dates.date(a.dateTime)} was completed successfully. Your report will be uploaded here as soon as it's ready.</Muted>
            </Card>
          ))}
        </>
      )}
      <SectionTitle>Ready</SectionTitle>
      {loaded && !reports.length && <Empty>No reports yet. We'll let you know the moment one is ready.</Empty>}
      {loaded && !reports.length && <Muted>Had a scan with us before you installed the app? Show this app at reception and we'll add your earlier visits and reports to it.</Muted>}
      {reports.map((r) => {
        const gamma = r.type && SERVICE_TYPES[r.type]?.category === "GAMMA";
        return (
          <Card key={r.id} highlight={r.collectedAt === 0}>
            <Title>{r.title}</Title>
            {r.patientName && <Muted>For {r.patientName}</Muted>}
            <Muted>Ready on {Dates.date(r.readyAt)}</Muted>
            {r.summary && <p className="prewrap">{r.summary}</p>}
            {r.fileUrl && <button className="btn" onClick={() => { files.open(r.fileUrl); act.markReportOpened(r); }}>Open report</button>}
            {!r.fileUrl && r.archivedAt > 0 && (
              <div className="soft-box">
                <p>To keep the app light, the file of this report is now kept safely in the department's archive. Nothing is lost.</p>
                {r.reRequestedAt > 0
                  ? <p className="accent-text">We've got your request. The report will be back here soon, and we'll let you know.</p>
                  : <>
                      <Muted>If you'd like it in the app again, just ask. We'll gladly put it back.</Muted>
                      <button className="btn-outline" disabled={busy} onClick={() => run(() => act.askReportAgain(r), "Thank you. We'll put it back for you soon.")}>Ask for it again</button>
                    </>}
              </div>
            )}
            {r.collectedAt === 0
              ? <p className="strong">Please collect the ink-signed hard copy of this report{gamma ? ", with the scan images," : ""} from the department. The copy in the app is for your convenience.</p>
              : <p className="accent-text">Hard copy collected on {Dates.date(r.collectedAt)}{r.collectedBy && r.collectedBy !== "Self" ? ` by ${r.collectedBy}` : ""}</p>}
          </Card>
        );
      })}
      <Muted>Reports can be hard to read. Please go over yours with your doctor, or visit our OPD, and we'll gladly explain.</Muted>
      {files.view}
    </div>
  );
}
