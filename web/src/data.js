import { createContext, useContext, useEffect, useState } from "react";
const s = (v) => (typeof v === "string" ? v : "");
const n = (v) => (typeof v === "number" ? v : 0);
const nums = (v) => (Array.isArray(v) ? v.map(Number).filter((x) => !Number.isNaN(x)) : []);
// Same defaults as the Kotlin mappers, so a half-filled document never breaks the page.
export const mappers = {
    users: (r) => ({ uid: r.id, name: s(r.name), email: s(r.email), phone: s(r.phone), role: "PATIENT", hospitalId: s(r.hospitalId) }),
    appointments: (r) => ({
        id: r.id, patientId: s(r.patientId), patientName: s(r.patientName), type: (s(r.type) || "OPD_CONSULT"),
        dateTime: n(r.dateTime), doctorName: s(r.doctorName), status: (s(r.status) || "REQUESTED"),
        notes: s(r.notes), queueNumber: n(r.queueNumber), createdAt: n(r.createdAt),
        requisitionUrl: s(r.requisitionUrl), requisitionName: s(r.requisitionName), doctorId: s(r.doctorId),
        personId: s(r.personId), source: (["WARD", "ICU"].includes(s(r.source)) ? s(r.source) : "OPD"),
        priorityReason: s(r.priorityReason), patientConfirmedAt: n(r.patientConfirmedAt),
        diagnosis: s(r.diagnosis), indication: s(r.indication), referrerName: s(r.referrerName), referrerRank: s(r.referrerRank),
        referrerSpeciality: s(r.referrerSpeciality), previousScanId: s(r.previousScanId),
        petCategory: (["FRESH", "INTERIM", "FOLLOW_UP", "RECURRENCE"].includes(s(r.petCategory)) ? s(r.petCategory) : ""),
    }),
    changeRequests: (r) => ({
        id: r.id, appointmentId: s(r.appointmentId), patientId: s(r.patientId), patientName: s(r.patientName),
        appointmentLabel: s(r.appointmentLabel), kind: (s(r.kind) || "RESCHEDULE"),
        preferredDate: n(r.preferredDate), reason: s(r.reason), status: (s(r.status) || "PENDING"),
        staffNote: s(r.staffNote), createdAt: n(r.createdAt), newDoctorId: s(r.newDoctorId), newDoctorName: s(r.newDoctorName),
    }),
    reports: (r) => ({
        id: r.id, patientId: s(r.patientId), appointmentId: s(r.appointmentId), title: s(r.title), summary: s(r.summary),
        fileUrl: s(r.fileUrl), readyAt: n(r.readyAt), patientName: s(r.patientName), personId: s(r.personId),
        type: s(r.type), collectedAt: n(r.collectedAt), collectedBy: s(r.collectedBy), collectedByMobile: s(r.collectedByMobile),
    }),
    documents: (r) => ({
        id: r.id, patientId: s(r.patientId), patientName: s(r.patientName), kind: (s(r.kind) || "OTHER"),
        fileName: s(r.fileName), fileUrl: s(r.fileUrl), note: s(r.note), uploadedAt: n(r.uploadedAt), reviewed: r.reviewed === true,
    }),
    doctors: (r) => ({
        id: r.id, name: s(r.name), designation: s(r.designation),
        opdDays: Array.isArray(r.opdDays) ? r.opdDays.map(Number) : [],
        hours: s(r.hours), availableToday: r.availableToday !== false, note: s(r.note), uid: s(r.uid),
    }),
    holidays: (r) => ({ id: r.id, date: n(r.date), name: s(r.name) }),
    people: (r) => ({
        id: r.id, accountId: s(r.accountId), name: s(r.name), sex: (s(r.sex) || "OTHER"), age: n(r.age),
        mobility: (s(r.mobility) || "WALKING"), category: (s(r.category) || "CIVIL"),
        servingName: s(r.servingName), servingRank: s(r.servingRank), relation: (s(r.relation) || "SELF"),
        mobile: s(r.mobile), hospitalId: s(r.hospitalId), createdAt: n(r.createdAt), serviceNumber: s(r.serviceNumber), unit: s(r.unit),
        residence: s(r.residence), travelTime: s(r.travelTime), ...(r.addedByStaff === true ? { addedByStaff: true } : {}),
    }),
    consults: (r) => ({
        id: r.id, patientId: s(r.patientId), personId: s(r.personId), patientName: s(r.patientName), patientSummary: s(r.patientSummary),
        doctorId: s(r.doctorId), doctorUid: s(r.doctorUid), doctorName: s(r.doctorName), preferredDate: n(r.preferredDate),
        question: s(r.question), status: s(r.status) === "CLOSED" ? "CLOSED" : "OPEN", createdAt: n(r.createdAt), closedAt: n(r.closedAt),
        closedBy: s(r.closedBy), movedToDoctorName: s(r.movedToDoctorName), lastMessageAt: n(r.lastMessageAt),
        lastMessageBy: s(r.lastMessageBy), lastMessagePreview: s(r.lastMessagePreview),
    }),
    therapyPlans: (r) => ({
        id: r.id, patientId: s(r.patientId), personId: s(r.personId), patientName: s(r.patientName),
        type: (s(r.type) || "LU177_PSMA"), totalCycles: n(r.totalCycles),
        cycles: (Array.isArray(r.cycles) ? r.cycles : []).map((c, i) => ({
            number: n(c?.number) || i + 1, date: n(c?.date), status: (["DONE", "POSTPONED", "CANCELLED"].includes(s(c?.status)) ? s(c?.status) : "PLANNED"),
            appointmentId: s(c?.appointmentId), note: s(c?.note),
        })),
        investigationsNeeded: s(r.investigationsNeeded), notes: s(r.notes), active: r.active !== false,
        updatedAt: n(r.updatedAt), updatedBy: s(r.updatedBy),
    }),
    scanDays: (r) => ({
        type: (s(r.type) || r.id), weekdays: nums(r.weekdays), extraDates: nums(r.extraDates),
        closedDates: nums(r.closedDates), capacity: n(r.capacity),
    }),
    followUps: (r) => ({
        id: r.id, appointmentId: s(r.appointmentId), patientId: s(r.patientId), personId: s(r.personId), patientName: s(r.patientName),
        type: (s(r.type) || "OPD_CONSULT"), histopathStatus: s(r.histopathStatus), investigations: s(r.investigations),
        presentCondition: s(r.presentCondition), notes: s(r.notes), nextDate: n(r.nextDate),
        status: s(r.status) === "CLOSED" ? "CLOSED" : "OPEN", updatedAt: n(r.updatedAt), updatedBy: s(r.updatedBy),
        ...(r.source !== undefined ? { source: s(r.source) } : {}), ...(r.reason !== undefined ? { reason: s(r.reason) } : {}),
    }),
    followUpRequests: (r) => ({
        id: r.id, patientId: s(r.patientId), personId: s(r.personId), patientName: s(r.patientName), appointmentId: s(r.appointmentId),
        reportId: s(r.reportId), type: (s(r.type) || "OTHER_GAMMA"), message: s(r.message), createdBy: s(r.createdBy),
        createdAt: n(r.createdAt), status: (["ANSWERED", "CLOSED"].includes(s(r.status)) ? s(r.status) : "OPEN"),
        lastReplyAt: n(r.lastReplyAt), lastReplyBy: s(r.lastReplyBy),
    }),
    openSlots: (r) => ({
        id: r.id, type: (s(r.type) || "BONE_SCAN"), dateTime: n(r.dateTime), doctorName: s(r.doctorName),
        sourceAppointmentId: s(r.sourceAppointmentId), status: (s(r.status) || "OPEN"),
        claimedBy: s(r.claimedBy), claimedByName: s(r.claimedByName), claimedAppointmentId: s(r.claimedAppointmentId), createdAt: n(r.createdAt),
    }),
};
export const AppCtx = createContext(null);
export const useApp = () => useContext(AppCtx);
export function toMessage(r) {
    const adv = r.advice;
    return {
        id: r.id, fromUid: s(r.fromUid), fromName: s(r.fromName), fromDoctor: r.fromDoctor === true,
        kind: (["VOICE", "FILE", "ADVICE"].includes(s(r.kind)) ? s(r.kind) : "TEXT"),
        text: s(r.text), fileUrl: s(r.fileUrl), fileName: s(r.fileName), mime: s(r.mime), durationSec: n(r.durationSec),
        advice: adv ? {
            investigations: s(adv.investigations), advice: s(adv.advice), followUp: s(adv.followUp),
            medicines: (Array.isArray(adv.medicines) ? adv.medicines : []).map((m) => ({ name: s(m?.name), dose: s(m?.dose), frequency: s(m?.frequency), duration: s(m?.duration) })),
        } : null,
        createdAt: n(r.createdAt),
    };
}
/** Teleconsults are readable only by their own doctor, so the query must say so. */
export function useMyConsults() {
    const { driver, user } = useApp();
    const [state, setState] = useState({ rows: [], loading: true, error: "" });
    useEffect(() => driver.listen("consults", (rows) => setState({ rows: rows.map(mappers.consults), loading: false, error: "" }), (e) => setState({ rows: [], loading: false, error: e.message }), ["doctorUid", user.uid]), [driver, user.uid]);
    return state;
}
export function useMessages(consultId) {
    const { driver } = useApp();
    const [rows, setRows] = useState([]);
    useEffect(() => {
        setRows([]);
        return driver.listenMessages(consultId, (r) => setRows(r.map(toMessage).sort((a, b) => a.createdAt - b.createdAt)), () => setRows([]));
    }, [driver, consultId]);
    return rows;
}
export function useReplies(requestId) {
    const { driver } = useApp();
    const [rows, setRows] = useState([]);
    useEffect(() => {
        setRows([]);
        return driver.listenReplies(requestId, (r) => setRows(r.map((x) => ({
            id: x.id, fromUid: s(x.fromUid), fromName: s(x.fromName), fromStaff: x.fromStaff === true, text: s(x.text),
            fileUrl: s(x.fileUrl), fileName: s(x.fileName), mime: s(x.mime), createdAt: n(x.createdAt),
        })).sort((a, b) => a.createdAt - b.createdAt)), () => setRows([]));
    }, [driver, requestId]);
    return rows;
}
export function useCollection(col) {
    const { driver } = useApp();
    const [state, setState] = useState({ rows: [], loading: true, error: "" });
    useEffect(() => driver.listen(col, (rows) => setState({ rows: rows.map((r) => mappers[col](r)), loading: false, error: "" }), (e) => setState({ rows: [], loading: false, error: e.message })), [driver, col]);
    return state;
}
