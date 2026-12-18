import { FirstPassword } from "./pages/ChangePassword";
import { APP_VERSION } from "./version";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Driver } from "./backend";
import { Staff } from "./backend";
import { AppCtx, useApp, useCollection, useMyConsults } from "./data";
import type { UserProfile } from "./model";
import { isScan, isUnplanned } from "./model";
import { DayList } from "./pages/DayList";
import { Documents } from "./pages/Documents";
import { Manage } from "./pages/Manage";
import { Patients } from "./pages/Patients";
import { FollowUps, useFollowUpsDue } from "./pages/FollowUps";
import { Home } from "./pages/Home";
import { Planning } from "./pages/Planning";
import { Reports } from "./pages/Reports";
import { Statistics } from "./pages/Statistics";
import { Storage } from "./pages/Storage";
import { StaffAdmin } from "./pages/StaffAdmin";
import { staffRoleLabel } from "./staffRoles";
import { Teleconsult, awaitingReply } from "./pages/Teleconsult";
import { Therapy } from "./pages/Therapy";
import { Requests } from "./pages/Requests";
import { PatientDesk, useDeskBadge } from "./pages/PatientDesk";
import { ShareAppButton, TeamBoard, useTeamBadge } from "./pages/Team";
import { Icon } from "./theme";
import { AskHost } from "./ui";

/** Menu order is grouped by kind of work: the scan day (plan, report, follow up, treat), then what patients ask of us,
 * then the patient list and records, then the department's own admin. Home uses the same order. A gap separates the groups. */
const PAGES = {
  home: { label: "Home", Page: Home },
  today: { label: "Day list", Page: DayList },
  planning: { label: "Scan planning", Page: Planning },
  reports: { label: "Reports", Page: Reports },
  followups: { label: "Follow-ups", Page: FollowUps },
  therapy: { label: "Therapy planning", Page: Therapy },
  requests: { label: "OPD & requests", Page: Requests },
  teleconsult: { label: "Teleconsult", Page: Teleconsult },
  desk: { label: "Patient questions", Page: PatientDesk },
  documents: { label: "Documents", Page: Documents },
  patients: { label: "Patients", Page: Patients },
  stats: { label: "Statistics", Page: Statistics },
  team: { label: "Team board", Page: TeamBoard },
  storage: { label: "Storage & archive", Page: Storage },
  staff: { label: "Staff & roles", Page: StaffAdmin },
  manage: { label: "Settings", Page: Manage },
} as const;
type PageKey = keyof typeof PAGES;
/** The first page of each group after the first, so the menu can show a small gap before it. */
const GROUP_STARTS = new Set<PageKey>(["requests", "patients", "storage"]);

/** Signs out after this long without mouse, keyboard or touch use, for shared hospital computers. */
const IDLE_MS = 15 * 60 * 1000;
const IDLE_FLAG = "nm.idleSignedOut";

function pageFromHash(): PageKey {
  const h = location.hash.replace("#", "");
  return h in PAGES ? (h as PageKey) : "home";
}

export function App({ driver }: { driver: Driver }) {
  const [user, setUser] = useState<UserProfile | null | undefined>(undefined);
  useEffect(() => driver.onAuth(setUser), [driver]);

  if (user === undefined) return <div className="splash">Loading…</div>;
  if (!user) return <Login driver={driver} />;
  if (user.mustChangePassword) return <FirstPassword driver={driver} name={user.name} email={user.email} />;
  return <Shell driver={driver} user={user} />;
}

function Logo() {
  return (
    <div className="logo">
      <span className="logo-mark" aria-hidden>
        <svg viewBox="0 0 24 24"><path d="M12 21s-8-4.9-8-10.3A4.3 4.3 0 0 1 12 8.5a4.3 4.3 0 0 1 8 2.2C20 16.1 12 21 12 21z" /></svg>
      </span>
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
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState(() => {
    const idle = sessionStorage.getItem(IDLE_FLAG) === "1";
    sessionStorage.removeItem(IDLE_FLAG);
    return idle ? "You were signed out after 15 minutes without use, to keep patients' details safe. Please sign in again." : "";
  });
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    // Read the boxes themselves too: a browser's saved-login suggestion can fill them without React noticing.
    const form = new FormData(e.currentTarget);
    const em = String(form.get("email") ?? email).trim() || email.trim();
    const pw = String(form.get("password") ?? password) || password;
    setBusy(true); setError(""); setInfo("");
    try { await driver.signIn(em, pw); } catch (err) { setError(friendly(err)); } finally { setBusy(false); }
  };

  return (
    <div className="login-wrap">
      <form className="login" onSubmit={submit} method="post" action="#" autoComplete="on">
        <Logo />
        <h1>Welcome back</h1>
        {driver.isDemo && <div className="notice">Demo: <b>staff@demo</b>, any password.</div>}
        <label className="field"><span>Email</span>
          <input type="email" id="email" name="email" autoComplete="username email" inputMode="email" autoCapitalize="none" spellCheck={false}
            value={email} onChange={(e) => setEmail(e.target.value)} onInput={(e) => setEmail((e.target as HTMLInputElement).value)} required />
        </label>
        <label className="field"><span>Password</span>
          <span className="pw">
            <input type={showPw ? "text" : "password"} id="password" name="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required={!driver.isDemo} />
            <button type="button" className="btn-text" onClick={() => setShowPw(!showPw)} aria-pressed={showPw}>{showPw ? "Hide" : "Show"}</button>
          </span>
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
  if (code.includes("invalid-email")) return "That email doesn't look right. Please check it.";
  if (code.includes("weak-password")) return "That password is too short. Please use at least 8 characters.";
  if (code.includes("permission-denied")) return "You don't have permission to do that. Is this account set up as staff?";
  return (err as Error).message || "Something went wrong.";
}

function Shell({ driver, user }: { driver: Driver; user: UserProfile }) {
  const [page, setPage] = useState<PageKey>(pageFromHash);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ text: string; error?: boolean } | null>(null);
  // The left menu can be folded to icons to give wide tables more room; remembered on this computer.
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem("nm.menuCollapsed") === "1");
  const toggleMenu = () => setCollapsed((c) => { localStorage.setItem("nm.menuCollapsed", c ? "0" : "1"); return !c; });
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

  // Idle sign-out. Checks the clock rather than trusting one long timer, so a computer that slept or a tab that
  // sat in the background is signed out the moment it is looked at again, before any patient details show.
  useEffect(() => {
    let last = Date.now();
    const check = () => {
      if (Date.now() - last < IDLE_MS) return;
      sessionStorage.setItem(IDLE_FLAG, "1");
      driver.signOut();
    };
    const active = () => { check(); last = Date.now(); };
    const events = ["mousemove", "keydown", "mousedown", "touchstart", "wheel", "scroll"];
    events.forEach((e) => window.addEventListener(e, active, { passive: true, capture: true }));
    document.addEventListener("visibilitychange", check);
    window.addEventListener("focus", check);
    const tick = setInterval(check, 20_000);
    return () => {
      clearInterval(tick);
      events.forEach((e) => window.removeEventListener(e, active, { capture: true }));
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("focus", check);
    };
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
      <AskHost />
      <div className={`shell ${collapsed ? "collapsed" : ""}`}>
        <aside className="side">
          <div className="side-top">
            <Logo />
            <button
              type="button" className="btn-text side-toggle" onClick={toggleMenu}
              aria-label={collapsed ? "Show the menu" : "Hide the menu"} title={collapsed ? "Show the menu" : "Hide the menu"}
            >
              {collapsed ? "»" : "«"}
            </button>
          </div>
          <Nav page={page} />
          <div className="side-foot">
            <div className="who"><b>{user.name || user.email}</b>{(user.staffRole || user.admin) && <small>{[staffRoleLabel(user.staffRole), user.admin ? "Admin" : ""].filter(Boolean).join(" · ")}</small>}<small>{user.email}</small></div>
            <div className="side-actions">
              <ShareAppButton />
              <button className="btn-outline" onClick={() => driver.signOut()}>Sign out</button>
            </div>
            <small className="app-version">{APP_VERSION}</small>
          </div>
        </aside>
        <main className="main">
          {driver.isDemo && <div className="notice">Demo mode: sample data, nothing is saved.</div>}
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
  const { rows: slots } = useCollection("openSlots");
  const { due } = useFollowUpsDue();
  const { rows: consults } = useMyConsults();
  const { user } = useApp();
  const team = useTeamBadge();
  const desk = useDeskBadge();
  // On short screens the menu scrolls on its own: keep the open page's item in sight.
  // A soft fade at the top or bottom edge shows that more items are hidden there.
  const navRef = useRef<HTMLElement>(null);
  const [more, setMore] = useState({ up: false, down: false });
  const checkMore = useCallback(() => {
    const n = navRef.current;
    if (!n) return;
    const up = n.scrollTop > 2;
    const down = n.scrollTop + n.clientHeight < n.scrollHeight - 2;
    setMore((m) => (m.up === up && m.down === down ? m : { up, down }));
  }, []);
  useEffect(() => {
    navRef.current?.querySelector("a.on")?.scrollIntoView({ block: "nearest" });
    checkMore();
  }, [page, checkMore]);
  useEffect(() => {
    window.addEventListener("resize", checkMore);
    return () => window.removeEventListener("resize", checkMore);
  }, [checkMore]);
  const badges: Partial<Record<PageKey, number>> = {
    planning: appts.filter((a) => isUnplanned(a) && isScan(a.type)).length + slots.filter((x) => x.status === "CLAIMED" || (x.status === "NEW" && x.dateTime > Date.now())).length,
    requests: appts.filter((a) => a.status === "REQUESTED" && a.dateTime > 0).length + reqs.filter((r) => r.status === "PENDING").length,
    documents: docs.filter((d) => !d.reviewed).length,
    followups: due.length,
    teleconsult: consults.filter((c) => awaitingReply(c, user.uid)).length,
    team,
    desk,
  };
  return (
    <nav ref={navRef} onScroll={checkMore} className={`${more.up ? "more-up" : ""} ${more.down ? "more-down" : ""}`}>
      {(Object.keys(PAGES) as PageKey[]).filter((k) => k !== "staff" || user.admin).map((k) => (
        <a key={k} href={`#${k}`} className={[k === page ? "on" : "", GROUP_STARTS.has(k) ? "group-start" : ""].filter(Boolean).join(" ") || undefined} title={PAGES[k].label} aria-current={k === page ? "page" : undefined}>
          <Icon name={k} />
          <span className="nav-label">{PAGES[k].label}</span>
          {!!badges[k] && <span className="badge">{badges[k]}</span>}
        </a>
      ))}
    </nav>
  );
}
