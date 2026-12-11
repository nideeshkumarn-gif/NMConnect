import { Dates, MAX_FILE_BYTES, Messages, Rules, serviceLabel, isScan, NO_SCAN_DETAILS, } from "./model";
const strip = (x) => {
    const { id: _id, ...rest } = x;
    return rest;
};
/** Staff actions, written once on top of a Driver. Same behaviour as FirebaseRepository.kt. */
export class Staff {
    d;
    constructor(d) {
        this.d = d;
    }
    async notify(userId, [title, body]) {
        if (!userId)
            return; // patient added by staff, without the app
        await this.d.add("notifications", { userId, title, body, createdAt: Date.now(), read: false });
    }
    async setStatus(a, status, queueNumber = a.queueNumber) {
        await this.d.update("appointments", a.id, { status, queueNumber });
        const msg = Messages.statusMessage({ ...a, queueNumber }, status);
        if (msg)
            await this.notify(a.patientId, msg);
    }
    async schedule(person, type, dateTime, doctorName, notes, holidays, source, priorityReason, details = {}) {
        const err = Rules.validateDate(dateTime, holidays);
        if (err)
            throw new Error(err);
        const appt = {
            patientId: person.accountId, patientName: person.name, type, dateTime, doctorName,
            status: "CONFIRMED", notes, queueNumber: 0, createdAt: Date.now(), requisitionUrl: "", requisitionName: "", doctorId: "",
            personId: person.id, source, priorityReason, patientConfirmedAt: 0, ...NO_SCAN_DETAILS, ...details,
        };
        await this.d.add("appointments", appt);
        await this.notify(person.accountId, [Messages.scheduledTitle(type), Messages.scheduledBody(type, dateTime)]);
    }
    setPriority(a, source, priorityReason) {
        return this.d.update("appointments", a.id, { source, priorityReason });
    }
    async resolveRequest(r, approve, staffNote) {
        await this.d.update("changeRequests", r.id, { status: approve ? "APPROVED" : "DECLINED", staffNote });
        if (approve && r.kind === "CHANGE_DOCTOR") {
            // Same date and status, another doctor.
            await this.d.update("appointments", r.appointmentId, { doctorId: r.newDoctorId, doctorName: r.newDoctorName });
        }
        else if (approve) {
            const row = await this.d.get("appointments", r.appointmentId);
            if (row) {
                const a = row;
                const plannedScan = isScan(a.type) && a.dateTime > Date.now() && (a.status === "CONFIRMED" || a.status === "REQUESTED");
                // A planned scan that is given up frees its time for someone else waiting for the same scan.
                if (plannedScan && a.dateTime > 0)
                    await this.openSlot(a);
                if (isScan(a.type) && r.kind === "RESCHEDULE") {
                    // Scans go back to the planning queue; staff choose the new date.
                    await this.d.update("appointments", a.id, { dateTime: 0, status: "REQUESTED", queueNumber: 0 });
                }
                else {
                    const updated = Rules.applyApprovedRequest(a, r);
                    await this.d.update("appointments", a.id, { dateTime: updated.dateTime, status: updated.status });
                }
            }
        }
        await this.notify(r.patientId, Messages.requestResolved(r, approve, staffNote));
    }
    openSlot(a) {
        const slot = {
            type: a.type, dateTime: a.dateTime, doctorName: a.doctorName, sourceAppointmentId: a.id, status: "OPEN",
            claimedBy: "", claimedByName: "", claimedAppointmentId: "", createdAt: Date.now(),
        };
        return this.d.add("openSlots", slot);
    }
    /** Gives each waiting scan request a date and time, and tells each patient. */
    async plan(requests, dateTime, doctorName, holidays) {
        const err = Rules.validateDate(dateTime, holidays);
        if (err)
            throw new Error(err);
        for (const a of requests)
            await this.confirmAt(a, dateTime, doctorName);
    }
    async confirmAt(a, dateTime, doctorName) {
        await this.d.update("appointments", a.id, { dateTime, doctorName, status: "CONFIRMED" });
        await this.notify(a.patientId, [Messages.scheduledTitle(a.type), Messages.scheduledBody(a.type, dateTime)]);
    }
    /** Moves a planned appointment to another day/time; the patient is told, with the reason if given. */
    async moveAppointment(a, dateTime, reason, holidays) {
        const err = Rules.validateDate(dateTime, holidays);
        if (err)
            throw new Error(err);
        if (dateTime === a.dateTime)
            throw new Error("That's the same date and time.");
        await this.d.update("appointments", a.id, { dateTime, patientConfirmedAt: 0 });
        if (isScan(a.type) && a.dateTime > Date.now())
            await this.openSlot(a);
        await this.notify(a.patientId, Messages.appointmentMoved(a, dateTime, reason));
    }
    /** Saves a patient profile. Returns its id (new profiles get one). */
    async savePerson(p) {
        const { id, ...rest } = p;
        if (id) {
            await this.d.update("people", id, rest);
            return id;
        } // update keeps fields this page doesn't know
        return this.d.set("people", null, { ...rest, createdAt: Date.now() });
    }
    /** Staff fill in missing patient and scan details for the worklist. */
    async saveDetails(a, person, details, source) {
        const personId = await this.savePerson(person);
        await this.d.update("appointments", a.id, { ...details, source, personId, patientName: person.name || a.patientName });
    }
    /** Adds a patient by hand for a scan on a given day (no app account needed). */
    async addPatientForScan(person, type, dateTime, source, priorityReason, details, holidays) {
        if (!person.name.trim())
            throw new Error("Please enter the patient's name.");
        const personId = person.id || await this.savePerson({ ...person, addedByStaff: !person.accountId });
        await this.schedule({ ...person, id: personId }, type, dateTime, "", "", holidays, source, priorityReason, details);
    }
    /** Confirms a patient's claim on a freed slot: their waiting request gets that time. */
    async fillSlot(slot) {
        const row = await this.d.get("appointments", slot.claimedAppointmentId);
        if (!row)
            throw new Error("The patient's request was not found. Release the slot instead.");
        await this.confirmAt(row, slot.dateTime, slot.doctorName);
        await this.d.update("openSlots", slot.id, { status: "FILLED" });
    }
    /** Gives a freed slot straight to a waiting request chosen by staff. */
    async giveSlot(slot, a) {
        await this.confirmAt(a, slot.dateTime, slot.doctorName);
        await this.d.update("openSlots", slot.id, {
            status: "FILLED", claimedBy: a.patientId, claimedByName: a.patientName, claimedAppointmentId: a.id,
        });
    }
    releaseSlot(slot) {
        return this.d.update("openSlots", slot.id, { status: "OPEN", claimedBy: "", claimedByName: "", claimedAppointmentId: "" });
    }
    withdrawSlot(slot) {
        return this.d.update("openSlots", slot.id, { status: "WITHDRAWN" });
    }
    async publishReport(a, summary, file) {
        if (file && file.bytes.length > MAX_FILE_BYTES)
            throw new Error("Files can be up to 5 MB.");
        const fileUrl = file ? await this.d.saveFile(a.patientId, file) : "";
        await this.d.add("reports", {
            patientId: a.patientId, appointmentId: a.id, title: serviceLabel(a.type), summary, fileUrl, readyAt: Date.now(),
            patientName: a.patientName, personId: a.personId, type: a.type, collectedAt: 0, collectedBy: "", collectedByMobile: "",
        });
        await this.setStatus(a, "REPORT_READY");
    }
    async markReviewed(doc) {
        await this.d.update("documents", doc.id, { reviewed: true });
        await this.notify(doc.patientId, Messages.documentReviewed(doc));
    }
    /** Records that the ink-signed hard copy was handed over, with today's date. */
    markCollected(r, collectedBy, collectedByMobile) {
        return this.d.update("reports", r.id, { collectedAt: Date.now(), collectedBy, collectedByMobile });
    }
    undoCollected(r) {
        return this.d.update("reports", r.id, { collectedAt: 0, collectedBy: "", collectedByMobile: "" });
    }
    saveScanDay(sd) {
        return this.d.set("scanDays", sd.type, { ...sd, weekdays: [...sd.weekdays].sort(), extraDates: [...sd.extraDates].sort(), closedDates: [...sd.closedDates].sort() });
    }
    saveFollowUp(f, staffName) {
        return this.d.set("followUps", f.id || null, { ...strip(f), updatedAt: Date.now(), updatedBy: staffName });
    }
    /** Creates a follow-up request the patient sees in the app and can answer, with documents. */
    async askForFollowUp(a, message, createdBy) {
        if (!message.trim())
            throw new Error("Please write what you'd like to ask.");
        const req = {
            patientId: a.patientId, personId: a.personId, patientName: a.patientName, appointmentId: a.id, reportId: "",
            type: a.type, message: message.trim(), createdBy, createdAt: Date.now(), status: "OPEN", lastReplyAt: 0, lastReplyBy: "",
        };
        await this.d.add("followUpRequests", req);
        await this.notify(a.patientId, Messages.followUpRequestCreated(message));
    }
    async replyFollowUp(r, from, text, file) {
        if (!text.trim() && !file)
            throw new Error("Write a reply or attach a file.");
        const fileUrl = file ? await this.d.saveFile(r.patientId, file) : "";
        const now = Date.now();
        await this.d.addReply(r.id, {
            fromUid: from.uid, fromName: from.name, fromStaff: true, text: text.trim(),
            fileUrl, fileName: file?.name ?? "", mime: file?.mime ?? "", createdAt: now,
        });
        await this.d.update("followUpRequests", r.id, { lastReplyAt: now, lastReplyBy: from.uid });
        await this.notify(r.patientId, ["A reply from the department", `${text.trim() || "We've sent you a file."} You can see it in the app under Follow-up.`]);
    }
    setFollowUpRequestStatus(r, status) {
        return this.d.update("followUpRequests", r.id, { status });
    }
    // ---------- Teleconsultation ----------
    /** Links a doctor card to a staff login. One login belongs to one doctor. */
    async linkDoctor(doc, uid, all) {
        for (const other of all)
            if (other.id !== doc.id && other.uid === uid)
                await this.d.update("doctors", other.id, { uid: "" });
        await this.d.update("doctors", doc.id, { uid });
    }
    async sendMessage(c, from, msg, file) {
        if (c.status !== "OPEN")
            throw new Error("This teleconsultation is closed.");
        const fileUrl = file ? await this.d.saveFile(c.patientId, file) : "";
        const kind = msg.kind ?? "TEXT";
        const createdAt = Date.now();
        await this.d.addMessage(c.id, {
            fromUid: from.uid, fromName: from.name, fromDoctor: true, kind, text: msg.text ?? "", fileUrl,
            fileName: file?.name ?? "", mime: file?.mime ?? "", durationSec: msg.durationSec ?? 0, advice: msg.advice ?? null, createdAt,
        });
        const preview = kind === "VOICE" ? "Voice note" : kind === "ADVICE" ? "Advice" : kind === "FILE" ? (file?.name ?? "File") : (msg.text ?? "").slice(0, 80);
        await this.d.update("consults", c.id, { lastMessageAt: createdAt, lastMessageBy: from.uid, lastMessagePreview: preview });
        await this.notify(c.patientId, kind === "ADVICE" ? Messages.doctorAdvice(c.doctorName) : Messages.doctorReplied(c.doctorName));
    }
    async closeConsult(c, uid) {
        await this.d.update("consults", c.id, { status: "CLOSED", closedAt: Date.now(), closedBy: uid });
        await this.notify(c.patientId, Messages.consultClosed(c.doctorName));
    }
    // ---------- Therapy cycles ----------
    /**
     * Saves a plan and keeps appointments and patient messages in step with it, the same way the
     * staff app does: new dated cycle -> appointment + "date is set"; date moved -> "date has changed";
     * postponed / cancelled -> appointment cancelled + message; done -> appointment completed.
     */
    async saveTherapyPlan(prev, next, staffName) {
        const cycles = [];
        for (const c of next.cycles) {
            const old = prev?.cycles.find((x) => x.number === c.number);
            let cur = { ...c };
            if (cur.status === "PLANNED" && cur.date > 0 && !cur.appointmentId) {
                const appt = {
                    patientId: next.patientId, patientName: next.patientName, type: next.type, dateTime: cur.date, doctorName: "",
                    status: "CONFIRMED", notes: `Cycle ${cur.number} of ${next.totalCycles}`, queueNumber: 0, createdAt: Date.now(),
                    requisitionUrl: "", requisitionName: "", doctorId: "", personId: next.personId, source: "OPD", priorityReason: "", patientConfirmedAt: 0, ...NO_SCAN_DETAILS,
                };
                cur.appointmentId = await this.d.add("appointments", appt);
                await this.notify(next.patientId, Messages.therapyPlanned(next, cur));
            }
            else if (cur.appointmentId && old) {
                if (cur.status === "PLANNED" && cur.date > 0 && old.date !== cur.date) {
                    await this.d.update("appointments", cur.appointmentId, { dateTime: cur.date, status: "CONFIRMED", patientConfirmedAt: 0 });
                    await this.notify(next.patientId, Messages.therapyMoved(next, cur, old.date));
                }
                else if ((cur.status === "POSTPONED" || cur.status === "CANCELLED") && old.status !== cur.status) {
                    await this.d.update("appointments", cur.appointmentId, { status: "CANCELLED" });
                    await this.notify(next.patientId, cur.status === "POSTPONED" ? Messages.therapyPostponed(next, cur) : Messages.therapyCancelled(next, cur));
                    // Like the app: a re-dated cycle later gets a fresh appointment and "date is set".
                    cur = { ...cur, appointmentId: "" };
                }
                else if (cur.status === "DONE" && old.status !== "DONE") {
                    await this.d.update("appointments", cur.appointmentId, { status: "COMPLETED" });
                }
            }
            cycles.push(cur);
        }
        const saved = { ...next, cycles, updatedAt: Date.now(), updatedBy: staffName };
        return this.d.set("therapyPlans", next.id || null, strip(saved));
    }
    askTherapyUpdate(p) {
        return this.notify(p.patientId, Messages.therapyAskUpdate(p));
    }
    saveDoctor(doc) {
        return this.d.set("doctors", doc.id || null, strip(doc));
    }
    removeDoctor(id) {
        return this.d.remove("doctors", id);
    }
    async addHoliday(date, name) {
        const day = Dates.startOfDay(date);
        await this.d.add("holidays", { date: day, name });
        await this.notify("", Messages.holiday(day, name));
    }
    removeHoliday(id) {
        return this.d.remove("holidays", id);
    }
}
