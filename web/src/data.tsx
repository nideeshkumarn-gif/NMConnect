import { createContext, useContext, useEffect, useState } from "react";
import { mobile10 } from "./mobile";
import type { Collection, Driver, Row } from "./backend";
import { Staff } from "./backend";
import type {
  Appointment, ChangeRequest, Consult, ConsultMessage, Doctor, FollowUp, FollowUpReply, FollowUpRequest, TherapyPlan, Holiday, OpenSlot, PatientDocument, Person, Report, ScanDay, UserProfile,
} from "./model";

const s = (v: unknown) => (typeof v === "string" ? v : "");
const n = (v: unknown) => (typeof v === "number" ? v : 0);
const nums = (v: unknown) => (Array.isArray(v) ? v.map(Number).filter((x) => !Number.isNaN(x)) : []);

// Same defaults as the Kotlin mappers, so a half-filled document never breaks the page.
export const mappers = {
  users: (r: Row): UserProfile => ({ uid: r.id, name: s(r.name), email: s(r.email), phone: mobile10(s(r.phone)), role: "PATIENT", hospitalId: s(r.hospitalId), appUsed: s(r.appUsed) as UserProfile["appUsed"] }),
  appointments: (r: Row): Appointment => ({
    id: r.id, patientId: s(r.patientId), patientName: s(r.patientName), type: (s(r.type) || "OPD_CONSULT") as Appointment["type"],
    dateTime: n(r.dateTime), doctorName: s(r.doctorName), status: (s(r.status) || "REQUESTED") as Appointment["status"],
    notes: s(r.notes), queueNumber: n(r.queueNumber), createdAt: n(r.createdAt),
    requisitionUrl: s(r.requisitionUrl), requisitionName: s(r.requisitionName), doctorId: s(r.doctorId),
    personId: s(r.personId), source: (["WARD", "ICU"].includes(s(r.source)) ? s(r.source) : "OPD") as Appointment["source"],
    priorityReason: s(r.priorityReason), patientConfirmedAt: n(r.patientConfirmedAt),
    diagnosis: s(r.diagnosis), indication: s(r.indication), referrerName: s(r.referrerName), referrerRank: s(r.referrerRank),
    referrerSpeciality: s(r.referrerSpeciality), previousScanId: s(r.previousScanId),
    petCategory: (["FRESH", "INTERIM", "FOLLOW_UP", "RECURRENCE"].includes(s(r.petCategory)) ? s(r.petCategory) : "") as Appointment["petCategory"],
    dischargeBy: n(r.dischargeBy), notBefore: n(r.notBefore), unavailableDates: nums(r.unavailableDates),
    ...(s(r.statusBy) ? { statusBy: s(r.statusBy) } : {}),
  }),
  changeRequests: (r: Row): ChangeRequest => ({
    id: r.id, appointmentId: s(r.appointmentId), patientId: s(r.patientId), patientName: s(r.patientName),
    appointmentLabel: s(r.appointmentLabel), kind: (s(r.kind) || "RESCHEDULE") as ChangeRequest["kind"],
    preferredDate: n(r.preferredDate), reason: s(r.reason), status: (s(r.status) || "PENDING") as ChangeRequest["status"],
    staffNote: s(r.staffNote), createdAt: n(r.createdAt), newDoctorId: s(r.newDoctorId), newDoctorName: s(r.newDoctorName),
  }),
  reports: (r: Row): Report => ({
    id: r.id, patientId: s(r.patientId), appointmentId: s(r.appointmentId), title: s(r.title), summary: s(r.summary),
    fileUrl: s(r.fileUrl), readyAt: n(r.readyAt), patientName: s(r.patientName), personId: s(r.personId),
    type: s(r.type) as Report["type"], collectedAt: n(r.collectedAt), collectedBy: s(r.collectedBy), collectedByMobile: mobile10(s(r.collectedByMobile)),
    openedAt: n(r.openedAt), archivedAt: n(r.archivedAt), archivedIn: s(r.archivedIn), reRequestedAt: n(r.reRequestedAt),
  }),
  documents: (r: Row): PatientDocument => ({
    id: r.id, patientId: s(r.patientId), patientName: s(r.patientName), kind: (s(r.kind) || "OTHER") as PatientDocument["kind"],
    fileName: s(r.fileName), fileUrl: s(r.fileUrl), note: s(r.note), uploadedAt: n(r.uploadedAt), reviewed: r.reviewed === true,
  }),
  doctors: (r: Row): Doctor => ({
    id: r.id, name: s(r.name), designation: s(r.designation),
    opdDays: Array.isArray(r.opdDays) ? (r.opdDays as unknown[]).map(Number) : [],
    hours: s(r.hours), availableToday: r.availableToday !== false, note: s(r.note), uid: s(r.uid),
    // Doctors saved before teleconsultation had its own availability keep what they had: the same on/off and the OPD days.
    teleAvailable: typeof r.teleAvailable === "boolean" ? r.teleAvailable : r.availableToday !== false,
    teleDays: Array.isArray(r.teleDays) && r.teleDays.length ? (r.teleDays as unknown[]).map(Number)
      : Array.isArray(r.opdDays) ? (r.opdDays as unknown[]).map(Number) : [],
    teleNote: s(r.teleNote),
  }),
  holidays: (r: Row): Holiday => ({ id: r.id, date: n(r.date), name: s(r.name) }),
  people: (r: Row): Person => ({
    id: r.id, accountId: s(r.accountId), name: s(r.name), sex: (s(r.sex) || "OTHER") as Person["sex"], age: n(r.age),
    mobility: (s(r.mobility) || "WALKING") as Person["mobility"], category: (s(r.category) || "CIVIL") as Person["category"],
    servingName: s(r.servingName), servingRank: s(r.servingRank), relation: (s(r.relation) || "SELF") as Person["relation"],
    mobile: mobile10(s(r.mobile)), hospitalId: s(r.hospitalId), createdAt: n(r.createdAt), serviceNumber: s(r.serviceNumber), unit: s(r.unit),
    residence: s(r.residence), travelTime: s(r.travelTime), ...(r.addedByStaff === true ? { addedByStaff: true } : {}),
    mergedInto: s(r.mergedInto), linkedAccountId: s(r.linkedAccountId), linkedAt: n(r.linkedAt), linkedByName: s(r.linkedByName),
  }),
  consults: (r: Row): Consult => ({
    id: r.id, patientId: s(r.patientId), personId: s(r.personId), patientName: s(r.patientName), patientSummary: s(r.patientSummary),
    doctorId: s(r.doctorId), doctorUid: s(r.doctorUid), doctorName: s(r.doctorName), preferredDate: n(r.preferredDate),
    question: s(r.question), status: s(r.status) === "CLOSED" ? "CLOSED" : "OPEN", createdAt: n(r.createdAt), closedAt: n(r.closedAt),
    closedBy: s(r.closedBy), movedToDoctorName: s(r.movedToDoctorName), lastMessageAt: n(r.lastMessageAt),
    lastMessageBy: s(r.lastMessageBy), lastMessagePreview: s(r.lastMessagePreview),
  }),
  therapyPlans: (r: Row): TherapyPlan => ({
    id: r.id, patientId: s(r.patientId), personId: s(r.personId), patientName: s(r.patientName),
    type: (s(r.type) || "LU177_PSMA") as TherapyPlan["type"], totalCycles: n(r.totalCycles),
    cycles: (Array.isArray(r.cycles) ? r.cycles : []).map((c: Record<string, unknown>, i: number) => ({
      number: n(c?.number) || i + 1, date: n(c?.date), status: (["DONE", "POSTPONED", "CANCELLED"].includes(s(c?.status)) ? s(c?.status) : "PLANNED") as TherapyPlan["cycles"][number]["status"],
      appointmentId: s(c?.appointmentId), note: s(c?.note),
    })),
    investigationsNeeded: s(r.investigationsNeeded), notes: s(r.notes), active: r.active !== false,
    updatedAt: n(r.updatedAt), updatedBy: s(r.updatedBy),
  }),
  /** settings/{id}: kept as stored; fdgSuggest.rulesFrom checks each value. */
  settings: (r: Row): Row => r,
  scanDays: (r: Row): ScanDay => ({
    type: (s(r.type) || r.id) as ScanDay["type"], weekdays: nums(r.weekdays), extraDates: nums(r.extraDates),
    closedDates: nums(r.closedDates), capacity: n(r.capacity),
  }),
  followUps: (r: Row): FollowUp => ({
    id: r.id, appointmentId: s(r.appointmentId), patientId: s(r.patientId), personId: s(r.personId), patientName: s(r.patientName),
    type: (s(r.type) || "OPD_CONSULT") as FollowUp["type"], histopathStatus: s(r.histopathStatus), investigations: s(r.investigations),
    presentCondition: s(r.presentCondition), notes: s(r.notes), nextDate: n(r.nextDate),
    status: s(r.status) === "CLOSED" ? "CLOSED" : "OPEN", updatedAt: n(r.updatedAt), updatedBy: s(r.updatedBy),
    ...(r.source !== undefined ? { source: s(r.source) } : {}), ...(r.reason !== undefined ? { reason: s(r.reason) } : {}),
  }),
  followUpRequests: (r: Row): FollowUpRequest => ({
    id: r.id, patientId: s(r.patientId), personId: s(r.personId), patientName: s(r.patientName), appointmentId: s(r.appointmentId),
    reportId: s(r.reportId), type: (s(r.type) || "OTHER_GAMMA") as FollowUpRequest["type"], message: s(r.message), createdBy: s(r.createdBy),
    createdAt: n(r.createdAt), status: (["ANSWERED", "CLOSED"].includes(s(r.status)) ? s(r.status) : "OPEN") as FollowUpRequest["status"],
    lastReplyAt: n(r.lastReplyAt), lastReplyBy: s(r.lastReplyBy),
  }),
  openSlots: (r: Row): OpenSlot => ({
    id: r.id, type: (s(r.type) || "BONE_SCAN") as OpenSlot["type"], dateTime: n(r.dateTime), doctorName: s(r.doctorName),
    sourceAppointmentId: s(r.sourceAppointmentId), status: (s(r.status) || "OPEN") as OpenSlot["status"],
    claimedBy: s(r.claimedBy), claimedByName: s(r.claimedByName), claimedAppointmentId: s(r.claimedAppointmentId), createdAt: n(r.createdAt),
    notifiedBy: s(r.notifiedBy), notifiedByName: s(r.notifiedByName), notifiedAt: n(r.notifiedAt), notifiedCount: n(r.notifiedCount),
  }),
};
type Mapped = typeof mappers;

export interface Ctx {
  driver: Driver;
  staff: Staff;
  user: UserProfile;
  /** Runs a staff action, showing progress and a friendly message. */
  run: (action: () => Promise<unknown>, done?: string) => Promise<boolean>;
  busy: boolean;
}
export const AppCtx = createContext<Ctx | null>(null);
export const useApp = () => useContext(AppCtx)!;

export function toMessage(r: Row): ConsultMessage {
  const adv = r.advice as Record<string, unknown> | null | undefined;
  return {
    id: r.id, fromUid: s(r.fromUid), fromName: s(r.fromName), fromDoctor: r.fromDoctor === true,
    kind: (["VOICE", "FILE", "ADVICE"].includes(s(r.kind)) ? s(r.kind) : "TEXT") as ConsultMessage["kind"],
    text: s(r.text), fileUrl: s(r.fileUrl), fileName: s(r.fileName), mime: s(r.mime), durationSec: n(r.durationSec),
    advice: adv ? {
      investigations: s(adv.investigations), advice: s(adv.advice), followUp: s(adv.followUp),
      medicines: (Array.isArray(adv.medicines) ? adv.medicines : []).map((m: Record<string, unknown>) => ({ name: s(m?.name), dose: s(m?.dose), frequency: s(m?.frequency), duration: s(m?.duration) })),
    } : null,
    createdAt: n(r.createdAt),
  };
}

/** Teleconsults are readable only by their own doctor, so the query must say so. */
export function useMyConsults() {
  const { driver, user } = useApp();
  const [state, setState] = useState<{ rows: Consult[]; loading: boolean; error: string }>({ rows: [], loading: true, error: "" });
  useEffect(
    () => driver.listen("consults", (rows) => setState({ rows: rows.map(mappers.consults), loading: false, error: "" }),
      (e) => setState({ rows: [], loading: false, error: e.message }), ["doctorUid", user.uid]),
    [driver, user.uid],
  );
  return state;
}

export function useMessages(consultId: string) {
  const { driver } = useApp();
  const [rows, setRows] = useState<ConsultMessage[]>([]);
  useEffect(() => {
    setRows([]);
    return driver.listenMessages(consultId, (r) => setRows(r.map(toMessage).sort((a, b) => a.createdAt - b.createdAt)), () => setRows([]));
  }, [driver, consultId]);
  return rows;
}

export function useReplies(requestId: string) {
  const { driver } = useApp();
  const [rows, setRows] = useState<FollowUpReply[]>([]);
  useEffect(() => {
    setRows([]);
    return driver.listenReplies(requestId, (r) => setRows(r.map((x): FollowUpReply => ({
      id: x.id, fromUid: s(x.fromUid), fromName: s(x.fromName), fromStaff: x.fromStaff === true, text: s(x.text),
      fileUrl: s(x.fileUrl), fileName: s(x.fileName), mime: s(x.mime), createdAt: n(x.createdAt),
    })).sort((a, b) => a.createdAt - b.createdAt)), () => setRows([]));
  }, [driver, requestId]);
  return rows;
}

export function useCollection<K extends keyof Mapped>(col: K): { rows: ReturnType<Mapped[K]>[]; loading: boolean; error: string } {
  const { driver } = useApp();
  const [state, setState] = useState<{ rows: ReturnType<Mapped[K]>[]; loading: boolean; error: string }>({ rows: [], loading: true, error: "" });
  useEffect(
    () =>
      driver.listen(
        col as Collection,
        (rows) => setState({ rows: rows.map((r) => mappers[col](r) as ReturnType<Mapped[K]>), loading: false, error: "" }),
        (e) => setState({ rows: [], loading: false, error: e.message }),
      ),
    [driver, col],
  );
  return state;
}
