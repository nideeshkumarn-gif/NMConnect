import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from "react";
import { useApp, useCollection } from "../data";
import { Dates, MOBILITY_LABEL, NO_SCAN_DETAILS, PERSON_CATEGORY_LABEL, RELATION_LABEL, PET_CATEGORY_LABEL, SERVICE_TYPES, SEX_LABEL, serviceLabel, } from "../model";
import { GAMMA_INDICATIONS, PET_INDICATIONS, RANKS, REFERRER_RANKS, SPECIALITIES } from "../reporterLists";
import { Modal, Muted, PriorityFields } from "../ui";
import { isFor, usePeople } from "./Patients";
/** Worklist columns the reporting apps want, and whether this patient/scan still lacks them. */
export function missingDetails(a, p) {
    const miss = [];
    if (!p || !p.age)
        miss.push("age");
    if (!p || p.sex === "OTHER")
        miss.push("sex");
    if (!p?.mobile)
        miss.push("mobile");
    if (!a.diagnosis)
        miss.push("diagnosis");
    if (!a.indication && !a.priorityReason)
        miss.push("indication");
    if (!a.referrerName)
        miss.push("referring doctor");
    if (SERVICE_TYPES[a.type]?.category === "PET" && !a.petCategory)
        miss.push("category");
    return miss;
}
export function MissingTag({ a, p }) {
    const miss = missingDetails(a, p);
    if (!miss.length)
        return null;
    return _jsxs("span", { className: "chip chip-requested", title: `Missing: ${miss.join(", ")}`, children: [miss.length, " missing"] });
}
const blankPerson = () => ({
    id: "", accountId: "", name: "", sex: "OTHER", age: 0, mobility: "WALKING", category: "SERVICE", servingName: "", servingRank: "",
    relation: "SELF", mobile: "", hospitalId: "", createdAt: 0, serviceNumber: "", unit: "",
});
/** Patient and scan fields, laid out like the reporters' worklist form. */
function Fields({ type, p, setP, d, setD }) {
    const pet = SERVICE_TYPES[type].category === "PET";
    const txt = (k) => (e) => setP({ ...p, [k]: e.target.value });
    const det = (k) => (e) => setD({ ...d, [k]: e.target.value });
    const need = (v) => (!v ? "need" : "");
    return (_jsxs(_Fragment, { children: [_jsx("datalist", { id: "dl-ranks", children: RANKS.map((x) => _jsx("option", { value: x }, x)) }), _jsx("datalist", { id: "dl-ref-ranks", children: REFERRER_RANKS.map((x) => _jsx("option", { value: x }, x)) }), _jsx("datalist", { id: "dl-spec", children: SPECIALITIES.map((x) => _jsx("option", { value: x }, x)) }), _jsx("datalist", { id: "dl-ind", children: (pet ? PET_INDICATIONS : GAMMA_INDICATIONS).map((x) => _jsx("option", { value: x }, x)) }), _jsx("h3", { className: "form-h", children: "Patient" }), _jsxs("div", { className: "grid3", children: [_jsxs("label", { className: "field", children: [_jsx("span", { children: "Patient name" }), _jsx("input", { className: need(p.name), value: p.name, onChange: txt("name") })] }), _jsxs("label", { className: "field", children: [_jsx("span", { children: "Age (years)" }), _jsx("input", { className: need(p.age), type: "number", min: 0, max: 120, value: p.age || "", onChange: (e) => setP({ ...p, age: Number(e.target.value) || 0 }) })] }), _jsxs("label", { className: "field", children: [_jsx("span", { children: "Relation" }), _jsx("select", { value: p.relation, onChange: (e) => setP({ ...p, relation: e.target.value }), children: Object.keys(RELATION_LABEL).map((r) => _jsx("option", { value: r, children: RELATION_LABEL[r] }, r)) })] }), _jsxs("label", { className: "field", children: [_jsx("span", { children: "Sex" }), _jsx("select", { className: p.sex === "OTHER" ? "need" : "", value: p.sex, onChange: (e) => setP({ ...p, sex: e.target.value }), children: Object.keys(SEX_LABEL).map((x) => _jsx("option", { value: x, children: x === "OTHER" ? "Not set / other" : SEX_LABEL[x] }, x)) })] }), _jsxs("label", { className: "field", children: [_jsx("span", { children: "Mobile" }), _jsx("input", { className: need(p.mobile), inputMode: "tel", value: p.mobile, onChange: txt("mobile") })] }), _jsxs("label", { className: "field", children: [_jsx("span", { children: "Serving / Veteran" }), _jsx("select", { value: p.category, onChange: (e) => setP({ ...p, category: e.target.value }), children: Object.keys(PERSON_CATEGORY_LABEL).map((c) => _jsx("option", { value: c, children: PERSON_CATEGORY_LABEL[c] }, c)) })] }), _jsxs("label", { className: "field", children: [_jsx("span", { children: "Rank" }), _jsx("input", { list: "dl-ranks", value: p.servingRank, onChange: txt("servingRank") })] }), _jsxs("label", { className: "field", children: [_jsx("span", { children: "Ser/Vet name" }), _jsx("input", { value: p.servingName, onChange: txt("servingName"), placeholder: p.relation === "SELF" ? p.name : "" })] }), _jsxs("label", { className: "field", children: [_jsx("span", { children: "Unit" }), _jsx("input", { value: p.unit, onChange: txt("unit") })] }), _jsxs("label", { className: "field", children: [_jsx("span", { children: "Hospital ID" }), _jsx("input", { value: p.hospitalId, onChange: txt("hospitalId") })] }), _jsxs("label", { className: "field", children: [_jsx("span", { children: "Current residence" }), _jsx("input", { value: p.residence ?? "", onChange: txt("residence"), placeholder: "e.g. Barrackpore" })] }), _jsxs("label", { className: "field", children: [_jsx("span", { children: "Time to reach hospital" }), _jsx("input", { value: p.travelTime ?? "", onChange: txt("travelTime"), placeholder: "e.g. 2 hours" })] }), _jsxs("label", { className: "field", children: [_jsx("span", { children: "Mobility" }), _jsx("select", { value: p.mobility, onChange: (e) => setP({ ...p, mobility: e.target.value }), children: Object.keys(MOBILITY_LABEL).map((m) => _jsx("option", { value: m, children: MOBILITY_LABEL[m] }, m)) })] })] }), _jsx("h3", { className: "form-h", children: "Scan" }), _jsxs("div", { className: "grid3", children: [_jsxs("label", { className: "field", children: [_jsx("span", { children: "Referrer rank" }), _jsx("input", { list: "dl-ref-ranks", value: d.referrerRank, onChange: det("referrerRank") })] }), _jsxs("label", { className: "field", children: [_jsx("span", { children: "Referring doctor" }), _jsx("input", { className: need(d.referrerName), value: d.referrerName, onChange: det("referrerName") })] }), _jsxs("label", { className: "field", children: [_jsx("span", { children: "Referrer speciality" }), _jsx("input", { list: "dl-spec", value: d.referrerSpeciality, onChange: det("referrerSpeciality") })] }), _jsxs("label", { className: "field", children: [_jsx("span", { children: "Diagnosis" }), _jsx("input", { className: need(d.diagnosis), value: d.diagnosis, onChange: det("diagnosis") })] }), _jsxs("label", { className: "field", children: [_jsx("span", { children: "Indication" }), _jsx("input", { list: "dl-ind", className: need(d.indication), value: d.indication, onChange: det("indication") })] }), _jsxs("label", { className: "field", children: [_jsx("span", { children: "Previous scan ID" }), _jsx("input", { value: d.previousScanId, onChange: det("previousScanId") })] }), pet && (_jsxs("label", { className: "field", children: [_jsx("span", { children: "Category" }), _jsxs("select", { className: need(d.petCategory), value: d.petCategory, onChange: (e) => setD({ ...d, petCategory: e.target.value }), children: [_jsx("option", { value: "", children: "Not set" }), Object.keys(PET_CATEGORY_LABEL).map((c) => _jsx("option", { value: c, children: PET_CATEGORY_LABEL[c] }, c))] })] }))] })] }));
}
const pickDetails = (a) => ({
    diagnosis: a.diagnosis, indication: a.indication, referrerName: a.referrerName, referrerRank: a.referrerRank,
    referrerSpeciality: a.referrerSpeciality, previousScanId: a.previousScanId, petCategory: a.petCategory,
});
/** Fill in what the reporting worklist needs for one planned patient. */
export function DetailsDialog({ a, onClose }) {
    const { people, loading } = usePeople();
    if (loading)
        return _jsx(Modal, { title: `Details: ${a.patientName}`, onClose: onClose, children: _jsx(Muted, { children: "Loading\u2026" }) });
    return _jsx(DetailsForm, { a: a, found: people.find((x) => isFor(a, x)), onClose: onClose });
}
function DetailsForm({ a, found, onClose }) {
    const { staff, run, busy } = useApp();
    const [p, setP] = useState(() => found ?? { ...blankPerson(), accountId: a.patientId, name: a.patientName });
    const [d, setD] = useState(() => pickDetails(a));
    const [source, setSource] = useState(a.source);
    return (_jsxs(Modal, { title: `Details: ${a.patientName}`, onClose: onClose, children: [_jsxs(Muted, { children: [serviceLabel(a.type), " \u00B7 ", Dates.dateTime(a.dateTime), ". These go into the worklist for the reporting app. Empty boxes are outlined."] }), _jsx(Fields, { type: a.type, p: p, setP: setP, d: d, setD: setD }), _jsxs("div", { className: "field", children: [_jsx("span", { children: "Patient is from" }), _jsx("div", { className: "chips", children: ["OPD", "WARD", "ICU"].map((s) => (_jsx("button", { type: "button", className: `choice ${source === s ? "on" : ""}`, onClick: () => setSource(s), children: s === "OPD" ? "OPD" : s === "WARD" ? "Ward" : "ICU" }, s))) })] }), _jsxs("div", { className: "modal-actions", children: [_jsx("button", { className: "btn-outline", onClick: onClose, children: "Cancel" }), _jsx("button", { disabled: busy || !p.name.trim(), onClick: async () => { if (await run(() => staff.saveDetails(a, p, d, source), "Details saved."))
                            onClose(); }, children: "Save" })] })] }));
}
/** Adds a patient by hand to a scan day, for patients who don't use the app. */
export function AddPatientDialog({ type, day, onClose }) {
    const { staff, run, busy } = useApp();
    const { people } = usePeople();
    const { rows: holidays } = useCollection("holidays");
    const [existing, setExisting] = useState("");
    const [p, setP] = useState(blankPerson);
    const [d, setD] = useState(NO_SCAN_DETAILS);
    const [time, setTime] = useState("09:00");
    const [source, setSource] = useState("OPD");
    const [reason, setReason] = useState("");
    const sorted = [...people].filter((x) => x.id).sort((x, y) => x.name.localeCompare(y.name));
    const [hh, mm] = time.split(":").map(Number);
    return (_jsxs(Modal, { title: `Add a patient: ${serviceLabel(type)}, ${Dates.date(day)}`, onClose: onClose, children: [_jsxs("div", { className: "row", style: { marginTop: 0 }, children: [_jsxs("label", { className: "field", style: { margin: 0, flex: 1 }, children: [_jsx("span", { children: "Patient" }), _jsxs("select", { value: existing, onChange: (e) => {
                                    setExisting(e.target.value);
                                    const x = sorted.find((y) => y.id === e.target.value);
                                    setP(x ?? blankPerson());
                                }, children: [_jsx("option", { value: "", children: "New patient (no app account)" }), sorted.map((x) => _jsxs("option", { value: x.id, children: [x.name, x.serviceNumber ? ` · ${x.serviceNumber}` : "", x.mobile ? ` · ${x.mobile}` : ""] }, x.id))] })] }), _jsxs("label", { className: "field", style: { margin: 0 }, children: [_jsx("span", { children: "Time" }), _jsx("input", { type: "time", value: time, onChange: (e) => setTime(e.target.value) })] })] }), _jsx(Fields, { type: type, p: p, setP: setP, d: d, setD: setD }), _jsx(PriorityFields, { source: source, reason: reason, onSource: setSource, onReason: setReason }), _jsxs("div", { className: "modal-actions", children: [_jsx("button", { className: "btn-outline", onClick: onClose, children: "Cancel" }), _jsxs("button", { disabled: busy || !p.name.trim(), onClick: async () => {
                            const at = Dates.at(day, hh || 0, mm || 0);
                            const ok = await run(async () => {
                                if (p.id)
                                    await staff.savePerson(p); // keep edits to an existing profile
                                await staff.addPatientForScan(p, type, at, source, reason, d, holidays);
                            }, `${p.name} added.`);
                            if (ok)
                                onClose();
                        }, children: ["Add to ", Dates.date(day)] })] })] }));
}
