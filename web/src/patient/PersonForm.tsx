import { useState } from "react";
import { badMobile, mobile10, mobileProblem, typedMobile } from "../mobile";
import {
  MOBILITY_LABEL, Mobility, Person, PersonCategory, RELATION_LABEL, Relation, SEX_LABEL, Sex,
} from "../model";
import { RANKS } from "../reporterLists";
import { Chips, ComboField, Field } from "./ui";
import { nameIsServingName, typedName, withCategory, withName, withRelation } from "../names";

const SEXES = Object.keys(SEX_LABEL) as Sex[];
const MOBILITIES = Object.keys(MOBILITY_LABEL) as Mobility[];
const CATEGORIES: PersonCategory[] = ["SERVICE", "VETERAN", "CIVIL"];
const RELATIONS = Object.keys(RELATION_LABEL) as Relation[];
const CATEGORY_TEXT: Record<PersonCategory, string> = { SERVICE: "Serving", VETERAN: "Veteran", CIVIL: "Civilian" };

export const emptyPerson = (over: Partial<Person> = {}): Person => ({
  id: "", accountId: "", name: "", sex: "MALE", age: 0, mobility: "WALKING", category: "SERVICE", servingName: "", servingRank: "",
  relation: "SELF", mobile: "", hospitalId: "", createdAt: 0, serviceNumber: "", unit: "", residence: "", travelTime: "", ...over,
});

/**
 * Editable copy of a person, with the same checks as PersonFormState in the app. [check] is called when Save is
 * pressed: it says whether the details can be saved and, if not, turns on the red marks for the missing boxes.
 */
export function usePersonForm(initial: Person) {
  const [p, setP] = useState(initial);
  const [age, setAge] = useState(initial.age > 0 ? String(initial.age) : "");
  const [showMissing, setShowMissing] = useState(false);
  const military = p.category !== "CIVIL";
  const sameName = nameIsServingName(p);
  const ageN = Number(age);
  const missing = {
    name: !p.name.trim(),
    age: age === "" || !(ageN >= 0 && ageN <= 120),
    mobile: !!mobileProblem(p.mobile),
    servingName: military && !sameName && !p.servingName.trim(),
  };
  const valid = !missing.name && !missing.age && !missing.mobile && !missing.servingName;
  const check = () => { setShowMissing(!valid); return valid; };
  const build = (): Person => ({
    ...p, name: p.name.trim(), age: ageN || 0, mobile: mobile10(p.mobile), hospitalId: p.hospitalId.trim(),
    servingName: sameName ? p.name.trim() : military ? p.servingName.trim() : "", servingRank: military ? p.servingRank.trim() : "",
    // The service number is no longer asked (round 6), but a value already saved is kept.
    serviceNumber: military ? (p.serviceNumber ?? "").trim() : "", unit: military ? p.unit.trim() : "",
    residence: (p.residence ?? "").trim(), travelTime: (p.travelTime ?? "").trim(),
  });
  const set = <K extends keyof Person>(k: K, v: Person[K]) => setP((x) => ({ ...x, [k]: v }));
  return { p, setP, set, age, setAge, military, sameName, valid, missing, showMissing, check, build };
}

/**
 * The order follows how people answer: who the patient is (which fills in the sex, and for Self copies the name to the
 * serving person's name), the patient's name, the serving person's details, then age, mobile, sex and condition.
 */
export function PersonFields({ f, askRelation = true }: { f: ReturnType<typeof usePersonForm>; askRelation?: boolean }) {
  const { p, set, setP } = f;
  const red = (miss: boolean) => (f.showMissing && miss ? "missing" : undefined);
  return (
    <div className="stack">
      <span className="field-label">Patient is</span>
      <Chips options={CATEGORIES} value={p.category} label={(s) => CATEGORY_TEXT[s]} onChange={(v) => setP((x) => withCategory(x, v))} />
      {askRelation && (
        <>
          <span className="field-label">{f.military ? "Patient's relation to the serving person / veteran" : "Who is this patient to you?"}</span>
          <Chips options={RELATIONS} value={p.relation} label={(s) => RELATION_LABEL[s]} onChange={(v) => setP((x) => withRelation(x, v))} />
        </>
      )}
      <Field label="Patient's name">
        <input className={red(f.missing.name)} value={p.name} autoCapitalize="words" onChange={(e) => { const v = typedName(e); setP((x) => withName(x, v)); }} autoComplete="name" />
        {f.showMissing && f.missing.name && <small className="warn-text">Please enter the patient's name.</small>}
      </Field>
      {f.military && (
        <>
          {f.sameName ? (
            <span className="field-hint">The patient is the serving person / veteran, so the same name is used.</span>
          ) : (
            <Field label="Name of serving person / veteran">
              <input className={red(f.missing.servingName)} value={p.servingName} autoCapitalize="words" onChange={(e) => set("servingName", typedName(e))} />
              {f.showMissing && f.missing.servingName && <small className="warn-text">Please enter the serving person's name.</small>}
            </Field>
          )}
          <ComboField label="Rank" value={p.servingRank} options={RANKS} onChange={(v) => set("servingRank", v)} />
          <Field label="Unit"><input value={p.unit} onChange={(e) => set("unit", e.target.value)} /></Field>
        </>
      )}
      <div className="two">
        <Field label="Age">
          <input className={red(f.missing.age)} inputMode="numeric" value={f.age} onChange={(e) => f.setAge(e.target.value.replace(/\D/g, "").slice(0, 3))} />
        </Field>
        <Field label="Mobile number">
          <input className={red(f.missing.mobile) ?? (badMobile(p.mobile) ? "missing" : undefined)} type="tel" inputMode="numeric" autoComplete="tel-national" placeholder="10 digits" value={p.mobile} onChange={(e) => set("mobile", typedMobile(e.target.value))} />
          {(badMobile(p.mobile) || (f.showMissing && f.missing.mobile)) && <small className="warn-text">{mobileProblem(p.mobile)}</small>}
        </Field>
      </div>
      {f.showMissing && f.missing.age && <small className="warn-text">Please enter the age in years.</small>}
      <span className="field-label">Sex</span>
      <Chips options={SEXES} value={p.sex} label={(s) => SEX_LABEL[s]} onChange={(v) => set("sex", v)} />
      <span className="field-label">Present condition</span>
      <Chips options={MOBILITIES} value={p.mobility} label={(s) => MOBILITY_LABEL[s]} onChange={(v) => set("mobility", v)} />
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

/** Shown under Save after it was pressed with something missing. */
export const FILL_RED_BOXES = "Please fill in the boxes marked in red.";
