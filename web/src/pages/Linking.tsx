import { useEffect, useMemo, useState } from "react";
import { useApp, useCollection } from "../data";
import { Dates, Person, PERSON_CATEGORY_LABEL, RELATION_LABEL, SEX_LABEL } from "../model";
import { Account, Candidate, appAccounts, candidatesFor, differences, linkSuggestions, searchAccounts } from "../linking";
import { Modal, Muted, ask } from "../ui";

/** "Female · 52 · +91 90000 01102 · NM-2026-0102" */
function personLine(p: Person) {
  return [p.sex !== "OTHER" ? SEX_LABEL[p.sex] : "", p.age ? `${p.age} y` : "", p.mobile, p.hospitalId, p.relation !== "SELF" ? RELATION_LABEL[p.relation] : ""]
    .filter(Boolean).join(" · ");
}

/** Reception records that probably have the app now. Shown on top of the Patients page. */
export function useLinkSuggestions() {
  const { rows: people } = useCollection("people");
  const { rows: users } = useCollection("users");
  return useMemo(() => linkSuggestions(people, users), [people, users]);
}

/** Banner on the Patients page: "3 patients added at reception may have the app now". */
export function LinkBanner({ onOpen }: { onOpen: (rec: Person) => void }) {
  const list = useLinkSuggestions();
  const [open, setOpen] = useState(false);
  if (!list.length) return null;
  return (
    <div className="link-banner">
      <div>
        <b>{list.length} patient{list.length === 1 ? "" : "s"} added at reception may have the app now.</b>
        <Muted>Check with them and link, so their scans and reports show in their app.</Muted>
      </div>
      <button onClick={() => setOpen(!open)}>{open ? "Hide" : "Review"}</button>
      {open && (
        <ul className="link-list">
          {list.map(({ rec, candidates }) => (
            <li key={rec.id}>
              <span><b>{rec.name}</b> <span className="muted">{personLine(rec)}</span></span>
              <span className="muted">→ {candidates[0].account.email || candidates[0].account.name}{candidates.length > 1 ? ` and ${candidates.length - 1} more` : ""}</span>
              {candidates[0].strong ? <span className="link-ok">Good match</span> : <span className="link-warn">Check details</span>}
              <button className="btn-outline" onClick={() => onOpen(rec)}>Check and link</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * Links one reception record to an app account. Staff pick the account (suggested by mobile / hospital ID, or found
 * by search), pick which of its profiles is this patient (or add as a new family profile), confirm they checked with
 * the patient, then press Link.
 */
export function LinkDialog({ rec, onClose }: { rec: Person; onClose: () => void }) {
  const { staff, run, busy } = useApp();
  const { rows: people } = useCollection("people");
  const { rows: users } = useCollection("users");
  const { rows: appts } = useCollection("appointments");
  const { rows: reports } = useCollection("reports");
  const accounts = useMemo(() => appAccounts(people, users), [people, users]);
  const suggested = useMemo(() => candidatesFor(rec, accounts), [rec, accounts]);
  const [q, setQ] = useState("");
  const found = useMemo(() => searchAccounts(q, people, users), [q, people, users]);
  const [uid, setUid] = useState<string>(suggested[0]?.account.uid ?? "");
  const account: Account | undefined = accounts.find((a) => a.uid === uid);
  const cand: Candidate | undefined = suggested.find((c) => c.account.uid === uid);
  const [into, setInto] = useState<string | null>(suggested[0]?.best?.id ?? null);
  const [checked, setChecked] = useState(false);
  // The lists load a moment after the dialog opens: pick the best suggestion once they are there.
  const first = suggested[0];
  useEffect(() => {
    if (!uid && first) { setUid(first.account.uid); setInto(first.best?.id ?? null); }
  }, [uid, first]);
  const intoPerson = account?.profiles.find((p) => p.id === into) ?? null;
  const diffs = differences(rec, intoPerson);
  const scans = appts.filter((a) => a.personId === rec.id).length;
  const reps = reports.filter((r) => r.personId === rec.id).length;

  const pick = (a: Account) => {
    setUid(a.uid);
    setInto(suggested.find((c) => c.account.uid === a.uid)?.best?.id ?? a.profiles.find((p) => p.name.trim().toLowerCase() === rec.name.trim().toLowerCase())?.id ?? null);
    setChecked(false);
  };

  const link = async () => {
    if (!account) return;
    const ok = await run(() => staff.linkPerson(rec, account, intoPerson), `Linked. ${rec.name}'s records are now in the app of ${account.email || account.name}.`);
    if (ok) onClose();
  };

  const accountRow = (a: Account, c?: Candidate) => (
    <label key={a.uid} className={`link-acc ${uid === a.uid ? "on" : ""}`}>
      <input type="radio" name="acc" checked={uid === a.uid} onChange={() => pick(a)} />
      <span>
        <b>{a.email || a.name}</b>{a.email && a.name && <span className="muted"> · {a.name}</span>}
        <Muted>{a.profiles.length ? a.profiles.map((p) => p.name).join(", ") : "No profile yet"}</Muted>
        {c && <span className="link-why">{c.reasons.map((r) => <span key={r} className="link-ok">{r}</span>)}</span>}
      </span>
    </label>
  );

  return (
    <Modal title="Link to the patient's app" onClose={onClose}>
      <div className="link-rec">
        <div className="muted">Added at reception</div>
        <b>{rec.name}</b>
        <div>{personLine(rec)}{rec.category ? ` · ${PERSON_CATEGORY_LABEL[rec.category]}` : ""}</div>
        <Muted>{scans} visit{scans === 1 ? "" : "s"} · {reps} report{reps === 1 ? "" : "s"}{rec.createdAt ? ` · added ${Dates.date(rec.createdAt)}` : ""}</Muted>
      </div>

      <h3 className="link-h">1. Their app account</h3>
      {suggested.length > 0 ? suggested.map((c) => accountRow(c.account, c)) : <Muted>No app account has this mobile number or hospital ID. Search below.</Muted>}
      <input className="search" placeholder="Not here? Search app accounts by email, mobile or name" value={q} onChange={(e) => setQ(e.target.value)} />
      {found.filter((a) => !suggested.some((c) => c.account.uid === a.uid)).map((a) => accountRow(a))}
      {q.trim().length >= 3 && found.length === 0 && <Muted>No app account found. Ask the patient to sign up in the app first.</Muted>}

      {account && (
        <>
          <h3 className="link-h">2. Which profile is {rec.name}?</h3>
          {account.profiles.map((p) => (
            <label key={p.id} className={`link-acc ${into === p.id ? "on" : ""}`}>
              <input type="radio" name="into" checked={into === p.id} onChange={() => { setInto(p.id); setChecked(false); }} />
              <span><b>{p.name}</b> <span className="muted">{personLine(p)}</span></span>
            </label>
          ))}
          <label className={`link-acc ${into === null ? "on" : ""}`}>
            <input type="radio" name="into" checked={into === null} onChange={() => { setInto(null); setChecked(false); }} />
            <span><b>None of these: add {rec.name} as a new family profile</b><Muted>For a parent, spouse or child who shares this mobile.</Muted></span>
          </label>
          {(diffs.length > 0 || (cand && !intoPerson && cand.warnings.length > 0)) && (
            <ul className="link-warnings">
              {(intoPerson ? diffs : []).map((w) => <li key={w}>{w}</li>)}
              {!intoPerson && cand?.warnings.map((w) => <li key={w}>{w}</li>)}
            </ul>
          )}
          <label className="link-check">
            <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} />
            <span>I checked with the patient: they showed me this email on their phone (app → More; on Android: More → Patients on this account), and the name, age and mobile are theirs.</span>
          </label>
          <div className="row" style={{ justifyContent: "flex-end" }}>
            <button className="btn-outline" onClick={onClose}>Cancel</button>
            <button disabled={!checked || busy} onClick={link}>Link {scans + reps > 0 ? `${scans + reps} record${scans + reps === 1 ? "" : "s"}` : "records"}</button>
          </div>
        </>
      )}
    </Modal>
  );
}

/** "Linked to the app" line with Unlink, under a patient's name on the Patients page. */
export function LinkedNote({ rec, label }: { rec: Person; label?: string }) {
  const { staff, run } = useApp();
  const { rows: users } = useCollection("users");
  const acc = users.find((u) => u.uid === rec.linkedAccountId);
  const unlink = async () => {
    const yes = await ask({
      title: `Unlink ${rec.name} from this app account?`,
      text: `Their scans, forms and reports go back to staff only, and ${acc?.email || "the account"} is told it was a mix-up. Use this only if the link was a mistake.`,
      ok: "Unlink", danger: true,
    });
    if (yes) await run(() => staff.unlinkPerson(rec), `${rec.name} is unlinked. The records are staff only again.`);
  };
  return (
    <div className="muted link-note">
      {label ?? "Linked to app"}{acc ? ` (${acc.email || acc.name})` : ""}{rec.linkedByName ? ` by ${rec.linkedByName}` : ""}{rec.linkedAt ? `, ${Dates.date(rec.linkedAt)}` : ""}
      {" "}<button className="btn-text" onClick={unlink}>Unlink</button>
    </div>
  );
}
