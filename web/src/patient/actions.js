import { Dates, MAX_FILE_BYTES, PERSON_CATEGORY_LABEL, RELATION_LABEL, Rules, SEX_LABEL, MOBILITY_LABEL, serviceLabel, NO_SCAN_DETAILS, SERVICE_TYPES, } from "../model";
const strip = (x) => {
    const { id: _id, ...rest } = x;
    return rest;
};
/** Same as Person.summary in Models.kt, e.g. "Male, 62 y · Veteran · Self of Sub Maj X · No. 123 · 5 Grenadiers". */
export function personSummary(p) {
    const military = p.category !== "CIVIL";
    return [
        `${SEX_LABEL[p.sex]}, ${p.age} y`,
        p.mobility !== "WALKING" ? MOBILITY_LABEL[p.mobility] : null,
        PERSON_CATEGORY_LABEL[p.category],
        military && p.servingName.trim() ? `${RELATION_LABEL[p.relation]} of ${[p.servingRank, p.servingName].filter((x) => x.trim()).join(" ")}` : null,
        military && p.serviceNumber.trim() ? `No. ${p.serviceNumber}` : null,
        military && p.unit.trim() ? p.unit : null,
    ].filter(Boolean).join(" · ");
}
/** Same as Messages.preview in the app. */
export function preview(kind, text, fileName) {
    return kind === "VOICE" ? "Voice note" : kind === "ADVICE" ? "Advice and prescription" : kind === "FILE" ? (fileName || "File") : text.slice(0, 80);
}
export const canTeleconsult = (d) => !!d.uid;
export const isActive = (a) => a.status === "REQUESTED" || a.status === "CONFIRMED" || a.status === "CHECKED_IN";
/** Everything a patient can do. Writes exactly what FirebaseRepository.kt writes. */
export class PatientActions {
    d;
    user;
    constructor(d, user) {
        this.d = d;
        this.user = user;
    }
    get uid() { return this.user.uid; }
    baseAppointment(person) {
        return {
            patientId: this.uid, patientName: person.name, type: "OPD_CONSULT", dateTime: 0, doctorName: "", status: "REQUESTED",
            notes: "", queueNumber: 0, createdAt: Date.now(), requisitionUrl: "", requisitionName: "", doctorId: "",
            personId: person.id, source: "OPD", priorityReason: "", patientConfirmedAt: 0,
        };
    }
    /** PET and gamma scans: a request with the requisition form, no date. Staff plan the date. */
    async requestScan(person, type, form, notes, source, priorityReason, details = NO_SCAN_DETAILS) {
        const url = await this.d.saveFile(this.uid, form);
        const pet = SERVICE_TYPES[type].category === "PET";
        const scan = Object.fromEntries(Object.entries(details).map(([k, v]) => [k, String(v).trim()]));
        await this.d.add("appointments", {
            ...this.baseAppointment(person), ...scan, petCategory: pet ? scan.petCategory : "", type, notes, requisitionUrl: url, requisitionName: form.name, source, priorityReason: priorityReason.trim(),
        });
    }
    /** OPD: the patient picks the doctor and one of their OPD days. */
    async requestOpd(person, dateTime, doctor, notes, holidays) {
        const err = Rules.validateDate(dateTime, holidays);
        if (err)
            throw new Error(err);
        await this.d.add("appointments", {
            ...this.baseAppointment(person), type: "OPD_CONSULT", dateTime, doctorName: doctor.name, doctorId: doctor.id, notes,
        });
    }
    confirmAttendance(a) {
        return this.d.update("appointments", a.id, { patientConfirmedAt: Date.now() });
    }
    async claimSlot(slot, waiting) {
        try {
            await this.d.update("openSlots", slot.id, { status: "CLAIMED", claimedBy: this.uid, claimedByName: this.user.name, claimedAppointmentId: waiting.id });
        }
        catch {
            throw new Error("Sorry, someone was just a little quicker. We'll keep looking for a time for you.");
        }
    }
    submitChange(a, kind, preferredDate, reason, newDoctor) {
        return this.d.add("changeRequests", {
            appointmentId: a.id, patientId: this.uid, patientName: a.patientName || this.user.name, appointmentLabel: serviceLabel(a.type),
            kind, preferredDate, reason, status: "PENDING", staffNote: "", createdAt: Date.now(),
            newDoctorId: newDoctor?.id ?? "", newDoctorName: newDoctor?.name ?? "",
        });
    }
    savePerson(p) {
        const data = { ...strip(p), accountId: p.accountId || this.uid, createdAt: p.createdAt || Date.now() };
        return this.d.set("people", p.id || null, data);
    }
    async uploadDocument(kind, file, note) {
        if (file.bytes.length > MAX_FILE_BYTES)
            throw new Error("Files can be up to 5 MB.");
        const fileUrl = await this.d.saveFile(this.uid, file);
        await this.d.add("documents", {
            patientId: this.uid, patientName: this.user.name, kind, fileName: file.name, fileUrl, note, uploadedAt: Date.now(), reviewed: false,
        });
    }
    /** "How I'm feeling" for the therapy team: a document with no file. */
    sendConditionUpdate(note) {
        return this.d.add("documents", {
            patientId: this.uid, patientName: this.user.name, kind: "CONDITION_UPDATE", fileName: "Condition update", fileUrl: "", note,
            uploadedAt: Date.now(), reviewed: false,
        });
    }
    markRead(id) {
        return this.d.update("notifications", id, { read: true }).catch(() => undefined);
    }
    // ---------- Teleconsultation ----------
    async addMessage(c, m) {
        await this.d.addMessage(c.id, { ...m });
        await this.d.update("consults", c.id, { lastMessageAt: m.createdAt, lastMessageBy: m.fromUid, lastMessagePreview: preview(m.kind, m.text, m.fileName) });
    }
    msg(name, kind, extra = {}) {
        return {
            fromUid: this.uid, fromName: name, fromDoctor: false, kind, text: "", fileUrl: "", fileName: "", mime: "", durationSec: 0,
            advice: null, createdAt: Date.now(), ...extra,
        };
    }
    async startConsult(person, doctor, preferredDate, question, files) {
        if (!canTeleconsult(doctor))
            throw new Error(`${doctor.name} is not taking teleconsultations yet.`);
        const now = Date.now();
        const c = {
            patientId: this.uid, personId: person.id, patientName: person.name, patientSummary: person.age > 0 ? personSummary(person) : "",
            doctorId: doctor.id, doctorUid: doctor.uid, doctorName: doctor.name, preferredDate, question, status: "OPEN",
            createdAt: now, closedAt: 0, closedBy: "", movedToDoctorName: "", lastMessageAt: now, lastMessageBy: this.uid, lastMessagePreview: "",
        };
        const id = await this.d.add("consults", c);
        await this.addMessage({ id }, this.msg(person.name, "TEXT", { text: question }));
        for (const f of files) {
            const url = await this.d.saveFile(this.uid, f);
            await this.addMessage({ id }, this.msg(person.name, "FILE", { fileUrl: url, fileName: f.name, mime: f.mime }));
        }
        return id;
    }
    async send(c, kind, text, file, durationSec = 0) {
        if (c.status !== "OPEN")
            throw new Error("This teleconsultation is closed.");
        const url = file ? await this.d.saveFile(c.patientId, file) : "";
        await this.addMessage(c, this.msg(c.patientName, kind, { text, fileUrl: url, fileName: file?.name ?? "", mime: file?.mime ?? "", durationSec }));
    }
    closeConsult(c) {
        return this.d.update("consults", c.id, { status: "CLOSED", closedAt: Date.now(), closedBy: this.uid });
    }
    /** Moves an open consult to another doctor: copies only the patient's own messages, then closes the old one. */
    async switchDoctor(c, doctor) {
        if (!canTeleconsult(doctor))
            throw new Error(`${doctor.name} is not taking teleconsultations yet.`);
        const mine = (await this.d.messagesOnce(c.id))
            .filter((m) => m.fromUid === c.patientId)
            .sort((a, b) => Number(a.createdAt) - Number(b.createdAt));
        const now = Date.now();
        const fresh = {
            ...strip(c), doctorId: doctor.id, doctorUid: doctor.uid, doctorName: doctor.name, createdAt: now, status: "OPEN",
            closedAt: 0, closedBy: "", movedToDoctorName: "", preferredDate: Dates.today(),
        };
        const id = await this.d.add("consults", fresh);
        for (const m of mine) {
            const { id: _id, ...rest } = m;
            await this.addMessage({ id }, rest);
        }
        await this.d.update("consults", c.id, { status: "CLOSED", closedAt: Date.now(), closedBy: this.uid, movedToDoctorName: doctor.name });
        return id;
    }
}
