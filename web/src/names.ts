import type { Person, PersonCategory, Relation, Sex } from "./model";

/**
 * Each word starts with a capital letter and the rest is small: "samir KUMAR chatterjee" becomes
 * "Samir Kumar Chatterjee". A letter after a space, full stop, hyphen, apostrophe or bracket starts a new word.
 * The length never changes, so the cursor stays where it was. Same rule as Names.titleCase in the app.
 */
export function titleCase(s: string): string {
  let out = "";
  let start = true;
  for (const c of s) {
    const lower = c.toLowerCase();
    const upper = c.toUpperCase();
    if (lower !== upper) {
      out += start ? upper : lower;
      start = false;
    } else {
      out += c;
      start = /[\s.\-'’(]/.test(c);
    }
  }
  return out;
}

/** Title-cases a name typed into an input, keeping the cursor in place. */
export function typedName(e: { target: HTMLInputElement }): string {
  const el = e.target;
  const pos = el.selectionStart;
  const v = titleCase(el.value);
  if (v !== el.value && pos !== null) requestAnimationFrame(() => { try { el.setSelectionRange(pos, pos); } catch { /* not focused */ } });
  return v;
}

/** The sex that follows from the relation; a serving person's or veteran's spouse is filled in as female. */
export function sexFor(relation: Relation, category: PersonCategory): Sex | null {
  switch (relation) {
    case "SON": case "FATHER": return "MALE";
    case "DAUGHTER": case "MOTHER": return "FEMALE";
    case "SPOUSE": return category !== "CIVIL" ? "FEMALE" : null;
    default: return null;
  }
}

/** The patient is the serving person / veteran, so their name is also the serving person's name. */
export const nameIsServingName = (p: Pick<Person, "category" | "relation">) => p.category !== "CIVIL" && p.relation === "SELF";

/** Applies a change of relation: fills in the sex where it follows, and for Self copies the name. */
export function withRelation<P extends Person>(p: P, relation: Relation): P {
  const next = { ...p, relation, sex: sexFor(relation, p.category) ?? p.sex };
  return nameIsServingName(next) ? { ...next, servingName: next.name } : next;
}

export function withCategory<P extends Person>(p: P, category: PersonCategory): P {
  const next = { ...p, category };
  return nameIsServingName(next) ? { ...next, servingName: next.name } : next;
}

export function withName<P extends Person>(p: P, name: string): P {
  return nameIsServingName(p) ? { ...p, name, servingName: name } : { ...p, name };
}
