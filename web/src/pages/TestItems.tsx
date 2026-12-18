import { useEffect, useState } from "react";
import { useApp } from "../data";
import { Card, Empty, Muted, Section, ask } from "../ui";
import { stamp } from "../auditLog";
import { KIND_ONE, KIND_TAKES, KIND_TITLE, STORE, TEST_KINDS, toTestItems, type TestItem, type TestKind } from "../testItems";

/**
 * Admin only (Settings): removes notices, messages, questions, teleconsultations and team posts made while testing.
 * Each delete asks first and is written in the access log.
 */
export function TestItems() {
  const { user } = useApp();
  const [open, setOpen] = useState(false);
  if (!user.admin) return null;
  return (
    <Section title="Remove test items">
      <Card>
        <Muted>
          For notices, messages, questions, teleconsultations and team posts made while trying out the apps. Each one goes
          for everyone, with its replies, files and notifications, and the access log records who removed it. It can't be undone.
        </Muted>
        {open ? <TestItemLists /> : <div className="row"><button className="btn-outline" onClick={() => setOpen(true)}>Show items</button></div>}
      </Card>
    </Section>
  );
}

function TestItemLists() {
  const { driver, staff, run, busy } = useApp();
  const [kind, setKind] = useState<TestKind>("notice");
  const [rows, setRows] = useState<TestItem[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    setRows(null); setError("");
    return driver.listen(STORE[kind].col, (r) => setRows(toTestItems(kind, r)), (e) => setError(e.message));
  }, [driver, kind]);

  const remove = async (x: TestItem) => {
    const yes = await ask({
      title: `Delete this ${KIND_ONE[x.kind].toLowerCase()}?`,
      text: `"${x.title}"${x.who ? `, ${x.who}` : ""}. ${KIND_TAKES[x.kind]} This can't be undone.`,
      ok: "Delete", cancel: "Keep", danger: true,
    });
    if (yes) await run(() => staff.deleteTestItem(x), "Deleted. It is in the access log.");
  };

  return (
    <>
      <div className="seg seg-sm test-kinds" role="group" aria-label="What to remove">
        {TEST_KINDS.map((k) => <button key={k} className={k === kind ? "on" : ""} onClick={() => setKind(k)}>{KIND_TITLE[k]}</button>)}
      </div>
      {error ? (
        <Empty>{kind === "consult" ? "Teleconsultations show here once the new database rules are published." : "Couldn't load these just now."}</Empty>
      ) : rows === null ? <Muted>Loading…</Muted> : rows.length === 0 ? <Empty>Nothing here.</Empty> : (
        <table className="table dense">
          <thead><tr><th>Made</th><th>What</th><th>Who</th><th /></tr></thead>
          <tbody>
            {rows.map((x) => (
              <tr key={x.id}>
                <td className="nowrap">{x.at ? stamp(x.at) : "no date"}</td>
                <td><span className="clip" title={x.title}>{x.title || <span className="muted">(no text)</span>}</span></td>
                <td>{x.who}</td>
                <td className="actions"><button className="btn-text danger-text" disabled={busy} onClick={() => remove(x)}>Delete</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
