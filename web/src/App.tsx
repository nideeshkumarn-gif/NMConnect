import { useCallback, useEffect, useMemo, useState } from "react";
import type { Driver } from "./backend";
import { Staff } from "./backend";
import { AppCtx, useCollection } from "./data";
import type { UserProfile } from "./model";
import { DayList } from "./pages/DayList";
import { Documents } from "./pages/Documents";
import { Manage } from "./pages/Manage";
import { Patients } from "./pages/Patients";
import { Requests } from "./pages/Requests";

const PAGES = {
  today: { label: "Day list", icon: "📅", Page: DayList },
  requests: { label: "Requests", icon: "📥", Page: Requests },
  patients: { label: "Patients", icon: "👥", Page: Patients },
  documents: { label: "Documents", icon: "📄", Page: Documents },
  manage: { label: "Doctors & holidays", icon: "⚙️", Page: Manage },
} as const;
type PageKey = keyof typeof PAGES;

/** Signs out after this long without mouse or keyboard use, for shared hospital computers. */
const IDLE_MS = 30 * 60 * 1000;

function pageFromHash(): PageKey {
  const h = location.hash.replace("#", "");
  return h in PAGES ? (h as PageKey) : "today";
}

export function App({ driver }: { driver: Driver }) {
  const [user, setUser] = useState<UserProfile | null | undefined>(undefined);
  useEffect(() => driver.onAuth(setUser), [driver]);

  if (user === undefined) return <div className="splash">Loading…</div>;
  if (!user) return <Login driver={driver} />;
  return <Shell driver={driver} user={user} />;
}

function Logo() {
  return (
    <div className="logo">
      <img src="/favicon.svg" alt="" width={36} height={36} />
      <div>
        <b>NMConnect</b>
        <small>Nuclear Medicine · Staff</small>
      </div>
    </div>
  );
}

function Login({ driver }: { driver: Driver }) {
  const [email, setEmail] = useState(driver.isDemo ? "staff@demo" : "");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError(""); setInfo("");
    try { await driver.signIn(email, password); } catch (err) { setError(friendly(err)); } finally { setBusy(false); }
  };

  return (
    <div className="login-wrap">
      <form className="login" onSubmit={submit}>
        <Logo />
        <h1>Welcome back</h1>
        <p className="muted">Sign in with your department staff account.</p>
        {driver.isDemo && <div className="notice">Demo mode with sample data. Use <b>staff@demo</b> and any password. Nothing is saved.</div>}
        <label className="field"><span>Email</span>
          <input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />
        </label>
        <label className="field"><span>Password</span>
          <input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required={!driver.isDemo} />
        </label>
        {error && <div className="error">{error}</div>}
        {info && <div className="notice">{info}</div>}
        <button type="submit" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
        {!driver.isDemo && (
          <button
            type="button"
            className="btn-text"
            onClick={async () => {
              setError(""); setInfo("");
              if (!email.trim()) return setError("Type your email first, then tap Forgot password.");
              try { await driver.sendPasswordReset(email); setInfo("We've emailed you a link to set a new password."); } catch (err) { setError(friendly(err)); }
            }}
          >
            Forgot password?
          </button>
        )}
      </form>
    </div>
  );
}

function friendly(err: unknown): string {
  const code = (err as { code?: string }).code ?? "";
  if (code.includes("invalid-credential") || code.includes("wrong-password") || code.includes("user-not-found")) return "That email and password don't match. Please try again.";
  if (code.includes("too-many-requests")) return "Too many attempts. Please wait a few minutes and try again.";
  if (code.includes("network")) return "No internet connection. Please check and try again.";
  if (code.includes("permission-denied")) return "You don't have permission to do that. Is this account set up as staff?";
  return (err as Error).message || "Something went wrong.";
}

function Shell({ driver, user }: { driver: Driver; user: UserProfile }) {
  const [page, setPage] = useState<PageKey>(pageFromHash);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ text: string; error?: boolean } | null>(null);
  const staff = useMemo(() => new Staff(driver), [driver]);

  useEffect(() => {
    const onHash = () => setPage(pageFromHash());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), toast.error ? 8000 : 4000);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    let timer = setTimeout(() => driver.signOut(), IDLE_MS);
    const reset = () => { clearTimeout(timer); timer = setTimeout(() => driver.signOut(), IDLE_MS); };
    const events = ["mousemove", "keydown", "mousedown", "touchstart"];
    events.forEach((e) => window.addEventListener(e, reset, { passive: true }));
    return () => { clearTimeout(timer); events.forEach((e) => window.removeEventListener(e, reset)); };
  }, [driver]);

  const run = useCallback(async (action: () => Promise<unknown>, done?: string) => {
    setBusy(true);
    try {
      await action();
      if (done) setToast({ text: done });
      return true;
    } catch (err) {
      setToast({ text: friendly(err), error: true });
      return false;
    } finally {
      setBusy(false);
    }
  }, []);

  const { Page } = PAGES[page];
  return (
    <AppCtx.Provider value={{ driver, staff, user, run, busy }}>
      <div className="shell">
        <aside className="side">
          <Logo />
          <Nav page={page} />
          <div className="side-foot">
            <div className="who"><b>{user.name || user.email}</b><small>{user.email}</small></div>
            <button className="btn-outline" onClick={() => driver.signOut()}>Sign out</button>
          </div>
        </aside>
        <main className="main">
          {driver.isDemo && <div className="notice">Demo mode: sample data only, nothing is saved. Add the Firebase web config to use live data.</div>}
          <Page />
        </main>
        {toast && <div className={`toast ${toast.error ? "toast-err" : ""}`} role="status">{toast.text}</div>}
      </div>
    </AppCtx.Provider>
  );
}

function Nav({ page }: { page: PageKey }) {
  const { rows: appts } = useCollection("appointments");
  const { rows: reqs } = useCollection("changeRequests");
  const { rows: docs } = useCollection("documents");
  const badges: Partial<Record<PageKey, number>> = {
    requests: appts.filter((a) => a.status === "REQUESTED").length + reqs.filter((r) => r.status === "PENDING").length,
    documents: docs.filter((d) => !d.reviewed).length,
  };
  return (
    <nav>
      {(Object.keys(PAGES) as PageKey[]).map((k) => (
        <a key={k} href={`#${k}`} className={k === page ? "on" : ""}>
          <span aria-hidden>{PAGES[k].icon}</span>
          {PAGES[k].label}
          {!!badges[k] && <span className="badge">{badges[k]}</span>}
        </a>
      ))}
    </nav>
  );
}
