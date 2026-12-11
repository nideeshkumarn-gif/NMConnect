import { jsx as _jsx } from "react/jsx-runtime";
import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import { mappers, toMessage } from "../data";
import { PatientActions } from "./actions";
const AppCtx = createContext(null);
export const useApp = () => useContext(AppCtx);
const notif = (r) => ({
    id: r.id, userId: String(r.userId ?? ""), title: String(r.title ?? ""), body: String(r.body ?? ""),
    createdAt: Number(r.createdAt ?? 0), read: r.read === true,
});
/** Turns Firestore's permission errors into plain words. */
export function friendly(e) {
    const m = e instanceof Error ? e.message : String(e);
    if (/permission|insufficient/i.test(m))
        return "Sorry, that couldn't be saved. Please try again, or call us if it keeps happening.";
    if (/network|offline|unavailable/i.test(m))
        return "You seem to be offline. Please check your connection and try again.";
    if (/auth\/(invalid-credential|wrong-password|user-not-found|invalid-email)/.test(m))
        return "That email and password don't match. Please try again.";
    if (/auth\/email-already-in-use/.test(m))
        return "This email already has an account. Please sign in instead.";
    if (/auth\/weak-password/.test(m))
        return "Please choose a password with at least 6 characters.";
    if (/auth\/too-many-requests/.test(m))
        return "Too many tries. Please wait a few minutes and try again.";
    return m.replace(/^Firebase:\s*/, "");
}
export function DataProvider({ driver, user, children, toast }) {
    const [data, setData] = useState({
        appointments: [], requests: [], reports: [], documents: [], notifications: [], doctors: [], holidays: [], people: [],
        openSlots: [], consults: [], therapyPlans: [], loaded: false,
    });
    const [busy, setBusy] = useState(false);
    const pending = useRef(0);
    useEffect(() => {
        const own = ["patientId", user.uid];
        const subs = [
            ["appointments", "appointments", own, mappers.appointments, ((a, b) => a.dateTime - b.dateTime)],
            ["requests", "changeRequests", own, mappers.changeRequests, ((a, b) => b.createdAt - a.createdAt)],
            ["reports", "reports", own, mappers.reports, ((a, b) => b.readyAt - a.readyAt)],
            ["documents", "documents", own, mappers.documents, ((a, b) => b.uploadedAt - a.uploadedAt)],
            ["therapyPlans", "therapyPlans", own, mappers.therapyPlans, ((a, b) => a.patientName.localeCompare(b.patientName))],
            ["consults", "consults", own, mappers.consults, ((a, b) => b.lastMessageAt - a.lastMessageAt)],
            ["people", "people", ["accountId", user.uid], mappers.people, ((a, b) => a.createdAt - b.createdAt)],
            ["notifications", "notifications", ["userId", [user.uid, ""]], notif, ((a, b) => b.createdAt - a.createdAt)],
            ["doctors", "doctors", undefined, mappers.doctors, ((a, b) => a.name.localeCompare(b.name))],
            ["holidays", "holidays", undefined, mappers.holidays, ((a, b) => a.date - b.date)],
            ["openSlots", "openSlots", ["status", ["OPEN", "CLAIMED"]], mappers.openSlots, ((a, b) => a.dateTime - b.dateTime)],
        ];
        pending.current = subs.length;
        const seen = new Set();
        const offs = subs.map(([key, col, where, map, sort]) => driver.listen(col, (rows) => {
            if (!seen.has(key)) {
                seen.add(key);
                pending.current--;
            }
            setData((d) => ({ ...d, [key]: rows.map(map).sort(sort), loaded: d.loaded || pending.current <= 0 }));
        }, (e) => {
            console.warn(col, e.message);
            if (!seen.has(key)) {
                seen.add(key);
                pending.current--;
            }
            setData((d) => ({ ...d, loaded: d.loaded || pending.current <= 0 }));
        }, where));
        return () => offs.forEach((off) => off());
    }, [driver, user.uid]);
    // Like the app: an older account without patient profiles shows the account holder, to be completed once.
    const people = useMemo(() => data.people.length ? data.people : [{
            id: "", accountId: user.uid, name: user.name, sex: "MALE", age: 0, mobility: "WALKING", category: "SERVICE", servingName: "",
            servingRank: "", relation: "SELF", mobile: user.phone, hospitalId: user.hospitalId, createdAt: 0, serviceNumber: "", unit: "",
        }], [data.people, user]);
    const act = useMemo(() => new PatientActions(driver, user), [driver, user]);
    const run = async (action, done) => {
        setBusy(true);
        try {
            const value = await action();
            if (done)
                toast(done);
            return { value };
        }
        catch (e) {
            toast(friendly(e));
            return null;
        }
        finally {
            setBusy(false);
        }
    };
    return _jsx(AppCtx.Provider, { value: { ...data, people, driver, user, act, busy, run, toast }, children: children });
}
export function useMessages(consultId) {
    const { driver } = useApp();
    const [rows, setRows] = useState(null);
    useEffect(() => {
        setRows(null);
        return driver.listenMessages(consultId, (r) => setRows(r.map(toMessage).sort((a, b) => a.createdAt - b.createdAt)), () => setRows([]));
    }, [driver, consultId]);
    return rows;
}
