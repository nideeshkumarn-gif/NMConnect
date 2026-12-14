import { useState } from "react";
import { badMobile, mobile10, mobileProblem, typedMobile } from "../mobile";
import {
  MOBILITY_LABEL, Mobility, Person, PersonCategory, RELATION_LABEL, Relation, SEX_LABEL, Sex,
} from "../model";
import { RANKS } from "../reporterLists";
import { Chips, ComboField, Field } from "./ui";

const SEXES = Object.keys(SEX_LABEL) as Sex[];
const MOBILITIES = Object.keys(MOBILITY_LABEL) as Mobility[];
const CATEGORIES: PersonCategory[] = ["SERVICE", "VETERAN", "CIVIL"];
const RELATIONS = Object.keys(RELATION_LABEL) as Relation[];
const CATEGORY_TEXT: Record<PersonCategory, string> = { SERVICE: "Serving", VETERAN: "Veteran", CIVIL: "Civilian" };

export const emptyPerson = (over: Partial<Person> = {}): Person => ({
  id: "", accountId: "", name: "", sex: "MALE", age: 0, mobility: "WALKING", category: "SERVICE", servingName: "", servingRank: "",
  relation: "SELF", mobile: "", hospitalId: "", createdAt: 0, serviceNumber: "", unit: "", residence: "", travelTime: "", ...over,
});

/** Editable copy of a person, with the same checks as PersonFormState in the app. */
export function usePersonForm(initial: Person) {
  const [p, setP] = useState(initial);
  const [age, setAge] = useState(initial.age > 0 ? String(initial.age) : "");
  const military = p.category !== "CIVIL";
  const ageN = Number(age);
  const valid = !!p.name.trim() && age !== "" && ageN >= 0 && ageN <= 120 && !mobileProblem(p.mobile) && (!military || !!p.servingName.trim());
  const build = (): Person => ({
    ...p, name: p.name.trim(), age: ageN || 0, mobile: mobile10(p.mobile), hospitalId: p.hospitalId.trim(),
    servingName: military ? p.servingName.trim() : "", servingRank: military ? p.servingRank.trim() : "",
    // The service number is no longer asked (round 6), but a value already saved is kept.
    serviceNumber: military ? (p.serviceNumber ?? "").trim() : "", unit: military ? p.unit.trim() : "",
    residence: (p.residence ?? "").trim(), travelTime: (p.travelTime ?? "").trim(),
  });
  const set = <K extends keyof Person>(k: K, v: Person[K]) => setP((x) => ({ ...x, [k]: v }));
  return { p, set, age, setAge, military, valid, build };
}

export function PersonFields({ f, askRelation = true }: { f: ReturnType<typeof usePersonForm>; askRelation?: boolean }) {
  const { p, set } = f;
  return (
    <div className="stack">
      <Field label="Patient's name">
        <input value={p.name} onChange={(e) => set("name", e.target.value)} autoComplete="name" />
      </Field>
      <div className="two">
        <Field label="Age">
          <input inputMode="numeric" value={f.age} onChange={(e) => f.setAge(e.target.value.replace(/\D/g, "").slice(0, 3))} />
        </Field>
        <Field label="Mobile number">
          <input type="tel" inputMode="numeric" autoComplete="tel-national" placeholder="10 digits" value={p.mobile} onChange={(e) => set("mobile", typedMobile(e.target.value))} />
          {badMobile(p.mobile) && <small className="warn-text">{mobileProblem(p.mobile)}</small>}
        </Field>
      </div>
      <span className="field-label">Sex</span>
      <Chips options={SEXES} value={p.sex} label={(s) => SEX_LABEL[s]} onChange={(v) => set("sex", v)} />
      <span className="field-label">Present condition</span>
      <Chips options={MOBILITIES} value={p.mobility} label={(s) => MOBILITY_LABEL[s]} onChange={(v) => set("mobility", v)} />
      <span className="field-label">Patient is</span>
      <Chips options={CATEGORIES} value={p.category} label={(s) => CATEGORY_TEXT[s]} onChange={(v) => set("category", v)} />
      {f.military && (
        <>
          <Field label="Name of serving person / veteran">
            <input value={p.servingName} onChange={(e) => set("servingName", e.target.value)} />
          </Field>
          <ComboField label="Rank" value={p.servingRank} options={RANKS} onChange={(v) => set("servingRank", v)} />
          <Field label="Unit"><input value={p.unit} onChange={(e) => set("unit", e.target.value)} /></Field>
        </>
      )}
      {askRelation && (
        <>
          <span className="field-label">{f.military ? "Patient's relation to them" : "Who is this patient to you?"}</span>
          <Chips options={RELATIONS} value={p.relation} label={(s) => RELATION_LABEL[s]} onChange={(v) => set("relation", v)} />
        </>
      )}
      <Field label="Hospital ID / UHID (if you have one)">
        <input value={p.hospitalId} onChange={(e) => set("hospitalId", e.target.value)} />
      </Field>
      <h3 className="field-group">For visits from home (OPD)</h3>
      <Field label="Where are you staying now? (town / area)">
        <input value={p.residence ?? ""} onChange={(e) => set("residence", e.target.value)} autoComplete="address-level2" />
      </Field>
      <Field label="About how long to reach the hospital?" hint="For example: 30 min, or 2 h">
        <input value={p.travelTime ?? ""} onChange={(e) => set("travelTime", e.target.value)} />
      </Field>
    </div>
  );
}

export const personFormHint = (military: boolean) =>
  `Please fill in the name, age, a 10-digit mobile number${military ? ", and the serving person's name." : "."}`;
