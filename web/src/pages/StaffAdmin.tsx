import { useEffect, useState } from "react";
import type { Row } from "../backend";
import { useApp } from "../data";
import { STAFF_ROLES, staffRoleLabel } from "../staffRoles";
import { Card, Empty, Muted, Section } from "../ui";

/*
 * Staff & roles (Admin only). Lists everyone with a staff login, sets their job title and admin rights, gives an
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

/** Gives staff access to an account that already exists (the person signed up once in the patient app). */
function AddStaff() {
  const { driver, staff, run, busy } = useApp();
  const [email, setEmail] = useState("");
  const [found, setFound] = useState<Member | null | "none">(null);
  const [title, setTitle] = useState("");
  const [looking, setLooking] = useState(false);

  const find = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setLooking(true);
    try {
      const r = await driver.findUserByEmail(email);
      setFound(r ? toMember(r) : "none");
      setTitle(r ? String(r.staffRole ?? "") : "");
    } catch { setFound("none"); } finally { setLooking(false); }
  };

  return (
    <Section title="Add a staff member">
      <Card>
        <form className="row" onSubmit={find}>
          <input type="email" placeholder="Their email, as they signed up" value={email} onChange={(e) => { setEmail(e.target.value); setFound(null); }} style={{ flex: 1 }} aria-label="Email" />
          <button type="submit" className="btn-outline" disabled={looking || !email.trim()}>{looking ? "Looking…" : "Find"}</button>
        </form>
        {found === null && (
          <Muted>
            They first make an NMConnect account once: on the patient app or the iPhone page, with their own email and password.
            Then find them here, pick a job title and give staff access. They then sign in to the staff app or this dashboard.
          </Muted>
        )}
        {found === "none" && <Empty>No account with that email yet. Ask them to sign up once in the patient app (or the iPhone page) with this email, then try again.</Empty>}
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
                    `${found.name || found.email} is now on the staff as ${staffRoleLabel(title)}.`);
                  if (ok) { setEmail(""); setFound(null); setTitle(""); }
                }}
              >
                Give staff access
              </button>
            </div>
          )
        )}
      </Card>
    </Section>
  );
}
