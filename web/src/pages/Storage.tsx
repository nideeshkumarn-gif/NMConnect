import { useEffect, useMemo, useRef, useState } from "react";
import type { Driver, Row } from "../backend";
import { useApp, useCollection } from "../data";
import { Dates, LocalFile, Report, SERVICE_TYPES } from "../model";
import {
  DANGER_AT, FREE_LIMIT_BYTES, StorageTally, WARN_AT, addUp, archiveCandidates, archiveName, askedAgain, csv, entryName, estimateUsed,
  isoDay, levelOf, makeZip, mb, seenByPatient, toTally,
} from "../storage";
import { Card, Empty, Modal, Muted, Section, readFile , ask } from "../ui";
import { usePeople } from "./Patients";

const CHUNK_BYTES = 700 * 1024; // same as the file writers
const META = "storage";
/** Collections counted by "Recount" (sizes estimated). Teleconsults can't be counted by staff and are left out. */
const COUNTED = ["users", "people", "appointments", "changeRequests", "reports", "documents", "notifications", "followUps", "followUpRequests",
  "openSlots", "therapyPlans", "staffNotes", "teamPosts", "doctors", "holidays", "scanDays"];

let caughtUp = false;

/** Adds files written since the last count to the tally (reads only those new file records). */
async function catchUp(d: Driver) {
  const t = toTally(await d.get("appMeta", META));
  if (!t.countedUntil) return recount(d);
  const add = addUp(await d.listFiles(t.countedUntil), t.countedUntil);
  if (!add.count) return;
  await d.setIf("appMeta", META, "countedUntil", t.countedUntil, {
    fileBytes: t.fileBytes + add.bytes, fileCount: t.fileCount + add.count, chunkCount: t.chunkCount + add.chunks,
    countedUntil: add.until, updatedAt: Date.now(),
  });
}

/** Reads every file record once (not the file contents) and counts the other records. */
async function recount(d: Driver) {
  const files = await d.listFiles(0);
  const sum = addUp(files, 0);
  let other = 0;
  for (const c of COUNTED) other += await d.countDocs(c).catch(() => 0);
  const { id: _id, ...prev } = (await d.get("appMeta", META)) ?? { id: "" };
  await d.set("appMeta", META, {
    ...prev, fileBytes: sum.bytes, fileCount: sum.count, chunkCount: sum.chunks, countedUntil: sum.until || Date.now(),
    otherDocs: other, recountedAt: Date.now(), updatedAt: Date.now(),
  });
}

/** The live tally; the first dashboard page opened in a session also brings it up to date. */
export function useStorageTally() {
  const { driver } = useApp();
  const { rows, loading } = useMetaRows();
  useEffect(() => {
    if (caughtUp) return;
    caughtUp = true;
    catchUp(driver).catch(() => { caughtUp = false; });
  }, [driver]);
  const row = rows.find((r) => r.id === META);
  return { tally: toTally(row), loading, exists: !!row };
}

function useMetaRows() {
  const { driver } = useApp();
  const [state, setState] = useState<{ rows: Row[]; loading: boolean }>({ rows: [], loading: true });
  useEffect(() => driver.listen("appMeta", (rows) => setState({ rows, loading: false }), () => setState({ rows: [], loading: false })), [driver]);
  return state;
}

/** The bar: estimated space used of the free 1 GB, amber from 70 %, red from 90 %. */
export function StorageMeter({ tally, compact }: { tally: StorageTally; compact?: boolean }) {
  const used = estimateUsed(tally);
  const level = levelOf(used.share);
  const pct = Math.min(100, used.share * 100);
  return (
    <div className={`meter meter-${level}`}>
      <div className="meter-head">
        <b>{mb(used.total)} <span className="muted">of 1 GB used (estimate)</span></b>
        <span className={`meter-pct meter-pct-${level}`}>{Math.round(used.share * 100)}%</span>
      </div>
      <div className="meter-track" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)} aria-label="Storage used">
        <div className="meter-fill" style={{ width: `${pct}%` }} />
        <i className="meter-mark" style={{ left: `${WARN_AT * 100}%` }} />
        <i className="meter-mark" style={{ left: `${DANGER_AT * 100}%` }} />
      </div>
      {!compact && (
        <div className="meter-legend">
          <span><i className="lg meter-lg-files" />Report PDFs and uploads: {mb(used.files)} ({tally.fileCount} files)</span>
          <span><i className="lg meter-lg-other" />Appointments, messages and other records: about {mb(used.other)}</span>
        </div>
      )}
      {level === "danger" && <div className="error">Storage is almost full. Please archive old reports now, or new reports and uploads may stop working.</div>}
      {level === "warn" && <div className="notice">Storage is over 70% full. Archiving old reports will free space.</div>}
    </div>
  );
}

/** Home: a small meter and a gentle prompt when old reports can be archived. */
export function StorageHomeCard() {
  const { tally } = useStorageTally();
  const { rows: reports } = useCollection("reports");
  const ready = archiveCandidates(reports, tally).length;
  const asked = askedAgain(reports).length;
  const level = levelOf(estimateUsed(tally).share);
  return (
    <Section title="App storage" actions={<a className="btn-link" href="#storage">Open</a>}>
      <Card highlight={level !== "ok" || asked > 0}>
        <StorageMeter tally={tally} compact />
        {asked > 0 && <p><b>{asked} patient{asked > 1 ? "s" : ""} asked for an archived report again.</b> <a href="#storage">Send it back</a></p>}
        {ready > 0
          ? <Muted>{ready} old report PDF{ready > 1 ? "s are" : " is"} ready to archive. <a href="#storage">Review and archive</a></Muted>
          : <Muted>No reports are old enough to archive yet.</Muted>}
      </Card>
    </Section>
  );
}

interface Packed { report: Report; ref: string; size: number; chunks: number; entry: string }

export function Storage() {
  const { driver, run, busy, user, staff } = useApp();
  const { tally, loading, exists } = useStorageTally();
  const { rows: reports } = useCollection("reports");
  const { people } = usePeople();
  const candidates = useMemo(() => archiveCandidates(reports, tally), [reports, tally]);
  const asked = askedAgain(reports);
  const archived = reports.filter((r) => r.archivedAt > 0 && !r.fileUrl).sort((a, b) => b.archivedAt - a.archivedAt);
  const [days, setDays] = useState({ seen: tally.archiveAfterDays, unseen: tally.archiveUnopenedAfterDays });
  useEffect(() => setDays({ seen: tally.archiveAfterDays, unseen: tally.archiveUnopenedAfterDays }), [tally.archiveAfterDays, tally.archiveUnopenedAfterDays]);
  const [skip, setSkip] = useState<Set<string>>(new Set());
  const [packed, setPacked] = useState<{ name: string; items: Packed[]; failed: string[] } | null>(null);
  const [progress, setProgress] = useState("");
  const [saved, setSaved] = useState(false);
  const [restoring, setRestoring] = useState<Report | null>(null);
  const [tab, setTab] = useState<"ready" | "archived">("ready");
  const chosen = candidates.filter((r) => !skip.has(r.id));
  const personOf = (r: Report) => people.find((p) => p.id && p.id === r.personId);

  const download = async () => {
    const name = archiveName();
    const items: Packed[] = [];
    const failed: string[] = [];
    const entries: { name: string; bytes: Uint8Array }[] = [];
    const index: (string | number)[][] = [["File in this archive", "Patient", "Hospital ID", "Mobile", "Scan", "Report ready", "Opened in app", "Hard copy collected", "Collected by", "Report ID", "Archived on"]];
    for (const [i, r] of chosen.entries()) {
      setProgress(`Fetching ${i + 1} of ${chosen.length}…`);
      let f: LocalFile;
      try { f = await driver.fetchFile(r.fileUrl); } catch { failed.push(r.patientName || r.id); continue; }
      const p = personOf(r);
      const entry = entryName(r, r.patientName, f.name);
      entries.push({ name: entry, bytes: f.bytes });
      items.push({ report: r, ref: r.fileUrl, size: f.bytes.length, chunks: Math.ceil(f.bytes.length / CHUNK_BYTES), entry });
      index.push([entry, r.patientName, p?.hospitalId ?? "", p?.mobile ?? "", r.title, isoDay(r.readyAt), r.openedAt ? isoDay(r.openedAt) : "No",
        r.collectedAt ? isoDay(r.collectedAt) : "No", r.collectedBy, r.id, isoDay(Date.now())]);
    }
    if (!items.length) throw new Error("None of the reports could be fetched. Please check the internet connection and try again.");
    entries.unshift({ name: "index.csv", bytes: new TextEncoder().encode(csv(index)) });
    const zip = makeZip(entries);
    const url = URL.createObjectURL(new Blob([zip as BlobPart], { type: "application/zip" }));
    const a = document.createElement("a");
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    setProgress("");
    setSaved(false);
    setPacked({ name, items, failed });
  };

  const free = async (p: NonNullable<typeof packed>) => {
    let bytes = 0, chunks = 0, files = 0;
    for (const [i, it] of p.items.entries()) {
      setProgress(`Freeing space ${i + 1} of ${p.items.length}…`);
      // The report keeps its record; only the PDF leaves the app. Report first, so a patient never sees a broken link.
      await driver.update("reports", it.report.id, { fileUrl: "", archivedAt: Date.now(), archivedIn: p.name, archivedBy: user.name || user.email });
      await driver.deleteFile(it.ref);
      bytes += it.size; chunks += it.chunks; files += 1;
    }
    const now = Date.now();
    await driver.increment("appMeta", META, "fileBytes", -bytes, { updatedAt: now, lastArchiveAt: now, lastArchiveName: p.name });
    await driver.increment("appMeta", META, "fileCount", -files);
    await driver.increment("appMeta", META, "chunkCount", -chunks);
    await driver.increment("appMeta", META, "archivedCount", files);
    await driver.increment("appMeta", META, "archivedBytes", bytes);
    setProgress("");
    setPacked(null);
    setSkip(new Set());
  };

  const used = estimateUsed(tally);

  return (
    <>
      <div className="title-row">
        <h1>Storage and archive</h1>
      </div>
      <Muted>
        The free Firebase plan holds 1 GB. Report PDFs fill most of it. Old reports can be moved out of the app into an archive file you keep
        on the department computer. The patient keeps the report's entry in the app and can ask for it again at any time.
      </Muted>

      <div className="two-col" style={{ marginTop: 18 }}>
        <div>
          <Section title="Space used">
            <Card>
              {loading ? <Empty>Loading…</Empty> : <StorageMeter tally={tally} />}
              <Muted>
                Counted up to {tally.countedUntil ? Dates.dateTime(tally.countedUntil) : "never"}.
                {tally.recountedAt ? ` Full recount on ${Dates.date(tally.recountedAt)}.` : ""} Room left: about {mb(Math.max(0, FREE_LIMIT_BYTES - used.total))}.
                {tally.archivedCount > 0 && ` ${tally.archivedCount} reports archived so far (${mb(tally.archivedBytes)} freed).`}
              </Muted>
              <div className="row" style={{ marginTop: 10 }}>
                <button className="btn-outline" disabled={busy} onClick={() => ask({ title: "Recount storage?", text: `This uses about ${tally.fileCount + 20} of today's 50,000 free reads.`, ok: "Recount" }).then((y) => y && run(() => recount(driver), "Storage recounted."))}>
                  Recount now
                </button>
              </div>
              <Muted>The exact figure is in the Firebase console under Firestore, Usage. This page is an estimate that costs almost no reads.</Muted>
            </Card>
          </Section>
        </div>
        <div>
          <Section title="When reports can be archived">
            <Card>
              <div className="row">
                <label className="field" style={{ flex: 1 }}><span>Patient opened it or collected the hard copy</span>
                  <span className="row"><input type="number" min={30} max={3650} value={days.seen} onChange={(e) => setDays({ ...days, seen: Number(e.target.value) })} style={{ width: 90 }} /> days after it was ready</span>
                </label>
              </div>
              <div className="row">
                <label className="field" style={{ flex: 1 }}><span>Patient never opened it</span>
                  <span className="row"><input type="number" min={30} max={3650} value={days.unseen} onChange={(e) => setDays({ ...days, unseen: Number(e.target.value) })} style={{ width: 90 }} /> days after it was ready</span>
                </label>
              </div>
              <div className="row">
                <button
                  disabled={!user.admin || busy || days.seen < 30 || days.unseen < days.seen || (days.seen === tally.archiveAfterDays && days.unseen === tally.archiveUnopenedAfterDays)}
                  onClick={() => {
                    const patch = { archiveAfterDays: days.seen, archiveUnopenedAfterDays: days.unseen };
                    run(() => (exists ? driver.update("appMeta", META, patch) : driver.set("appMeta", META, { ...tally, ...patch })), "Saved.");
                  }}
                >
                  Save
                </button>
              </div>
              <Muted>Nothing is ever removed by itself. An Admin downloads the archive, saves it, and then confirms.</Muted>
              {!user.admin && <Muted>Only an Admin can change these or archive reports.</Muted>}
            </Card>
          </Section>
        </div>
      </div>

      {asked.length > 0 && (
        <Section title="Patients asking for an archived report" count={asked.length}>
          <Card highlight>
            <table className="table">
              <tbody>
                {asked.map((r) => (
                  <tr key={r.id}>
                    <td><b>{r.patientName}</b><Muted>{r.title} · ready {Dates.date(r.readyAt)}</Muted></td>
                    <td>Asked {Dates.dateTime(r.reRequestedAt)}</td>
                    <td className="muted">In {r.archivedIn || "an archive file"}</td>
                    <td className="actions"><button disabled={busy} onClick={() => setRestoring(r)}>Send it back</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </Section>
      )}

      <div className="title-row" style={{ marginTop: 18 }}>
        <h2 style={{ margin: 0 }}>Reports</h2>
        <div className="seg">
          <button className={tab === "ready" ? "on" : ""} onClick={() => setTab("ready")}>Ready to archive ({candidates.length})</button>
          <button className={tab === "archived" ? "on" : ""} onClick={() => setTab("archived")}>Archived ({archived.length})</button>
        </div>
      </div>

      {tab === "ready" ? (
        <Card>
          {candidates.length === 0 ? <Empty>No report PDFs are old enough to archive yet.</Empty> : (
            <>
              <table className="table">
                <thead><tr><th><input type="checkbox" aria-label="Choose all" checked={skip.size === 0} onChange={(e) => setSkip(e.target.checked ? new Set() : new Set(candidates.map((r) => r.id)))} /></th><th>Patient</th><th>Scan</th><th>Report ready</th><th>In the app</th><th>Hard copy</th></tr></thead>
                <tbody>
                  {candidates.map((r) => (
                    <tr key={r.id}>
                      <td><input type="checkbox" aria-label={`Archive ${r.patientName}`} checked={!skip.has(r.id)} disabled={!!packed} onChange={(e) => { const s = new Set(skip); if (e.target.checked) s.delete(r.id); else s.add(r.id); setSkip(s); }} /></td>
                      <td><b>{r.patientName}</b>{!r.patientId && <Muted>No app</Muted>}</td>
                      <td>{r.title}{r.type && SERVICE_TYPES[r.type]?.category === "GAMMA" && <Muted>Gamma</Muted>}</td>
                      <td className="nowrap">{Dates.date(r.readyAt)}<Muted>{Math.floor((Date.now() - r.readyAt) / 86_400_000)} days ago</Muted></td>
                      <td>{r.openedAt ? `Opened ${Dates.date(r.openedAt)}` : seenByPatient(r) ? "Not opened" : <span className="muted">Never opened</span>}</td>
                      <td>{r.collectedAt ? `Collected ${Dates.date(r.collectedAt)}` : <span className="muted">Not collected</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!user.admin ? (
                <Muted>Only an Admin can archive reports. Any staff member can still send an archived report back when a patient asks.</Muted>
              ) : <div className="archive-steps">
                <div className={`archive-step ${packed ? "done" : ""}`}>
                  <b>Step 1. Download the archive</b>
                  <Muted>One .zip file with the {chosen.length} PDF{chosen.length === 1 ? "" : "s"} and an index.csv (patient, hospital ID, scan, dates). Uses about {chosen.length * 3} reads.</Muted>
                  <button disabled={busy || !chosen.length || !!packed} onClick={() => run(download)}>{packed ? "Downloaded" : `Download archive (${chosen.length})`}</button>
                </div>
                {packed && (
                  <div className="archive-step">
                    <b>Step 2. Save it, then free the space</b>
                    <Muted>Your browser saved <b>{packed.name}</b> ({packed.items.length} report{packed.items.length === 1 ? "" : "s"}). Move it to the department computer's reports folder (and a backup drive) and open it once to check.</Muted>
                    {packed.failed.length > 0 && <div className="notice">{packed.failed.length} could not be fetched and stay in the app: {packed.failed.join(", ")}.</div>}
                    <label className="check"><input type="checkbox" checked={saved} onChange={(e) => setSaved(e.target.checked)} /> I have saved {packed.name} on the department computer and checked that it opens.</label>
                    <div className="row">
                      <button className="btn-outline" disabled={busy} onClick={() => { setPacked(null); setSaved(false); }}>Cancel, keep everything</button>
                      <button
                        className="btn-danger"
                        disabled={busy || !saved}
                        onClick={() => ask({ title: `Remove ${packed.items.length} report PDF${packed.items.length === 1 ? "" : "s"} from the app?`, text: "Patients keep the entry and can ask for it again. Only the archive file can bring them back.", ok: "Free the space", danger: true }).then((y) => y &&
                          run(() => free(packed), `${packed.items.length} report${packed.items.length === 1 ? "" : "s"} archived.`))}
                      >
                        Free the space
                      </button>
                    </div>
                  </div>
                )}
                {progress && <Muted>{progress}</Muted>}
              </div>}
            </>
          )}
        </Card>
      ) : (
        <Card>
          {archived.length === 0 ? <Empty>Nothing archived yet.</Empty> : (
            <table className="table">
              <thead><tr><th>Patient</th><th>Scan</th><th>Report ready</th><th>Archived</th><th>Archive file</th></tr></thead>
              <tbody>
                {archived.slice(0, 300).map((r) => (
                  <tr key={r.id}>
                    <td><b>{r.patientName}</b></td>
                    <td>{r.title}</td>
                    <td className="nowrap">{Dates.date(r.readyAt)}</td>
                    <td className="nowrap">{Dates.date(r.archivedAt)}</td>
                    <td className="muted">{r.archivedIn}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      )}
      {restoring && <Restore report={restoring} onClose={() => setRestoring(null)} send={(f) => staff.restoreReport(restoring, f)} />}
    </>
  );
}

function Restore({ report, onClose, send }: { report: Report; onClose: () => void; send: (f: LocalFile) => Promise<void> }) {
  const { run, busy } = useApp();
  const [file, setFile] = useState<LocalFile | null>(null);
  const input = useRef<HTMLInputElement>(null);
  return (
    <Modal title="Send the report back" onClose={onClose}>
      <div className="card card-soft"><b>{report.patientName}</b><div>{report.title} · ready {Dates.date(report.readyAt)}</div></div>
      <Muted>
        Open <b>{report.archivedIn || "the archive file"}</b> on the department computer, take out the PDF whose name ends in ({report.id}), and choose it here.
        The patient is told it's back in the app.
      </Muted>
      <input ref={input} type="file" accept="application/pdf,image/*" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setFile(await readFile(f)); }} />
      <div className="modal-actions">
        <button className="btn-outline" onClick={onClose}>Cancel</button>
        <button disabled={busy || !file} onClick={async () => { if (file && (await run(() => send(file), "Report sent back to the patient."))) onClose(); }}>Send it back</button>
      </div>
    </Modal>
  );
}
