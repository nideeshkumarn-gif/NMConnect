import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from "react";
import { MOBILITY_LABEL, RELATION_LABEL, SEX_LABEL, } from "../model";
import { RANKS } from "../reporterLists";
import { Chips, ComboField, Field } from "./ui";
const SEXES = Object.keys(SEX_LABEL);
const MOBILITIES = Object.keys(MOBILITY_LABEL);
const CATEGORIES = ["SERVICE", "VETERAN", "CIVIL"];
const RELATIONS = Object.keys(RELATION_LABEL);
const CATEGORY_TEXT = { SERVICE: "Serving / family", VETERAN: "Veteran / family", CIVIL: "Civil" };
export const emptyPerson = (over = {}) => ({
    id: "", accountId: "", name: "", sex: "MALE", age: 0, mobility: "WALKING", category: "SERVICE", servingName: "", servingRank: "",
    relation: "SELF", mobile: "", hospitalId: "", createdAt: 0, serviceNumber: "", unit: "", residence: "", travelTime: "", ...over,
});
/** Editable copy of a person, with the same checks as PersonFormState in the app. */
export function usePersonForm(initial) {
    const [p, setP] = useState(initial);
    const [age, setAge] = useState(initial.age > 0 ? String(initial.age) : "");
    const military = p.category !== "CIVIL";
    const ageN = Number(age);
    const valid = !!p.name.trim() && age !== "" && ageN >= 0 && ageN <= 120 && (p.mobile.match(/\d/g)?.length ?? 0) >= 10 && (!military || !!p.servingName.trim());
    const build = () => ({
        ...p, name: p.name.trim(), age: ageN || 0, mobile: p.mobile.trim(), hospitalId: p.hospitalId.trim(),
        servingName: military ? p.servingName.trim() : "", servingRank: military ? p.servingRank.trim() : "",
        // The service number is no longer asked (round 6), but a value already saved is kept.
        serviceNumber: military ? (p.serviceNumber ?? "").trim() : "", unit: military ? p.unit.trim() : "",
        residence: (p.residence ?? "").trim(), travelTime: (p.travelTime ?? "").trim(),
    });
    const set = (k, v) => setP((x) => ({ ...x, [k]: v }));
    return { p, set, age, setAge, military, valid, build };
}
export function PersonFields({ f, askRelation = true }) {
    const { p, set } = f;
    return (_jsxs("div", { className: "stack", children: [_jsx(Field, { label: "Patient's name", children: _jsx("input", { value: p.name, onChange: (e) => set("name", e.target.value), autoComplete: "name" }) }), _jsxs("div", { className: "two", children: [_jsx(Field, { label: "Age", children: _jsx("input", { inputMode: "numeric", value: f.age, onChange: (e) => f.setAge(e.target.value.replace(/\D/g, "").slice(0, 3)) }) }), _jsx(Field, { label: "Mobile number", children: _jsx("input", { type: "tel", inputMode: "tel", autoComplete: "tel", value: p.mobile, onChange: (e) => set("mobile", e.target.value.replace(/[^\d+ ]/g, "").slice(0, 16)) }) })] }), _jsx("span", { className: "field-label", children: "Sex" }), _jsx(Chips, { options: SEXES, value: p.sex, label: (s) => SEX_LABEL[s], onChange: (v) => set("sex", v) }), _jsx("span", { className: "field-label", children: "Present condition" }), _jsx(Chips, { options: MOBILITIES, value: p.mobility, label: (s) => MOBILITY_LABEL[s], onChange: (v) => set("mobility", v) }), _jsx("span", { className: "field-label", children: "Patient is" }), _jsx(Chips, { options: CATEGORIES, value: p.category, label: (s) => CATEGORY_TEXT[s], onChange: (v) => set("category", v) }), f.military && (_jsxs(_Fragment, { children: [_jsx(Field, { label: "Name of serving person / veteran", children: _jsx("input", { value: p.servingName, onChange: (e) => set("servingName", e.target.value) }) }), _jsx(ComboField, { label: "Rank", value: p.servingRank, options: RANKS, onChange: (v) => set("servingRank", v) }), _jsx(Field, { label: "Unit", children: _jsx("input", { value: p.unit, onChange: (e) => set("unit", e.target.value) }) })] })), askRelation && (_jsxs(_Fragment, { children: [_jsx("span", { className: "field-label", children: f.military ? "Patient's relation to them" : "Who is this patient to you?" }), _jsx(Chips, { options: RELATIONS, value: p.relation, label: (s) => RELATION_LABEL[s], onChange: (v) => set("relation", v) })] })), _jsx(Field, { label: "Hospital ID / UHID (if you have one)", children: _jsx("input", { value: p.hospitalId, onChange: (e) => set("hospitalId", e.target.value) }) }), _jsx("h3", { className: "field-group", children: "For visits from home (OPD)" }), _jsx(Field, { label: "Where are you staying now? (town / area)", children: _jsx("input", { value: p.residence ?? "", onChange: (e) => set("residence", e.target.value), autoComplete: "address-level2" }) }), _jsx(Field, { label: "About how long to reach the hospital?", hint: "For example: 30 min, or 2 h", children: _jsx("input", { value: p.travelTime ?? "", onChange: (e) => set("travelTime", e.target.value) }) })] }));
}
export const personFormHint = (military) => `Please fill in the name, age, a 10-digit mobile number${military ? ", and the serving person's name." : "."}`;
