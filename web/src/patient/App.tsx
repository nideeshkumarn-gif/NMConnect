import { ReactNode, useCallback, useEffect, useRef, useState } from "react";
import type { UserProfile } from "../model";
import type { PatientDriver } from "./driver";
import { isIos, isStandalone } from "./files";
import { back, go, tab, useRoute } from "./router";
import { AuthScreen } from "./screens/Auth";
import { ConsultChat, ConsultsScreen, NewConsultScreen } from "./screens/Consult";
import { HomeScreen } from "./screens/Home";
import { EnquiriesScreen, EnquiryChat } from "./screens/Desk";
import {
  AppearanceScreen, AppLockScreen, ContactScreen, DoctorsScreen, DocumentsScreen, FamilyScreen, MoreScreen, NotificationsScreen, PersonScreen,
  PrepScreen, RemindersScreen, SafetyScreen,
} from "./screens/More";
import { PrivacyGate, PrivacyScreen } from "./screens/Privacy";
import { CloseAccountScreen } from "./screens/Account";
import { ReportsScreen } from "./screens/Reports";
import { TherapyScreen } from "./screens/Therapy";
import { BookScreen, ChangeScreen, VisitsScreen } from "./screens/Visits";
import { DataProvider, useApp } from "./store";
import { Card, CareIllustration, Icon, Muted, Title } from "./ui";
import { applyUpdate, useUpdateReady } from "./update";
import { LockScreen, markUnlocked, useAppLock } from "./lock";

const TABS = [
  ["home", "Home", "home"],
  ["visits", "Visits", "visits"],
  ["reports", "Reports", "reports"],
  ["more", "More", "more"],
] as const;

const TITLES: Record<string, string> = {
  home: "NMConnect", visits: "Your visits", reports: "Your reports", more: "More for you", book: "Book a visit", change: "Change your visit",
  otherdoctor: "See another doctor", therapy: "Your therapy", documents: "Send us documents", doctors: "Our doctors", prep: "Getting ready",
  safety: "Staying safe after", contact: "Reach us", notifications: "Messages for you", appearance: "Appearance", lock: "App lock", family: "Patients on this account",
  person: "Patient details", consults: "Teleconsultation", newconsult: "Ask a doctor", consult: "Teleconsultation", reminders: "Reminders on iPhone", privacy: "Your privacy", closeaccount: "Delete my app account",
  ask: "Ask us a question", enquiry: "Your question",
};

export function App({ driver }: { driver: PatientDriver }) {
  const [user, setUser] = useState<UserProfile | null | undefined>(undefined);
  const [toastText, setToastText] = useState("");
  const timer = useRef<number>(0);
  const toast = useCallback((t: string) => {
    setToastText(t);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setToastText(""), 4200);
  }, []);
  useEffect(() => driver.onAuth((u) => setUser(u)), [driver]);
  // Tells staff this patient uses the iPhone (web) app, which can't alert them like the Android app: the
  // Reports page then asks staff to call when a report is ready. Once per start; a failed write is harmless.
  const uid = user?.uid;
  useEffect(() => {
    if (uid) void driver.update("users", uid, { appUsed: isIos() ? "IPHONE" : "WEB", appUsedAt: Date.now() }).catch(() => undefined);
  }, [driver, uid]);
  const lock = useAppLock(user?.uid);

  const toastEl = toastText && <div className="toast" role="status" onClick={() => setToastText("")}>{toastText}</div>;
  if (user === undefined) return <Splash />;
  if (!user) return <><div className="auth-update"><UpdateCard /></div><AuthScreen driver={driver} onSignedIn={(u) => { markUnlocked(u.uid); tab("home"); setUser(u); }} />{toastEl}</>;
  if (lock.locked) return <LockScreen uid={user.uid} onUnlock={lock.unlock} onForgot={() => void driver.signOut()} />;
  return (
    <DataProvider driver={driver} user={user} toast={toast}>
      <Shell />
      <PrivacyGate />
      {toastEl}
    </DataProvider>
  );
}

function Splash() {
  return <div className="splash"><CareIllustration size={110} /></div>;
}

function Shell() {
  const route = useRoute();
  const [page, arg] = route;
  const { notifications, driver } = useApp();
  const unread = notifications.filter((n) => !n.read && n.userId).length;
  const isTab = TABS.some(([p]) => p === page);

  // The number on the Home Screen icon (iPhone 16.4+ when added to the Home Screen).
  useEffect(() => {
    const nav = navigator as Navigator & { setAppBadge?: (n: number) => Promise<void>; clearAppBadge?: () => Promise<void> };
    if (unread > 0) nav.setAppBadge?.(unread).catch(() => undefined);
    else nav.clearAppBadge?.().catch(() => undefined);
  }, [unread]);

  let screen: ReactNode;
  switch (page) {
    case "home": screen = <HomeScreen />; break;
    case "visits": screen = <VisitsScreen />; break;
    case "reports": screen = <ReportsScreen />; break;
    case "more": screen = <MoreScreen />; break;
    case "book": screen = <BookScreen key={arg ?? ""} typeArg={arg} />; break;
    case "change": screen = <ChangeScreen key={arg} id={arg ?? ""} />; break;
    case "otherdoctor": screen = <ChangeScreen key={"d" + arg} id={arg ?? ""} initial="CHANGE_DOCTOR" />; break;
    case "consults": screen = <ConsultsScreen />; break;
    case "newconsult": screen = <NewConsultScreen />; break;
    case "consult": screen = <ConsultChat key={arg} id={arg ?? ""} />; break;
    case "therapy": screen = <TherapyScreen />; break;
    case "documents": screen = <DocumentsScreen key={arg ?? ""} kindArg={arg} />; break;
    case "doctors": screen = <DoctorsScreen />; break;
    case "prep": screen = <PrepScreen key={arg ?? ""} typeArg={arg} />; break;
    case "safety": screen = <SafetyScreen />; break;
    case "contact": screen = <ContactScreen />; break;
    case "notifications": screen = <NotificationsScreen />; break;
    case "appearance": screen = <AppearanceScreen />; break;
    case "lock": screen = <AppLockScreen />; break;
    case "reminders": screen = <RemindersScreen />; break;
    case "privacy": screen = <PrivacyScreen />; break;
    case "closeaccount": screen = <CloseAccountScreen />; break;
    case "family": screen = <FamilyScreen />; break;
    case "person": screen = <PersonScreen key={arg} id={arg ?? "new"} />; break;
    case "ask": screen = <EnquiriesScreen />; break;
    case "enquiry": screen = <EnquiryChat key={arg} id={arg ?? ""} />; break;
    default: screen = <HomeScreen />;
  }

  return (
    <div className={`app ${page === "consult" || page === "enquiry" ? "app-chat" : ""}`}>
      <header className="topbar">
        {isTab ? <span className="topbar-spacer" /> : (
          <button className="icon-btn" aria-label="Back" onClick={() => back()}><Icon name="back" /></button>
        )}
        <h1 className="topbar-title">{(page === "book" && arg === "SCAN" ? "Scan request" : page === "book" && arg === "OPD_CONSULT" ? "See a doctor (OPD)" : TITLES[page]) ?? "NMConnect"}</h1>
        <button className="icon-btn bell" aria-label={`Messages${unread ? `, ${unread} new` : ""}`} onClick={() => go("notifications")}>
          <Icon name="bell" />
          {unread > 0 && <span className="badge">{unread > 9 ? "9+" : unread}</span>}
        </button>
      </header>
      {driver.isDemo && page === "home" && <div className="demo-strip">Demo mode: sample data, nothing is saved.</div>}
      {page === "home" && <InstallHint />}
      <main className="content">{page !== "consult" && <UpdateCard />}{screen}</main>
      {page !== "consult" && (
        <nav className="tabbar" aria-label="Main">
          {TABS.map(([p, label, icon]) => (
            <button key={p} className={page === p ? "on" : ""} aria-current={page === p ? "page" : undefined} onClick={() => tab(p)}>
              <Icon name={icon} />
              <span>{label}</span>
            </button>
          ))}
        </nav>
      )}
    </div>
  );
}

/** Like the Android app's update banner: a new version is live, one tap loads it. You stay signed in. */
export function UpdateCard() {
  const ready = useUpdateReady();
  const [later, setLater] = useState(false);
  const [busy, setBusy] = useState(false);
  if (!ready || later) return null;
  return (
    <Card highlight className="update-card">
      <Title>A new version of NMConnect is ready</Title>
      <Muted>It has small improvements and takes just a moment. You'll stay signed in.</Muted>
      <div className="row">
        <button className="btn" disabled={busy} onClick={() => { setBusy(true); void applyUpdate(); }}>{busy ? "Updating…" : "Update now"}</button>
        <button className="btn-text" onClick={() => setLater(true)}>Later</button>
      </div>
    </Card>
  );
}

/** A gentle, dismissible hint on iPhone Safari: add NMConnect to the Home Screen. */
function InstallHint() {
  const [hidden, setHidden] = useState(() => localStorage.getItem("nmp.installHint") === "off");
  if (hidden || !isIos() || isStandalone()) return null;
  return (
    <div className="install">
      <span>Tip: tap <b>Share</b> then <b>Add to Home Screen</b> to keep NMConnect one tap away.</span>
      <button className="btn-text" onClick={() => go("reminders")}>How</button>
      <button className="icon-btn" aria-label="Hide tip" onClick={() => { localStorage.setItem("nmp.installHint", "off"); setHidden(true); }}><Icon name="close" size={18} /></button>
    </div>
  );
}
