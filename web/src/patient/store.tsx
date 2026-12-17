import { createContext, ReactNode, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { Collection, Row } from "../backend";
import { mappers, toMessage } from "../data";
import type {
  AppNotification, Appointment, ChangeRequest, Consult, ConsultMessage, Doctor, Holiday, OpenSlot, PatientDocument, Person, Report,
  TherapyPlan, UserProfile,
} from "../model";
import { withoutRemovedHolidays } from "../model";
import { type Enquiry, type PatientNotice, toEnquiry, toNotice } from "../desk";
import { PatientActions } from "./actions";
import type { PatientDriver, Where } from "./driver";

export interface Data {
  appointments: Appointment[];
  requests: ChangeRequest[];
  reports: Report[];
  documents: PatientDocument[];
  notifications: AppNotification[];
  doctors: Doctor[];
  holidays: Holiday[];
  people: Person[];
  openSlots: OpenSlot[];
  myClaims: OpenSlot[];
  consults: Consult[];
  therapyPlans: TherapyPlan[];
  /** Notices from the department to every patient (ended ones too; liveNotices() picks what to show). */
  notices: PatientNotice[];
  /** This account's questions to the department. */
  enquiries: Enquiry[];
  loaded: boolean;
}

export interface Ctx extends Data {
  driver: PatientDriver;
  user: UserProfile;
  act: PatientActions;
  busy: boolean;
  /** Runs an action with a busy state and a gentle message. Resolves to null on error. */
  run: <T>(action: () => Promise<T>, done?: string) => Promise<{ value: T } | null>;
  toast: (text: string) => void;
}

const AppCtx = createContext<Ctx | null>(null);
export const useApp = () => useContext(AppCtx)!;

const notif = (r: Row): AppNotification => ({
  id: r.id, userId: String(r.userId ?? ""), title: String(r.title ?? ""), body: String(r.body ?? ""),
  createdAt: Number(r.createdAt ?? 0), read: r.read === true,
});

/** Turns Firestore's permission errors into plain words. */
export function friendly(e: unknown): string {
  const m = e instanceof Error ? e.message : String(e);
  if (/permission|insufficient/i.test(m)) return "Sorry, that couldn't be saved. Please try again, or call us if it keeps happening.";
  if (/network|offline|unavailable/i.test(m)) return "You seem to be offline. Please check your connection and try again.";
  if (/auth\/(invalid-credential|wrong-password|user-not-found|invalid-email)/.test(m)) return "That email and password don't match. Please try again.";
  if (/auth\/email-already-in-use/.test(m)) return "This email already has an account. Please sign in instead.";
  if (/auth\/weak-password/.test(m)) return "Please choose a password with at least 8 characters, mixing letters and a number.";
  if (/auth\/too-many-requests/.test(m)) return "Too many tries. Please wait a few minutes and try again.";
  return m.replace(/^Firebase:\s*/, "");
}

export function DataProvider({ driver, user, children, toast }: { driver: PatientDriver; user: UserProfile; children: ReactNode; toast: (t: string) => void }) {
  const [data, setData] = useState<Data>({
    appointments: [], requests: [], reports: [], documents: [], notifications: [], doctors: [], holidays: [], people: [],
    openSlots: [], myClaims: [], consults: [], therapyPlans: [], notices: [], enquiries: [], loaded: false,
  });
  const [busy, setBusy] = useState(false);
  const pending = useRef(0);

  useEffect(() => {
    const own: Where = ["patientId", user.uid];
    const subs: [keyof Data, Collection, Where | undefined, (r: Row) => unknown, (a: never, b: never) => number][] = [
      ["appointments", "appointments", own, mappers.appointments, ((a: Appointment, b: Appointment) => a.dateTime - b.dateTime) as never],
      ["requests", "changeRequests", own, mappers.changeRequests, ((a: ChangeRequest, b: ChangeRequest) => b.createdAt - a.createdAt) as never],
      ["reports", "reports", own, mappers.reports, ((a: Report, b: Report) => b.readyAt - a.readyAt) as never],
      ["documents", "documents", own, mappers.documents, ((a: PatientDocument, b: PatientDocument) => b.uploadedAt - a.uploadedAt) as never],
      ["therapyPlans", "therapyPlans", own, mappers.therapyPlans, ((a: TherapyPlan, b: TherapyPlan) => a.patientName.localeCompare(b.patientName)) as never],
      ["consults", "consults", own, mappers.consults, ((a: Consult, b: Consult) => b.lastMessageAt - a.lastMessageAt) as never],
      ["notices", "patientNotices", undefined, toNotice, ((a: PatientNotice, b: PatientNotice) => b.createdAt - a.createdAt) as never],
      ["enquiries", "enquiries", own, toEnquiry, ((a: Enquiry, b: Enquiry) => b.lastMessageAt - a.lastMessageAt) as never],
      ["people", "people", ["accountId", user.uid], mappers.people, ((a: Person, b: Person) => a.createdAt - b.createdAt) as never],
      ["notifications", "notifications", ["userId", [user.uid, ""]], notif, ((a: AppNotification, b: AppNotification) => b.createdAt - a.createdAt) as never],
      ["doctors", "doctors", undefined, mappers.doctors, ((a: Doctor, b: Doctor) => a.name.localeCompare(b.name)) as never],
      ["holidays", "holidays", undefined, mappers.holidays, ((a: Holiday, b: Holiday) => a.date - b.date) as never],
      // Open freed times, plus the patient's own claims. Other patients' claims are private (database rules).
      ["openSlots", "openSlots", ["status", "OPEN"], mappers.openSlots, ((a: OpenSlot, b: OpenSlot) => a.dateTime - b.dateTime) as never],
      ["myClaims", "openSlots", ["claimedBy", user.uid], mappers.openSlots, ((a: OpenSlot, b: OpenSlot) => a.dateTime - b.dateTime) as never],
    ];
    pending.current = subs.length;
    const seen = new Set<string>();
    const offs = subs.map(([key, col, where, map, sort]) =>
      driver.listen(
        col,
        (rows) => {
          if (!seen.has(key)) { seen.add(key); pending.current--; }
          setData((d) => ({ ...d, [key]: (rows.map(map) as never[]).sort(sort), loaded: d.loaded || pending.current <= 0 }));
        },
        (e) => {
          console.warn(col, e.message);
          if (!seen.has(key)) { seen.add(key); pending.current--; }
          setData((d) => ({ ...d, loaded: d.loaded || pending.current <= 0 }));
        },
        where,
      ),
    );
    return () => offs.forEach((off) => off());
  }, [driver, user.uid]);

  // Like the app: an older account without patient profiles shows the account holder, to be completed once.
  const people = useMemo<Person[]>(
    () => data.people.length ? data.people : [{
      id: "", accountId: user.uid, name: user.name, sex: "MALE", age: 0, mobility: "WALKING", category: "SERVICE", servingName: "",
      servingRank: "", relation: "SELF", mobile: user.phone, hospitalId: user.hospitalId, createdAt: 0, serviceNumber: "", unit: "",
    }],
    [data.people, user],
  );

  const act = useMemo(() => new PatientActions(driver, user), [driver, user]);
  const run = async <T,>(action: () => Promise<T>, done?: string) => {
    setBusy(true);
    try {
      const value = await action();
      if (done) toast(done);
      return { value };
    } catch (e) {
      toast(friendly(e));
      return null;
    } finally {
      setBusy(false);
    }
  };

  const openSlots = useMemo(
    () => [...data.openSlots, ...data.myClaims.filter((c) => c.status === "CLAIMED")].sort((a, b) => a.dateTime - b.dateTime),
    [data.openSlots, data.myClaims],
  );

  // Messages about holidays that were later removed are not shown.
  const notifications = useMemo(() => withoutRemovedHolidays(data.notifications, data.holidays), [data.notifications, data.holidays]);

  return <AppCtx.Provider value={{ ...data, notifications, openSlots, people, driver, user, act, busy, run, toast }}>{children}</AppCtx.Provider>;
}

export function useMessages(consultId: string) {
  const { driver } = useApp();
  const [rows, setRows] = useState<ConsultMessage[] | null>(null);
  useEffect(() => {
    setRows(null);
    return driver.listenMessages(consultId, (r) => setRows(r.map(toMessage).sort((a, b) => a.createdAt - b.createdAt)), () => setRows([]));
  }, [driver, consultId]);
  return rows;
}
