import { useEffect, useState } from "react";
import type { Row } from "../backend";
import { useApp } from "../data";
import { STAFF_ROLES, staffRoleLabel } from "../staffRoles";
import { Card, Empty, Muted, Section } from "../ui";
import { passwordHint, startingPassword } from "../password";

/*
 * Staff & roles (Admin only). Adds a new colleague (login + staff access in one step, with a starting password they
 * change at first sign-in), lists everyone with a staff login, sets their job title and admin rights, gives an
 * existing NMConnect account staff access by email, and removes or restores access. The database rules allow these
 * changes only for an Admin (users/{uid}.admin == true), so this page is a convenience, not the lock.
 */

interface Member { uid: string; name: string; email: string; role: string; staffRole: string; admin: boolean; updatedBy: string; updatedAt: number }
const toMember = (r: Row): Member => ({
  uid: String(r.uid ?? r.id), name: String(r.name ?? ""), email: String(r.email ?? ""), role: String(r.role ?? ""),
  staffRole: String(r.staffRole ?? ""), admin: r.admin === true, updatedBy: String(r.staffUpdatedBy ?? ""), updatedAt: Number(r.staffUpdatedAt ?? 0),
});

function RoleSelect({ value, onChange, disabled, label }: { value: string; onChange: (v: string) => void; disabled?: boolean; label: string }) {
  const known = STAFF_ROLES.some((r) => r.key === value);
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled} aria-label={label}>
      {!value && <option value="">Choose a job title…</option>}
      {!known && value && <option value={value}>{staffRoleLabel(value)}</option>}
      {STAFF_ROLES.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}
    </select>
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
            onChange={(e) => {
              const on = e.target.checked;
              if (on && !confirm(`Give ${m.name} admin rights? They will be able to manage staff and see the access log.`)) return;
              run(() => staff.changeStaff(m, { admin: on }, on ? "admin rights given" : "admin rights removed"), on ? `${m.name} is now an Admin.` : `${m.name} is no longer an Admin.`);
            }}
          />
          <span>{m.admin ? "Admin" : "No"}</span>
        </label>
      </td>
      <td className="actions">
        {!me && (
          <button
            className="btn-text" disabled={busy}
            onClick={() => confirm(`Remove ${m.name}'s staff access? They will be signed out and can no longer see patients. You can restore it later.`) &&
              run(() => staff.changeStaff(m, { role: "FORMER_STAFF" }, "staff access removed"), `${m.name}'s staff access was removed.`)}
          >
            Remove access
          </button>
        )}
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
      </td>
    </tr>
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
  const [exists, setExists] = useState<{ email: string; title: string } | null>(null);
  const [made, setMade] = useState<{ name: string; email: string; password: string; title: string } | null>(null);

  const emailOk = /^[^\s@]+@[^\s@]+$/.test(email.trim());
  const hint = password ? passwordHint(password, email) : "Please type a starting password or press Make one.";
  const ready = name.trim() && emailOk && title && !hint;

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ready) return;
    setExists(null);
    const f = { name: name.trim(), email: email.trim().toLowerCase(), staffRole: title, password };
    let already = false;
    const ok = await run(async () => {
      try { await staff.createStaff(f); } catch (err) {
        if (String((err as { code?: string }).code ?? "").includes("email-already-in-use")) { already = true; return; }
        throw err;
      }
    }, undefined);
    if (already) { setExists({ email: f.email, title: f.staffRole }); return; }
    if (ok) {
      setMade({ ...f, title: staffRoleLabel(title) });
      setName(""); setEmail(""); setTitle(""); setPassword(startingPassword()); setShow(true);
    }
  };

  return (
    <Section title="Add new staff">
      <Card>
        <form onSubmit={add}>
          <div className="form-grid">
            <label className="field"><span>Full name</span>
              <input value={name} onChange={(e) => { setName(e.target.value); setMade(null); }} placeholder="e.g. Arun Kumar" autoComplete="off" />
            </label>
            <label className="field"><span>Email (they sign in with this)</span>
              <input type="email" value={email} onChange={(e) => { setEmail(e.target.value); setExists(null); setMade(null); }} placeholder="name@example.com" autoComplete="off" spellCheck={false} />
            </label>
            <label className="field"><span>Job title</span>
              <RoleSelect value={title} onChange={setTitle} label="Job title" />
            </label>
            <label className="field"><span>Starting password</span>
              <span className="pw">
                <input type={show ? "text" : "password"} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" spellCheck={false} aria-label="Starting password" />
                <button type="button" className="btn-text" onClick={() => setShow(!show)} aria-pressed={show}>{show ? "Hide" : "Show"}</button>
              </span>
            </label>
          </div>
          {password && hint && <div className="notice">{hint}</div>}
          <div className="row">
            <button type="submit" disabled={busy || !ready}>{busy ? "Adding…" : "Add staff member"}</button>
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
        {exists && (
          <div className="notice">
            <b>{exists.email}</b> already has an NMConnect login (perhaps they signed up as a patient). Their password stays theirs:
            give them staff access below instead.
          </div>
        )}
        <ExistingAccount preset={exists} />
      </Card>
    </Section>
  );
}

/** Gives staff access to an account that already exists (for example someone who signed up in the patient app). */
function ExistingAccount({ preset }: { preset: { email: string; title: string } | null }) {
  const { driver, staff, run, busy } = useApp();
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [found, setFound] = useState<Member | null | "none">(null);
  const [title, setTitle] = useState("");
  const [looking, setLooking] = useState(false);

  const lookUp = async (value: string, fallbackTitle = "") => {
    if (!value.trim()) return;
    setLooking(true);
    try {
      const r = await driver.findUserByEmail(value);
      setFound(r ? toMember(r) : "none");
      setTitle(r ? String(r.staffRole || fallbackTitle) : "");
    } catch { setFound("none"); } finally { setLooking(false); }
  };
  useEffect(() => {
    if (preset) { setOpen(true); setEmail(preset.email); lookUp(preset.email, preset.title); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preset]);

  if (!open) {
    return <div className="row"><button type="button" className="btn-text" onClick={() => setOpen(true)}>They already have an NMConnect login? Give it staff access</button></div>;
  }
  return (
    <div style={{ marginTop: 14 }}>
      <b>Give staff access to an existing login</b>
      <form className="row" onSubmit={(e) => { e.preventDefault(); lookUp(email); }}>
        <input type="email" placeholder="Their email" value={email} onChange={(e) => { setEmail(e.target.value); setFound(null); }} style={{ flex: 1 }} aria-label="Email of existing login" />
        <button type="submit" className="btn-outline" disabled={looking || !email.trim()}>{looking ? "Looking…" : "Find"}</button>
      </form>
      {found === "none" && <Empty>No login with that email. Use the Add staff member form above instead.</Empty>}
      {found && found !== "none" && (
        found.role === "STAFF" ? (
          <Muted>{found.name || found.email} is already on the staff{found.staffRole ? ` (${staffRoleLabel(found.staffRole)})` : ""}. Change the job title in the list below.</Muted>
        ) : (
          <div className="row">
            <span><b>{found.name || found.email}</b> <Muted>{found.email}{found.role === "FORMER_STAFF" ? " · staff access removed earlier" : " · patient account"}</Muted></span>
            <RoleSelect value={title} onChange={setTitle} label="Job title" />
            <button
              disabled={busy || !title}
              onClick={async () => {
                const ok = await run(() => staff.changeStaff(found, { role: "STAFF", staffRole: title }, `staff access given as ${staffRoleLabel(title)}`),
                  `${found.name || found.email} is now on the staff as ${staffRoleLabel(title)}. They sign in with their own password.`);
                if (ok) { setEmail(""); setFound(null); setTitle(""); }
              }}
            >
              Give staff access
            </button>
          </div>
        )
      )}
    </div>
  );
}
