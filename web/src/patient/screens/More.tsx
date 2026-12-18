import { useEffect, useState } from "react";
import { callLink, showPhone } from "../../mobile";
import { DAY_NAMES, DOC_KIND_LABEL, Dates, DocKind, LocalFile, SERVICE_TYPES, ServiceType, serviceLabel } from "../../model";
import { personSummary } from "../actions";
import { isIos, isStandalone, pickFile, toLocalFile } from "../files";
import { DepartmentInfo, PrepGuide, RadiationSafety } from "../guides";
import { emptyPerson, FILL_RED_BOXES, PersonFields, usePersonForm } from "../PersonForm";
import { sexFor } from "../../names";
import { back, go } from "../router";
import { useApp } from "../store";
import { APP_VERSION } from "../../version";
import { faceIdAvailable, hasFaceId, hasPin, pinOk, removeFaceId, removePin, setPin, turnOnFaceId } from "../lock";
import { loadTheme, MODE_LABEL, Mode, PALETTES, PaletteKey, saveTheme } from "../theme";
import { Bullets, Card, Chips, Empty, Field, Icon, Muted, Row, SectionTitle, SoftIcon, Title } from "../ui";

const ENTRIES: [string, string, string, string][] = [
  ["family", "people", "Patients on this account", "Yourself, spouse, parents or children"],
  ["consults", "chat", "Teleconsultation", "Ask a doctor from home with your latest reports"],
  ["therapy", "spa", "My therapy", "Cycle dates, what to send, how you're feeling"],
  ["documents", "upload", "Send documents", "Therapy documents, follow-up reports, old scans"],
  ["doctors", "doctor", "Doctors & holidays", "OPD days, availability, department holidays"],
  ["prep", "info", "Scan preparation", "Fasting, hydration and medicines before your scan"],
  ["safety", "shield", "Radiation safety", "Precautions after a scan or therapy"],
  ["contact", "phone", "Contact & directions", "Phone, email, timings, map"],
  ["notifications", "bell", "Notifications", "Messages from the department"],
  ["reminders", "calendar", "Reminders on iPhone", "Add to Home Screen and Calendar alerts"],
  ["appearance", "palette", "Settings: appearance", "Light or dark, colour theme"],
  ["lock", "shield", "App lock", "Ask for a PIN when NMConnect opens"],
  ["privacy", "shield", "Settings: privacy", "What we keep, who sees it, your rights"],
];

export function MoreScreen() {
  const { driver, user } = useApp();
  return (
    <div className="screen">
      <div className="list">
        {ENTRIES.map(([to, icon, title, sub]) => (
          <button key={to} className="list-item" onClick={() => go(to)}>
            <SoftIcon name={icon} />
            <span className="list-text"><b>{title}</b><span>{sub}</span></span>
            <Icon name="chev" size={18} />
          </button>
        ))}
      </div>
      <Muted>Signed in as {user.email}{driver.isDemo ? " (demo)" : ""}</Muted>
      <button className="btn-outline btn-wide" onClick={() => driver.signOut()}><Icon name="logout" size={18} /> Sign out</button>
      <button className="btn-text danger-text" onClick={() => go("closeaccount")}>Delete my app account</button>
      <p className="app-version">{APP_VERSION}</p>
    </div>
  );
}

const DOC_KINDS = Object.keys(DOC_KIND_LABEL).filter((k) => k !== "CONDITION_UPDATE") as DocKind[];

export function DocumentsScreen({ kindArg }: { kindArg?: string }) {
  const { documents, act, run, busy, loaded } = useApp();
  const [kind, setKind] = useState<DocKind>(kindArg && DOC_KINDS.includes(kindArg as DocKind) ? (kindArg as DocKind) : "FOLLOW_UP_REPORT");
  const [note, setNote] = useState("");
  const upload = async (accept: string, capture = false) => {
    const f = await pickFile(accept, capture);
    if (!f) return;
    if (await run(async () => {
      const file: LocalFile = await toLocalFile(f);
      await act.uploadDocument(kind, file, note.trim());
    }, "Sent. Thank you, only our care team can see it.")) setNote("");
  };
  return (
    <div className="screen">
      <Muted>Send us PDFs or photos of your documents (up to 5 MB each; large photos are shrunk for you). Only our care team can see them.</Muted>
      <Chips options={DOC_KINDS} value={kind} label={(k) => DOC_KIND_LABEL[k]} onChange={setKind} />
      <Field label="Note (optional)"><input value={note} onChange={(e) => setNote(e.target.value)} /></Field>
      <Row>
        <button className="btn" disabled={busy} onClick={() => upload("application/pdf")}>Choose PDF</button>
        <button className="btn-outline" disabled={busy} onClick={() => upload("image/*")}>Choose photo</button>
        <button className="btn-outline" disabled={busy} onClick={() => upload("image/*", true)}>Take photo</button>
      </Row>
      {busy && <Muted>Sending… please keep this screen open.</Muted>}
      <SectionTitle>Sent</SectionTitle>
      {loaded && !documents.length && <Empty>You haven't sent anything yet.</Empty>}
      {documents.map((d) => (
        <Card key={d.id}>
          <Title>{d.fileName}</Title>
          <Muted>{DOC_KIND_LABEL[d.kind]} · {Dates.dateTime(d.uploadedAt)}</Muted>
          {d.note && <Muted>{d.note}</Muted>}
          <p className="accent-text">{d.reviewed ? "We have it, thank you" : "We'll look at it soon"}</p>
        </Card>
      ))}
    </div>
  );
}

export function DoctorsScreen() {
  const { doctors, holidays } = useApp();
  const today = ((new Date().getDay() + 6) % 7) + 1;
  const upcoming = holidays.filter((h) => h.date >= Dates.today());
  return (
    <div className="screen">
      <SectionTitle>Doctors</SectionTitle>
      {doctors.map((d) => (
        <Card key={d.id} highlight={d.availableToday && d.opdDays.includes(today)}>
          <Title>{d.name}</Title>
          <Muted>{d.designation}</Muted>
          <p>OPD: {[...d.opdDays].sort().map((x) => DAY_NAMES[x - 1]).join(", ")} · {d.hours}</p>
          <p className="accent-text">{!d.availableToday ? "Not available today" : d.opdDays.includes(today) ? "In OPD today" : "No OPD today"}</p>
          {d.note && <Muted>{d.note}</Muted>}
          {d.uid && <p>Teleconsultation: {d.teleAvailable ? `replies on ${[...d.teleDays].sort().map((x) => DAY_NAMES[x - 1]).join(", ")}` : `not right now${d.teleNote ? ` (${d.teleNote})` : ""}`}</p>}
        </Card>
      ))}
      <SectionTitle>Department holidays</SectionTitle>
      {!upcoming.length && <Empty>No upcoming holidays listed.</Empty>}
      {upcoming.map((h) => <Card key={h.id}><Title>{h.name}</Title><Muted>{Dates.date(h.date)}</Muted></Card>)}
      {DepartmentInfo.hours && <Muted>{DepartmentInfo.hours}</Muted>}
    </div>
  );
}

export function PrepScreen({ typeArg }: { typeArg?: string }) {
  const types = Object.keys(SERVICE_TYPES) as ServiceType[];
  const [type, setType] = useState<ServiceType>(typeArg && typeArg in SERVICE_TYPES ? (typeArg as ServiceType) : "PET_CT_FDG");
  return (
    <div className="screen">
      <Chips options={types} value={type} label={serviceLabel} onChange={setType} />
      <SectionTitle>{serviceLabel(type)}</SectionTitle>
      <p>{PrepGuide.whatToExpect(type)}</p>
      <Bullets items={PrepGuide.forType(type)} />
      <Muted>General guidance. Always follow the specific instructions given by your department.</Muted>
    </div>
  );
}

export function SafetyScreen() {
  return (
    <div className="screen">
      <SectionTitle>After a diagnostic scan</SectionTitle>
      <Bullets items={RadiationSafety.afterScan} />
      <SectionTitle>After radionuclide therapy</SectionTitle>
      <Bullets items={RadiationSafety.afterTherapy} />
      <Muted>Your discharge sheet has the exact precautions for your dose. Contact the department if you are unsure.</Muted>
    </div>
  );
}

export function ContactScreen() {
  return (
    <div className="screen">
      <Card>
        <Title>Ask us a question</Title>
        <Muted>Write to us here and any of our staff can reply in the app. For anything urgent, please call.</Muted>
        <button className="btn btn-wide" onClick={() => go("ask")}>Ask us a question</button>
      </Card>
      <Card>
        <Title>{DepartmentInfo.name}</Title>
        <p>{DepartmentInfo.hospital}</p>
        {DepartmentInfo.address && <Muted>{DepartmentInfo.address}</Muted>}
        {DepartmentInfo.hours && <Muted>{DepartmentInfo.hours}</Muted>}
        {DepartmentInfo.phone && <Muted>{showPhone(DepartmentInfo.phone)}</Muted>}
      </Card>
      {/* Empty values in config/department.json are hidden, so a patient is never sent to a wrong number. */}
      {DepartmentInfo.phone
        ? <a className="btn btn-wide" href={callLink(DepartmentInfo.phone)}>Call the department</a>
        : <Muted>{DepartmentInfo.phoneMissing}</Muted>}
      {DepartmentInfo.email && <a className="btn-outline btn-wide" href={`mailto:${DepartmentInfo.email}`}>Email</a>}
      <a className="btn-outline btn-wide" target="_blank" rel="noopener" href={DepartmentInfo.latLng
        ? `https://maps.apple.com/?ll=${DepartmentInfo.latLng}&q=${encodeURIComponent(DepartmentInfo.name)}`
        : `https://maps.apple.com/?q=${encodeURIComponent(DepartmentInfo.mapsQuery)}`}>Directions</a>
      <Muted>{DepartmentInfo.emergency}</Muted>
    </div>
  );
}

export function NotificationsScreen() {
  const { notifications, act, loaded } = useApp();
  // Opening the list marks your own messages as read (notices for everyone stay as they are).
  useEffect(() => {
    notifications.filter((n) => !n.read && n.userId).forEach((n) => void act.markRead(n.id));
  }, [notifications, act]);
  return (
    <div className="screen">
      {loaded && !notifications.length && <Empty>No messages yet. We'll let you know here when something changes.</Empty>}
      {notifications.map((n) => (
        <Card key={n.id} highlight={!n.read && !!n.userId}>
          <Title>{n.title}</Title>
          <p>{n.body}</p>
          <Muted>{Dates.dateTime(n.createdAt)}</Muted>
        </Card>
      ))}
    </div>
  );
}

export function AppearanceScreen() {
  const [t, setT] = useState(loadTheme);
  const update = (next: typeof t) => { setT(next); saveTheme(next); };
  return (
    <div className="screen">
      <SectionTitle>Light or dark</SectionTitle>
      <Chips options={Object.keys(MODE_LABEL) as Mode[]} value={t.mode} label={(m) => MODE_LABEL[m]} onChange={(mode) => update({ ...t, mode })} />
      <SectionTitle>Colour theme</SectionTitle>
      <div className="palettes">
        {(Object.keys(PALETTES) as PaletteKey[]).map((k) => {
          const p = PALETTES[k];
          return (
            <button key={k} className={`palette ${t.palette === k ? "on" : ""}`} aria-pressed={t.palette === k} onClick={() => update({ ...t, palette: k })}>
              <span className="swatch-pair"><i style={{ background: p.light[0] }} /><i style={{ background: p.light[2] }} /><i style={{ background: p.light[1] }} /></span>
              <span>{p.label}</span>
              {t.palette === k && <span className="tick">✓</span>}
            </button>
          );
        })}
      </div>
      <Muted>Saved on this phone. You can change it any time.</Muted>
    </div>
  );
}

export function RemindersScreen() {
  const ios = isIos();
  const installed = isStandalone();
  return (
    <div className="screen">
      <Card highlight={!installed}>
        <Title>{installed ? "NMConnect is on your Home Screen ✓" : "Put NMConnect on your Home Screen"}</Title>
        {installed
          ? <Muted>It opens like an app, keeps you signed in, and shows a badge when we have news for you.</Muted>
          : ios
            ? <Bullets items={["In Safari, tap the Share button (the square with an arrow).", "Scroll down and tap “Add to Home Screen”.", "Tap “Add”. Open NMConnect from the new icon from now on."]} />
            : <Muted>In your browser menu, choose “Add to Home Screen” or “Install app”.</Muted>}
      </Card>
      <SectionTitle>Reminders for your visits</SectionTitle>
      <Card>
        <Title>Add each visit to your Calendar</Title>
        <Muted>On a confirmed visit, tap “Add to Calendar”. Your iPhone will remind you the day before and two hours before, even when NMConnect is closed and without internet.</Muted>
        <button className="btn-outline" onClick={() => go("visits")}>Go to my visits</button>
      </Card>
      <Card>
        <Title>Messages from us</Title>
        <Muted>When you open NMConnect, you'll see anything new from the department: a date being set, a report being ready, or your doctor replying. Visits in the next two days ask “Can you make it?” on the Home screen.</Muted>
      </Card>
      <Muted>Pop-up alerts sent from the hospital to a closed web app need a small server, which isn't set up yet. Until then, Calendar alerts are the most reliable way to be reminded.</Muted>
    </div>
  );
}

export function FamilyScreen() {
  const { people } = useApp();
  return (
    <div className="screen">
      <Muted>You can look after the whole family from this one login. Add each person once, then choose them when you book.</Muted>
      {people.map((p) => (
        <Card key={p.id || "self"} onClick={() => go(`person/${p.id || "self"}`)}>
          <Title>{p.name}</Title>
          <Muted>{p.id ? personSummary(p) : "Tap to add age, condition and service details"}</Muted>
          {p.mobile && <Muted>{p.mobile}</Muted>}
        </Card>
      ))}
      <button className="btn btn-wide" onClick={() => go("person/new")}>Add another patient</button>
    </div>
  );
}

export function PersonScreen({ id }: { id: string }) {
  const { people, user, act, run, busy, loaded, appointments } = useApp();
  const existing = id === "new" ? undefined : id === "self" ? people.find((p) => !p.id) : people.find((p) => p.id === id);
  if (!loaded) return <div className="screen"><Muted>Loading…</Muted></div>;
  const self = people.find((p) => p.relation === "SELF");
  const initial = existing ?? emptyPerson({
    category: self?.category ?? "SERVICE", servingName: self?.servingName ?? "", servingRank: self?.servingRank ?? "",
    serviceNumber: self?.serviceNumber ?? "", unit: self?.unit ?? "", relation: "SPOUSE", mobile: user.phone,
    sex: sexFor("SPOUSE", self?.category ?? "SERVICE") ?? "MALE",
  });
  return <PersonEditor key={id} initial={initial} isNew={id === "new"} save={(p) => run(() => act.savePerson(p, existing, appointments), p.id ? "Saved" : `Added ${p.name.split(" ")[0]}`)} busy={busy} />;
}

function PersonEditor({ initial, isNew, save, busy }: { initial: ReturnType<typeof emptyPerson>; isNew: boolean; save: (p: ReturnType<typeof emptyPerson>) => Promise<unknown>; busy: boolean }) {
  const f = usePersonForm(initial);
  return (
    <div className="screen">
      <PersonFields f={f} />
      <button className="btn btn-wide" disabled={busy} onClick={async () => { if (f.check() && await save(f.build())) back("family"); }}>
        {isNew ? "Add patient" : "Save"}
      </button>
      {f.showMissing && !f.valid && <p className="warn-text">{FILL_RED_BOXES}</p>}
    </div>
  );
}

/** Turn the PIN lock on or off. The PIN stays on this phone only. */
export function AppLockScreen() {
  const { user, toast } = useApp();
  const [on, setOn] = useState(() => hasPin(user.uid));
  const [pin, setPinText] = useState("");
  const [again, setAgain] = useState("");
  const digits = (v: string) => v.replace(/\D/g, "").slice(0, 6);
  const [bio, setBio] = useState(() => hasFaceId(user.uid));
  const [canBio, setCanBio] = useState(false);
  useEffect(() => { void faceIdAvailable().then(setCanBio); }, []);
  const bioOn = async () => {
    try {
      if (await turnOnFaceId(user.uid, user.email || user.name)) {
        setBio(true);
        toast("Face ID / Touch ID is on. It opens NMConnect; the PIN still works too.");
      }
    } catch {
      toast("Face ID / Touch ID couldn't be turned on. Please check it is set up in the iPhone's Settings.");
    }
  };
  const save = async () => {
    await setPin(user.uid, pin);
    setOn(true); setPinText(""); setAgain("");
    toast("App lock is on. We'll ask for your PIN when NMConnect opens.");
  };
  return (
    <div className="screen">
      <Card highlight={on}>
        <Title>{on ? "App lock is on ✓" : "Keep your details private"}</Title>
        <Muted>
          With a PIN, anyone who picks up your phone can't open your visits and reports. We ask for it when NMConnect opens
          and after it has been away for a minute. The PIN stays on this phone only. If you forget it, just sign in again.
        </Muted>
        {on ? (
          <button className="btn-outline" onClick={() => { removePin(user.uid); setOn(false); setBio(false); toast("App lock is off."); }}>Turn off app lock</button>
        ) : (
          <>
            <Field label="Choose a PIN (4 to 6 numbers)">
              <input type="password" inputMode="numeric" autoComplete="off" value={pin} onChange={(e) => setPinText(digits(e.target.value))} />
            </Field>
            <Field label="Type it again">
              <input type="password" inputMode="numeric" autoComplete="off" value={again} onChange={(e) => setAgain(digits(e.target.value))} />
            </Field>
            {again.length >= pin.length && pin && again !== pin && <Muted>The two PINs aren't the same yet.</Muted>}
            <button className="btn" disabled={!pinOk(pin) || pin !== again} onClick={() => void save()}>Turn on app lock</button>
          </>
        )}
      </Card>
      {on && canBio && (
        <Card highlight={bio}>
          <Title>{bio ? "Face ID / Touch ID is on ✓" : "Open it with Face ID / Touch ID"}</Title>
          <Muted>
            Instead of typing the PIN, look at the phone or touch the sensor. Your face or fingerprint is checked by the iPhone
            itself and never leaves it. The PIN still works if Face ID / Touch ID doesn't.
          </Muted>
          {bio ? (
            <button className="btn-outline" onClick={() => { removeFaceId(user.uid); setBio(false); toast("Face ID / Touch ID is off. The PIN still opens the app."); }}>Turn off Face ID / Touch ID</button>
          ) : (
            <button className="btn" onClick={() => void bioOn()}>Use Face ID / Touch ID</button>
          )}
        </Card>
      )}
    </div>
  );
}
