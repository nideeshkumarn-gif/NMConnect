import { createContext, useContext, useEffect, useState } from "react";
import type { Collection, Driver, Row } from "./backend";
import { Staff } from "./backend";
import type {
  Appointment, ChangeRequest, Doctor, Holiday, OpenSlot, PatientDocument, Report, UserProfile,
} from "./model";

const s = (v: unknown) => (typeof v === "string" ? v : "");
const n = (v: unknown) => (typeof v === "number" ? v : 0);

// Same defaults as the Kotlin mappers, so a half-filled document never breaks the page.
const mappers = {
  users: (r: Row): UserProfile => ({ uid: r.id, name: s(r.name), email: s(r.email), phone: s(r.phone), role: "PATIENT", hospitalId: s(r.hospitalId) }),
  appointments: (r: Row): Appointment => ({
    id: r.id, patientId: s(r.patientId), patientName: s(r.patientName), type: (s(r.type) || "OPD_CONSULT") as Appointment["type"],
    dateTime: n(r.dateTime), doctorName: s(r.doctorName), status: (s(r.status) || "REQUESTED") as Appointment["status"],
    notes: s(r.notes), queueNumber: n(r.queueNumber), createdAt: n(r.createdAt),
    requisitionUrl: s(r.requisitionUrl), requisitionName: s(r.requisitionName), doctorId: s(r.doctorId),
  }),
  changeRequests: (r: Row): ChangeRequest => ({
    id: r.id, appointmentId: s(r.appointmentId), patientId: s(r.patientId), patientName: s(r.patientName),
    appointmentLabel: s(r.appointmentLabel), kind: (s(r.kind) || "RESCHEDULE") as ChangeRequest["kind"],
    preferredDate: n(r.preferredDate), reason: s(r.reason), status: (s(r.status) || "PENDING") as ChangeRequest["status"],
    staffNote: s(r.staffNote), createdAt: n(r.createdAt),
  }),
  reports: (r: Row): Report => ({
    id: r.id, patientId: s(r.patientId), appointmentId: s(r.appointmentId), title: s(r.title), summary: s(r.summary),
    fileUrl: s(r.fileUrl), readyAt: n(r.readyAt),
  }),
  documents: (r: Row): PatientDocument => ({
    id: r.id, patientId: s(r.patientId), patientName: s(r.patientName), kind: (s(r.kind) || "OTHER") as PatientDocument["kind"],
    fileName: s(r.fileName), fileUrl: s(r.fileUrl), note: s(r.note), uploadedAt: n(r.uploadedAt), reviewed: r.reviewed === true,
  }),
  doctors: (r: Row): Doctor => ({
    id: r.id, name: s(r.name), designation: s(r.designation),
    opdDays: Array.isArray(r.opdDays) ? (r.opdDays as unknown[]).map(Number) : [],
    hours: s(r.hours), availableToday: r.availableToday !== false, note: s(r.note),
  }),
  holidays: (r: Row): Holiday => ({ id: r.id, date: n(r.date), name: s(r.name) }),
  openSlots: (r: Row): OpenSlot => ({
    id: r.id, type: (s(r.type) || "BONE_SCAN") as OpenSlot["type"], dateTime: n(r.dateTime), doctorName: s(r.doctorName),
    sourceAppointmentId: s(r.sourceAppointmentId), status: (s(r.status) || "OPEN") as OpenSlot["status"],
    claimedBy: s(r.claimedBy), claimedByName: s(r.claimedByName), claimedAppointmentId: s(r.claimedAppointmentId), createdAt: n(r.createdAt),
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
