import { useEffect, useState } from "react";
import { staffDeleteBlock, type Row } from "../backend";
import { useApp } from "../data";
import { CUSTOM_TITLE_MAX, STAFF_ROLES, cleanCustomTitle, isListedTitle, staffRoleLabel } from "../staffRoles";
import { Card, Empty, Muted, Section , ask } from "../ui";
import { passwordHint, startingPassword } from "../password";
import { typedName } from "../names";

/*
 * Staff & roles (Admin only). Adds a new colleague (login + staff access in one step, with a starting password they
 * change at first sign-in), lists everyone with a staff login, sets their job title and admin rights, and removes or
 * restores access. Staff logins are always made here; a patient account never becomes a staff one. The database rules allow these
 * changes only for an Admin (users/{uid}.admin == true), so this page is a convenience, not the lock.
 */

interface Member { uid: string; name: string; email: string; role: string; staffRole: string; admin: boolean; updatedBy: string; updatedAt: number; mustChangePassword: boolean }
const toMember = (r: Row): Member => ({
  uid: String(r.uid ?? r.id), name: String(r.name ?? ""), email: String(r.email ?? ""), role: String(r.role ?? ""),
  staffRole: String(r.staffRole ?? ""), admin: r.admin === true, updatedBy: String(r.staffUpdatedBy ?? ""), updatedAt: Number(r.staffUpdatedAt ?? 0),
  mustChangePassword: r.mustChangePassword === true,
});

/**
 * Job title: one from the list. Choosing "Other" opens a box to type their own title (e.g. Medical physicist,
 * Head of Department); left empty it stays plain "Other". A typed title is stored as typed.
 * `commit` decides when a typed title is handed over: "change" on each key (the Add new staff form), "blur" when the
 * box is left or Enter is pressed (a saved row, so each key press isn't a database write).
 */
function RoleSelect({ value, onChange, disabled, label, commit = "blur" }: { value: string; onChange: (v: string) => void; disabled?: boolean; label: string; commit?: "change" | "blur" }) {
  const custom = !!value && !isListedTitle(value);
  const other = custom || value === "OTHER";
  const [draft, setDraft] = useState(custom ? value : "");
  useEffect(() => { setDraft((d) => (custom ? (cleanCustomTitle(d) === value ? d : value) : value === "OTHER" ? d : "")); }, [value, custom]);
  const typed = (t: string) => cleanCustomTitle(t) || "OTHER";
  const hand = (t: string) => { const v = typed(t); if (v !== value) onChange(v); };
  return (
    <span className="title-pick">
      <select value={other ? "OTHER" : value} disabled={disabled} aria-label={label} onChange={(e) => onChange(e.target.value)}>
        {!value && <option value="">Choose a job title…</option>}
        {STAFF_ROLES.map((r) => <option key={r.key} value={r.key}>{r.key === "OTHER" ? "Other (type a title)" : r.label}</option>)}
      </select>
      {other && (
        <input
          value={draft} disabled={disabled} maxLength={CUSTOM_TITLE_MAX} placeholder="Type their job title, e.g. Medical physicist" aria-label={`${label} (typed)`}
          onChange={(e) => { setDraft(e.target.value); if (commit === "change") onChange(typed(e.target.value)); }}
          onBlur={() => commit === "blur" && hand(draft)}
          onKeyDown={(e) => { if (e.key === "Enter" && commit === "blur") { e.preventDefault(); hand(draft); (e.target as HTMLInputElement).blur(); } }}
        />
      )}
    </span>
  );
}

export function StaffAdmin() {
  const { driver, user } = useApp();
  const [rows, setRows] = useState<Member[] | null>(null);
  useEffect(() => driver.listenStaff((r) => setRows(r.map(toMember)), () => setRows([]), true), [driver]);

  if (!user.admin) {
    return (
      <>
        <h1>Staff &amp; roles</h1>
        <Card><Empty>Only an Admin can manage staff. Please ask the department's Admin to add a colleague or change a job title.</Empty></Card>
      </>
    );
  }

  const all = [...(rows ?? [])].sort((a, b) => a.name.localeCompare(b.name));
  const active = all.filter((m) => m.role === "STAFF");
  const former = all.filter((m) => m.role === "FORMER_STAFF");
  const noTitle = active.filter((m) => !m.staffRole).length;

  return (
    <>
      <h1>Staff &amp; roles</h1>
      <AddStaff />
      <Section title="Staff" count={active.length}>
        <Card>
          {rows === null ? <Muted>Loading…</Muted> : active.length === 0 ? <Empty>No staff yet.</Empty> : (
            <table className="table">
              <thead><tr><th>Name</th><th>Email</th><th>Job title</th><th>Admin</th><th /></tr></thead>
              <tbody>{active.map((m) => <StaffRow key={m.uid} m={m} />)}</tbody>
            </table>
          )}
          {noTitle > 0 && <Muted>{noTitle} {noTitle > 1 ? "people have" : "person has"} no job title yet. Pick one so colleagues can see who is who.</Muted>}
          <Muted>
            Admins can manage staff, see the access log and archive old reports. Everyone else on the staff keeps every
            other ability they have today. You can't remove your own admin rights or access, so the department always has an Admin.
            If a colleague forgot their password, press Reset password to email them a link to choose a new one.
            Not in the job title list? Choose Other and type the title (also for Admins). Made an entry with a wrong email? Press Delete entry; it shows only for someone who has never signed in.
          </Muted>
        </Card>
      </Section>
      {former.length > 0 && (
        <Section title="Access removed" count={former.length}>
          <Card>
            <table className="table">
              <tbody>{former.map((m) => <FormerRow key={m.uid} m={m} />)}</tbody>
            </table>
          </Card>
        </Section>
      )}
    </>
  );
}

function StaffRow({ m }: { m: Member }) {
  const { staff, run, busy, user } = useApp();
  const me = m.uid === user.uid;
  return (
    <tr>
      <td><b>{m.name || m.email}</b>{me && <> <span className="chip">You</span></>}</td>
      <td>{m.email}</td>
      <td>
        <RoleSelect
          value={m.staffRole} disabled={busy} label={`Job title of ${m.name}`}
          onChange={(v) => run(() => staff.changeStaff(m, { staffRole: v }, `job title ${staffRoleLabel(v)}`), `${m.name} is now ${staffRoleLabel(v)}.`)}
        />
      </td>
      <td>
        <label className="switch" title={me ? "You can't remove your own admin rights" : "Can manage staff and see the access log"}>
          <input
            type="checkbox" checked={m.admin} disabled={busy || me}
            onChange={async (e) => {
              const on = e.target.checked;
              if (on && !(await ask({ title: `Make ${m.name} an Admin?`, text: "They can then manage staff and see the access log.", ok: "Make Admin" }))) return;
              run(() => staff.changeStaff(m, { admin: on }, on ? "admin rights given" : "admin rights removed"), on ? `${m.name} is now an Admin.` : `${m.name} is no longer an Admin.`);
            }}
          />
          <span>{m.admin ? "Admin" : "No"}</span>
        </label>
      </td>
      <td className="actions">
        {m.email && (
          <button
            className="btn-text" disabled={busy} title="Emails them a link to choose a new password"
            onClick={() => ask({
              title: `Send ${m.name} a password reset email?`,
              text: `We'll email ${m.email} a link to choose a new password. Their current password keeps working until they use the link. If it doesn't arrive, ask them to check spam.`,
              ok: "Send reset email",
            }).then((y) => y && run(() => staff.resetStaffPassword(m), `Password reset email sent to ${m.email}.`))}
          >
            Reset password
          </button>
        )}
        {!me && (
          <button
            className="btn-text" disabled={busy}
            onClick={() => ask({ title: `Remove ${m.name}'s access?`, text: "They are signed out and can't see patients. You can restore it later.", ok: "Remove access", danger: true }).then((y) => y &&
              run(() => staff.changeStaff(m, { role: "FORMER_STAFF" }, "staff access removed"), `${m.name}'s staff access was removed.`))}
          >
            Remove access
          </button>
        )}
        <DeleteEntry m={m} />
      </td>
    </tr>
  );
}

function FormerRow({ m }: { m: Member }) {
  const { staff, run, busy } = useApp();
  return (
    <tr>
      <td><b>{m.name || m.email}</b></td>
      <td>{m.email}</td>
      <td>{staffRoleLabel(m.staffRole)}</td>
      <td><Muted>{m.updatedBy ? `Removed by ${m.updatedBy}` : ""}</Muted></td>
      <td className="actions">
        <button className="btn-outline" disabled={busy} onClick={() => run(() => staff.changeStaff(m, { role: "STAFF" }, "staff access restored"), `${m.name} has staff access again.`)}>Restore access</button>
        <DeleteEntry m={m} />
      </td>
    </tr>
  );
}

/**
 * Delete a staff entry made by mistake (usually a wrong email). Shown only when it is allowed: never signed in, not an
 * Admin, not yourself (staffDeleteBlock; the database rules check the same).
 */
function DeleteEntry({ m }: { m: Member }) {
  const { staff, run, busy, user } = useApp();
  if (staffDeleteBlock(m, user.uid)) return null;
  return (
    <button
      className="btn-text danger-text" disabled={busy} title="For an entry made by mistake, e.g. a wrong email. They have never signed in."
      onClick={() => ask({
        title: `Delete ${m.name || m.email}?`,
        text: `${m.email} has never signed in. The entry is removed from every staff list for good. To add this colleague again, use Add new staff with the right email.`,
        ok: "Delete entry", danger: true,
      }).then((y) => y && run(() => staff.deleteStaff(m), `${m.name || m.email} was deleted. The unused login for ${m.email} stays in Firebase Authentication with no access; delete it there only if you need to reuse that email.`))}
    >
      Delete entry
    </button>
  );
}

/**
 * Add a new colleague in one step: name, email, job title and a starting password. This makes their login and gives
 * staff access together; they choose their own password the first time they sign in.
 */
function AddStaff() {
  const { staff, run, busy } = useApp();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [title, setTitle] = useState("");
  const [password, setPassword] = useState(() => startingPassword());
  const [show, setShow] = useState(true);
  const [inUse, setInUse] = useState("");
  const [added, setAdded] = useState(0); // starts the title picker afresh after each add
  const [tried, setTried] = useState(false);
  const [made, setMade] = useState<{ name: string; email: string; password: string; title: string } | null>(null);

  const emailOk = /^[^\s@]+@[^\s@]+$/.test(email.trim());
  const hint = password ? passwordHint(password, email) : "Please type a starting password or press Make one.";
  const ready = name.trim() && emailOk && title && !hint;

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (!ready) return;
    setTried(false);
    setInUse("");
    const f = { name: name.trim(), email: email.trim().toLowerCase(), staffRole: title, password };
    let already = false;
    const ok = await run(async () => {
      try { await staff.createStaff(f); } catch (err) {
        if (String((err as { code?: string }).code ?? "").includes("email-already-in-use")) { already = true; return; }
        throw err;
      }
    }, undefined);
    if (already) { setInUse(f.email); return; }
    if (ok) {
      setMade({ ...f, title: staffRoleLabel(title) });
      setName(""); setEmail(""); setTitle(""); setPassword(startingPassword()); setShow(true); setAdded((n) => n + 1);
    }
  };

  return (
    <Section title="Add new staff">
      <Card>
        <form onSubmit={add}>
          <div className="form-grid">
            <label className="field"><span>Full name</span>
              <input className={tried && !name.trim() ? "missing" : undefined} value={name} onChange={(e) => { setName(typedName(e)); setMade(null); }} placeholder="e.g. Arun Kumar" autoComplete="off" />
            </label>
            <label className="field"><span>Email (they sign in with this)</span>
              <input className={tried && !emailOk ? "missing" : undefined} type="email" value={email} onChange={(e) => { setEmail(e.target.value); setInUse(""); setMade(null); }} placeholder="name@example.com" autoComplete="off" spellCheck={false} />
            </label>
            <label className="field"><span>Job title</span>
              <RoleSelect key={added} value={title} onChange={setTitle} label="Job title" commit="change" />
            </label>
            <label className="field"><span>Starting password</span>
              <span className="pw">
                <input className={tried && !!hint ? "missing" : undefined} type={show ? "text" : "password"} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" spellCheck={false} aria-label="Starting password" />
                <button type="button" className="btn-text" onClick={() => setShow(!show)} aria-pressed={show}>{show ? "Hide" : "Show"}</button>
              </span>
            </label>
          </div>
          {password && hint && <div className="notice">{hint}</div>}
          {tried && !ready && (
            <p className="bad-text" role="alert">
              {!name.trim() || !emailOk || hint ? "Please fill in the boxes marked in red." : ""}{!title ? " Please choose a job title." : ""}
            </p>
          )}
          <div className="row">
            <button type="submit" disabled={busy}>{busy ? "Adding…" : "Add staff member"}</button>
            <button type="button" className="btn-outline" onClick={() => { setPassword(startingPassword()); setShow(true); }}>Make a new password</button>
          </div>
          <Muted>
            This makes their login and gives staff access in one step. Give them the email and starting password in person.
            The first time they sign in (this dashboard or the Staff app) they must choose their own password.
          </Muted>
        </form>
        {made && (
          <div className="handover" role="status">
            <b>{made.name} is added as {made.title}.</b>
            <div>Email: <code>{made.email}</code></div>
            <div>Starting password: <code>{made.password}</code></div>
            <Muted>Write these down for them now; the password isn't shown again. They sign in at this dashboard or in the NMConnect Staff app.</Muted>
            <div className="row">
              <button type="button" className="btn-outline" onClick={() => navigator.clipboard?.writeText(`NMConnect staff sign-in\nEmail: ${made.email}\nStarting password: ${made.password}\nYou will be asked to choose your own password when you first sign in.`)}>Copy</button>
              <button type="button" className="btn-text" onClick={() => setMade(null)}>Done</button>
            </div>
          </div>
        )}
        {inUse && (
          <div className="notice">
            <b>{inUse}</b> is already in use by another NMConnect account, so it can't be used for a staff login.
            Please use a different work email for this colleague.
          </div>
        )}
      </Card>
    </Section>
  );
}
