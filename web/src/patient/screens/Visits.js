import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from "react";
import { CATEGORY_LABEL, DAY_NAMES, Dates, RELATION_LABEL, REQUEST_STATUS_LABEL, NO_SCAN_DETAILS, PET_CATEGORY_LABEL, SERVICE_TYPES, isoWeekday, serviceLabel, } from "../../model";
import { isActive } from "../actions";
import { addToCalendar } from "../calendar";
import { pickFile, toLocalFile } from "../files";
import { PrepGuide } from "../guides";
import { back, go } from "../router";
import { useApp } from "../store";
import { GAMMA_INDICATIONS, PET_INDICATIONS, REFERRER_RANKS, SPECIALITIES } from "../../reporterLists";
import { Bullets, Card, Chips, ComboField, DayPicker, Empty, Field, Muted, Row, SectionTitle, StatusChip, Title, useFileViewer } from "../ui";
import { rebookPath, SlotOffers } from "./Home";
const isScanType = (t) => ["PET", "GAMMA"].includes(SERVICE_TYPES[t].category);
const whenText = (a) => (a.dateTime > 0 ? Dates.dateTime(a.dateTime) : "Date to be planned");
const typesOf = (c) => Object.keys(SERVICE_TYPES).filter((t) => SERVICE_TYPES[t].category === c);
const SLOTS = [[8, 30], [9, 30], [10, 30], [11, 30], [12, 30], [14, 0], [15, 0]];
const slotLabel = ([h, m]) => Dates.time(new Date(2000, 0, 1, h, m).getTime());
function AppointmentCard({ a, pendingRequest }) {
    const { doctors } = useApp();
    const files = useFileViewer();
    const planned = a.dateTime > 0;
    const scan = isScanType(a.type);
    const doc = a.type === "OPD_CONSULT" ? doctors.find((d) => d.id === a.doctorId || d.name === a.doctorName) : undefined;
    return (_jsxs(Card, { children: [_jsx(Title, { children: serviceLabel(a.type) }), a.patientName && _jsxs(Muted, { children: ["For ", a.patientName] }), _jsx("p", { children: whenText(a) }), a.doctorName && _jsxs(Muted, { children: ["With ", a.doctorName] }), isActive(a) && a.type === "OPD_CONSULT" && (_jsxs(_Fragment, { children: [doc && !doc.availableToday && _jsxs("p", { className: "warn-text", children: [doc.name, " is not available", doc.note ? ` (${doc.note})` : "", "."] }), _jsxs(Row, { children: [_jsx("button", { className: "btn-text", onClick: () => go(`otherdoctor/${a.id}`), children: "See another doctor" }), _jsx("button", { className: "btn-text", onClick: () => go("newconsult"), children: "Teleconsult instead" })] })] })), scan && a.source !== "OPD" && _jsxs(Muted, { children: ["Patient in ", a.source === "ICU" ? "ICU" : "Ward", a.priorityReason ? ` · ${a.priorityReason}` : ""] }), isActive(a) && planned && a.patientConfirmedAt > 0 && _jsx("p", { className: "ok-text", children: "You've confirmed you'll come \u2713" }), a.notes && _jsx(Muted, { children: a.notes }), scan && !planned && a.status === "REQUESTED" && (_jsx(Muted, { children: "We have your request. We'll plan the best date and let you know here. For some scans we wait until a few patients need the same test, so the medicine can be prepared for everyone together." })), _jsx(StatusChip, { status: a.status }), a.requisitionUrl && _jsx("button", { className: "btn-text", onClick: () => files.open(a.requisitionUrl), children: "View requisition form" }), isActive(a) && (_jsxs(Row, { children: [_jsx("button", { className: "btn-text", onClick: () => go(`prep/${a.type}`), children: "How to prepare" }), planned && a.status !== "REQUESTED" && _jsx("button", { className: "btn-text", onClick: () => addToCalendar(a), children: "Add to Calendar" }), pendingRequest
                        ? _jsx("button", { className: "btn-text", disabled: true, children: "We're looking at your request" })
                        : _jsx("button", { className: "btn-text", onClick: () => go(`change/${a.id}`), children: planned ? "Need to change it?" : "Cancel request" })] })), (a.status === "CANCELLED" || a.status === "NO_SHOW") && (_jsxs(_Fragment, { children: [_jsx(Muted, { children: "We'd be glad to see you at another time." }), _jsx("button", { className: "btn-text", onClick: () => go(rebookPath(a)), children: "Find a new time" })] })), files.view] }));
}
export function VisitsScreen() {
    const { appointments, requests, loaded } = useApp();
    const pending = new Set(requests.filter((r) => r.status === "PENDING").map((r) => r.appointmentId));
    const active = appointments.filter(isActive);
    const past = appointments.filter((a) => !isActive(a)).reverse();
    return (_jsxs("div", { className: "screen", children: [_jsx("button", { className: "btn btn-wide", onClick: () => go("book"), children: "Book a visit" }), _jsx(SlotOffers, {}), _jsx(SectionTitle, { children: "Upcoming" }), loaded && !active.length && _jsx(Empty, { children: "Nothing coming up. Whenever you need us, we're here." }), active.map((a) => _jsx(AppointmentCard, { a: a, pendingRequest: pending.has(a.id) }, a.id)), requests.length > 0 && (_jsxs(_Fragment, { children: [_jsx(SectionTitle, { children: "Your requests" }), requests.map((r) => (_jsxs(Card, { children: [_jsxs(Title, { children: [KIND_TEXT[r.kind], ": ", r.appointmentLabel] }), r.preferredDate > 0 && _jsxs(Muted, { children: ["Preferred date: ", Dates.date(r.preferredDate)] }), r.newDoctorName && _jsxs(Muted, { children: ["Doctor: ", r.newDoctorName] }), r.reason && _jsxs(Muted, { children: ["Reason: ", r.reason] }), _jsx("p", { className: "accent-text", children: REQUEST_STATUS_LABEL[r.status] }), r.staffNote && _jsxs(Muted, { children: ["From us: ", r.staffNote] })] }, r.id)))] })), past.length > 0 && (_jsxs(_Fragment, { children: [_jsx(SectionTitle, { children: "Past" }), past.map((a) => _jsx(AppointmentCard, { a: a, pendingRequest: false }, a.id))] }))] }));
}
const BOOKABLE = ["PET", "GAMMA", "OPD"];
export function BookScreen({ typeArg }) {
    const { people } = useApp();
    const initial = typeArg && typeArg in SERVICE_TYPES && SERVICE_TYPES[typeArg].category !== "THERAPY" ? typeArg : null;
    const [category, setCategory] = useState(initial ? SERVICE_TYPES[initial].category : "PET");
    const [type, setType] = useState(initial);
    const [personId, setPersonId] = useState(null);
    const person = people.find((p) => p.id === personId) ?? people[0];
    return (_jsxs("div", { className: "screen", children: [_jsxs("div", { children: [_jsx("h1", { className: "screen-h1", children: "How can we help?" }), _jsx(Muted, { children: "Therapy is planned with you by your doctor after a consultation." })] }), _jsx(SectionTitle, { children: "Who is this for?" }), _jsx(Chips, { options: people, value: person, onChange: (p) => setPersonId(p.id), label: (p) => p.name + (p.relation !== "SELF" && p.id ? ` (${RELATION_LABEL[p.relation]})` : "") }), _jsx("button", { className: "btn-text", onClick: () => go("person/new"), children: "+ Add another patient" }), _jsx(SectionTitle, { children: "What do you need?" }), _jsx(Chips, { options: BOOKABLE, value: category, label: (c) => CATEGORY_LABEL[c], onChange: (c) => { setCategory(c); setType(c === "OPD" ? "OPD_CONSULT" : null); } }), !person ? _jsx(Muted, { children: "Please add the patient's details first." })
                : category === "OPD" ? _jsx(OpdBooking, { person: person })
                    : (_jsxs(_Fragment, { children: [_jsx(Chips, { options: typesOf(category), value: type, label: serviceLabel, onChange: setType }), _jsx(ScanRequest, { type: type, person: person })] })), type && type !== "OPD_CONSULT" && (_jsxs(_Fragment, { children: [_jsx(SectionTitle, { children: "What to expect" }), _jsx("p", { children: PrepGuide.whatToExpect(type) }), _jsx(SectionTitle, { children: "How to prepare" }), _jsx(Bullets, { items: PrepGuide.forType(type) })] }))] }));
}
function ScanRequest({ type, person }) {
    const { act, run, busy } = useApp();
    const [form, setForm] = useState(null);
    const [notes, setNotes] = useState("");
    const [source, setSource] = useState("OPD");
    const [priority, setPriority] = useState("");
    const [details, setDetails] = useState(NO_SCAN_DETAILS);
    const setD = (k, v) => setDetails((d) => ({ ...d, [k]: v }));
    const pet = !!type && SERVICE_TYPES[type].category === "PET";
    const first = person.name.split(" ")[0];
    const attach = async (accept, capture = false) => {
        const f = await pickFile(accept, capture);
        if (!f)
            return;
        const r = await run(() => toLocalFile(f));
        if (r)
            setForm(r.value);
    };
    return (_jsxs("div", { className: "stack", children: [(!person.id || person.age <= 0) && (_jsxs(Card, { highlight: true, onClick: () => go(`person/${person.id || "self"}`), children: [_jsxs(Title, { children: ["Please add ", first, "'s details first"] }), _jsx(Muted, { children: "Age, sex and service details help us plan the scan. Tap here." })] })), _jsxs(Card, { children: [_jsx(Title, { children: "How scan booking works" }), _jsx(Bullets, { items: [
                            "Send us a photo or PDF of your doctor's requisition form.",
                            "We plan the date for you. For some scans we wait until a few patients need the same test, so the medicine can be prepared for everyone together.",
                            "We'll tell you the date and time here in the app, with simple steps to prepare.",
                            "If a time opens up earlier because someone cancels, we'll offer it to you.",
                        ] })] }), _jsxs(Row, { children: [_jsx("button", { className: "btn", disabled: busy, onClick: () => attach("image/*", true), children: "Photo of form" }), _jsx("button", { className: "btn-outline", disabled: busy, onClick: () => attach("image/*"), children: "From photos" }), _jsx("button", { className: "btn-outline", disabled: busy, onClick: () => attach("application/pdf"), children: "PDF" })] }), form && _jsxs("p", { className: "ok-text", children: ["Attached: ", form.name, " \u2713"] }), _jsxs("span", { className: "field-label", children: ["Where is ", first, " now?"] }), _jsx(Chips, { options: ["OPD", "WARD", "ICU"], value: source, onChange: setSource, label: (s) => (s === "OPD" ? "At home (OPD)" : `Admitted in ${s === "ICU" ? "ICU" : "Ward"}`) }), _jsx(Field, { label: "Any reason it is urgent? (optional)", hint: "For example: surgery planned, chemotherapy due, admitted and waiting.", children: _jsx("input", { value: priority, onChange: (e) => setPriority(e.target.value) }) }), type && (_jsxs(_Fragment, { children: [_jsx("h3", { className: "field-group", children: "About the scan (if you know; you can copy from the doctor's form)" }), pet && (_jsxs(_Fragment, { children: [_jsx("span", { className: "field-label", children: "Category" }), _jsx(Chips, { options: Object.keys(PET_CATEGORY_LABEL), value: details.petCategory || null, label: (c) => PET_CATEGORY_LABEL[c], onChange: (c) => setD("petCategory", details.petCategory === c ? "" : c) })] })), _jsx(Field, { label: "Diagnosis", children: _jsx("input", { value: details.diagnosis, onChange: (e) => setD("diagnosis", e.target.value) }) }), _jsx(ComboField, { label: "Indication", value: details.indication, options: pet ? PET_INDICATIONS : GAMMA_INDICATIONS, onChange: (v) => setD("indication", v) }), _jsx(Field, { label: "Referring doctor", children: _jsx("input", { value: details.referrerName, onChange: (e) => setD("referrerName", e.target.value) }) }), _jsxs("div", { className: "two", children: [_jsx(ComboField, { label: "Referrer rank", value: details.referrerRank, options: REFERRER_RANKS, onChange: (v) => setD("referrerRank", v) }), _jsx(Field, { label: "Previous scan ID", children: _jsx("input", { value: details.previousScanId, onChange: (e) => setD("previousScanId", e.target.value) }) })] }), _jsx(ComboField, { label: "Referrer speciality", value: details.referrerSpeciality, options: SPECIALITIES, onChange: (v) => setD("referrerSpeciality", v) })] })), _jsx(Field, { label: "Anything else we should know? (optional)", children: _jsx("textarea", { rows: 2, value: notes, onChange: (e) => setNotes(e.target.value) }) }), _jsx("button", { className: "btn btn-wide", disabled: busy || !type || !form, onClick: async () => {
                    if (type && form && await run(() => act.requestScan(person, type, form, notes.trim(), source, priority, details), "Thank you, we have your request. We'll let you know the date here."))
                        back("visits");
                }, children: busy ? "Sending…" : "Send my request" }), !type ? _jsx(Muted, { children: "Choose the scan your doctor asked for." }) : !form && _jsx(Muted, { children: "Please attach the requisition form to continue." })] }));
}
function OpdBooking({ person }) {
    const { doctors, holidays, act, run, busy } = useApp();
    const [doctorId, setDoctorId] = useState(null);
    const [date, setDate] = useState(null);
    const [slot, setSlot] = useState(null);
    const [notes, setNotes] = useState("");
    const doctor = doctors.find((d) => d.id === doctorId);
    return (_jsxs("div", { className: "stack", children: [_jsx(SectionTitle, { children: "Which doctor would you like to see?" }), !doctors.length && _jsx(Muted, { children: "Our doctor list is being updated. Please call us to book." }), doctors.map((d) => (_jsxs(Card, { highlight: d.id === doctorId, onClick: () => { setDoctorId(d.id); setDate(null); }, children: [_jsx(Title, { children: d.name }), d.designation && _jsx(Muted, { children: d.designation }), _jsxs(Muted, { children: ["OPD: ", [...d.opdDays].sort().map((x) => DAY_NAMES[x - 1]).join(", "), " \u00B7 ", d.hours] }), !d.availableToday && d.note && _jsx(Muted, { children: d.note })] }, d.id))), doctor && (_jsxs(_Fragment, { children: [_jsx(SectionTitle, { children: "When would you like to come?" }), _jsx(DayPicker, { value: date, onChange: setDate, selectable: (d) => new Date(d).getDay() !== 0 && doctor.opdDays.includes(isoWeekday(d)) && !holidays.some((h) => Dates.sameDay(h.date, d)) }), _jsxs(Muted, { children: ["Only ", doctor.name, "'s OPD days can be chosen."] }), _jsx(Chips, { options: SLOTS, value: slot, label: slotLabel, onChange: setSlot }), _jsx(Field, { label: "Anything we should know? (optional)", children: _jsx("textarea", { rows: 2, value: notes, onChange: (e) => setNotes(e.target.value) }) }), _jsx("button", { className: "btn btn-wide", disabled: busy || date === null || !slot, onClick: async () => {
                            if (date !== null && slot && await run(() => act.requestOpd(person, Dates.at(date, slot[0], slot[1]), doctor, notes.trim(), holidays), "Thank you, we have your request. We'll confirm it here."))
                                back("visits");
                        }, children: busy ? "Sending…" : "Send my request" })] }))] }));
}
const KIND_TEXT = { RESCHEDULE: "Reschedule", UNABLE_TO_COME: "Unable to come", CANCEL: "Cancel", CHANGE_DOCTOR: "See another doctor" };
export function ChangeScreen({ id, initial = "RESCHEDULE" }) {
    const { appointments, doctors, holidays, act, run, busy } = useApp();
    const a = appointments.find((x) => x.id === id);
    const [kind, setKind] = useState(initial);
    const [newDoctorId, setNewDoctorId] = useState(null);
    const [date, setDate] = useState(null);
    const [reason, setReason] = useState("");
    if (!a)
        return _jsx("div", { className: "screen", children: _jsx(Muted, { children: "Loading\u2026" }) });
    const planned = a.dateTime > 0;
    const scan = isScanType(a.type);
    const isOpd = a.type === "OPD_CONSULT";
    const kinds = planned ? ["RESCHEDULE", "UNABLE_TO_COME", "CANCEL", "CHANGE_DOCTOR"].filter((k) => k !== "CHANGE_DOCTOR" || isOpd) : ["CANCEL"];
    const k = kinds.includes(kind) ? kind : kinds[0];
    const others = doctors.filter((d) => d.id !== a.doctorId && d.name !== a.doctorName);
    const newDoctor = others.find((d) => d.id === newDoctorId) ?? null;
    const ok = (k !== "RESCHEDULE" || scan || date !== null) && (k !== "CHANGE_DOCTOR" || !!newDoctor);
    return (_jsxs("div", { className: "screen", children: [_jsxs(Card, { children: [_jsx(Title, { children: serviceLabel(a.type) }), _jsx("p", { children: whenText(a) })] }), _jsx(Muted, { children: "Life happens, and that's okay. Let us know what works for you." }), _jsx(SectionTitle, { children: "What would you like to do?" }), _jsx(Chips, { options: kinds, value: k, label: (x) => KIND_TEXT[x], onChange: setKind }), k === "RESCHEDULE" && !scan && (_jsxs(_Fragment, { children: [_jsx("span", { className: "field-label", children: "Preferred new date" }), _jsx(DayPicker, { value: date, onChange: setDate, weeks: 8, selectable: (d) => new Date(d).getDay() !== 0 && !holidays.some((h) => Dates.sameDay(h.date, d)) })] })), k === "RESCHEDULE" && scan && _jsx(Muted, { children: "No problem. We'll plan a new date for you and let you know here." }), k === "CHANGE_DOCTOR" && (_jsxs(_Fragment, { children: [_jsx(Muted, { children: "Same day and time, with another doctor. If you'd rather not travel, you can also ask for a teleconsultation." }), others.map((d) => (_jsxs(Card, { highlight: d.id === newDoctorId, onClick: () => setNewDoctorId(d.id), children: [_jsx(Title, { children: d.name }), _jsx(Muted, { children: [d.designation, d.availableToday ? "" : d.note].filter(Boolean).join(" · ") })] }, d.id)))] })), k === "UNABLE_TO_COME" && _jsx(Muted, { children: "Thank you for telling us. It lets us offer the slot (and the medicine prepared for it) to someone else, and we'll happily find you another time." }), _jsx(Field, { label: "Would you like to tell us why? (optional)", children: _jsx("textarea", { rows: 2, value: reason, onChange: (e) => setReason(e.target.value) }) }), _jsx("button", { className: "btn btn-wide", disabled: busy || !ok, onClick: async () => {
                    if (await run(() => act.submitChange(a, k, k === "RESCHEDULE" && date !== null ? date : 0, reason.trim(), k === "CHANGE_DOCTOR" ? newDoctor : null), "Thank you, we'll look at it soon"))
                        back("visits");
                }, children: k === "CHANGE_DOCTOR" ? "Ask to see this doctor" : `Send ${KIND_TEXT[k].toLowerCase()} request` }), _jsx(Muted, { children: "No need to worry. We'll look at your request soon and let you know here in the app." })] }));
}
