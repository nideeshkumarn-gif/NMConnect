import { Appointment, PET_CATEGORY_LABEL, Person, ServiceType, SERVICE_TYPES, serviceLabel } from "./model";

/**
 * A scan day as a worklist CSV for the PET/CT and gamma reporting apps. The headers are ones both
 * apps' "Import CSV" already recognise (see WL_ALIASES in pet_ct_reporter.py / gamma_reporter.py).
 */

/** NMConnect scan -> study name in the gamma reporting app (its institution list, STUDY_NAMES). An unknown name
 * there falls back to Bone scan, so anything not listed goes as "Other gamma study". */
const GAMMA_STUDY: Partial<Record<ServiceType, string>> = {
  BONE_SCAN: "Bone scan (whole body)",
  THREE_PHASE_BONE: "Three-phase bone scan",
  THYROID_SCAN: "Thyroid scan",
  RAIU: "Radioiodine uptake (RAIU)",
  I131_WBS: "I-131 whole body scan",
  PARATHYROID: "Parathyroid scan",
  PARATHYROID_DUAL: "Parathyroid scan - dual isotope",
  RENAL_DTPA: "Renal DTPA (dynamic, GFR)",
  RENAL_DTPA_ACEI: "Renal DTPA - ACE inhibitor (enalapril)",
  RENAL_DTPA_DONOR: "Renal DTPA - prospective renal donor",
  RENAL_EC: "Renal EC (dynamic)",
  RENAL_DMSA: "Renal DMSA (cortical)",
  DRCG: "Direct radionuclide cystography (DRCG)",
  MYOCARDIAL_PERFUSION: "Myocardial perfusion (stress / rest)",
  MPI_PHARMA: "MPI - pharmacological stress",
  MPI_REST: "MPI - rest (viability)",
  MUGA: "MUGA (gated blood pool)",
  LUNG_VQ: "Lung V/Q scan",
  LUNG_PERFUSION: "Lung perfusion scan",
  MAA_SHUNT: "MAA scan (right-to-left shunt)",
  HIDA: "Hepatobiliary (HIDA)",
  LIVER_SCAN: "Liver scan - HIDA, sulphur colloid and RBC",
  GASTRIC_EMPTYING: "Gastric emptying",
  GASTRIC_EMPTYING_LIQUID: "Gastric emptying - liquid",
  GE_REFLUX: "GE reflux study",
  GI_BLEED: "GI bleed scan",
  MECKELS: "Meckel's scan",
  HSA_PROTEIN_LOSS: "Tc-99m HSA scintigraphy (protein loss)",
  SALIVARY: "Salivary scintigraphy",
  LYMPHO_LIMBS: "Lymphoscintigraphy (limbs)",
  SENTINEL_NODE: "Lymphoscintigraphy / sentinel node",
  MIBG: "MIBG scan",
  BRAIN_SPECT: "Brain perfusion SPECT",
  DACRYO: "Dacryoscintigraphy",
  HSSG: "HSSG (hysterosalpingoscintigraphy)",
  TESTICULAR: "Testicular scintigraphy",
  PLEURO_PERITONEAL: "Pleuro-peritoneal scan",
  OTHER_GAMMA: "Other gamma study",
};
const gammaStudy = (type: ServiceType) => GAMMA_STUDY[type] ?? "Other gamma study";

/** NMConnect PET scan -> tracer in the PET/CT reporting app's list. */
const PET_TRACER: Partial<Record<ServiceType, string>> = {
  PET_CT_FDG: "18F-FDG",
  PET_CT_PSMA: "68Ga-PSMA-11",
  PET_CT_DOTA: "68Ga-DOTATATE",
};

const SERVICE = { SERVICE: "Serving", VETERAN: "Veteran", CIVIL: "Civilian" } as const;
const SEX = { MALE: "M", FEMALE: "F", OTHER: "" } as const;

function relation(p: Person): string {
  switch (p.relation) {
    case "SELF": return "Self";
    case "SPOUSE": return p.sex === "FEMALE" ? "Wife" : p.sex === "MALE" ? "Husband" : "Other";
    case "SON": return "Son";
    case "DAUGHTER": return "Daughter";
    case "FATHER": return "Father";
    case "MOTHER": return "Mother";
    default: return "Other";
  }
}

const ddmmyyyy = (ms: number) => {
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getDate())}-${p(d.getMonth() + 1)}-${d.getFullYear()}`;
};

function cell(v: string | number): string {
  const s = String(v ?? "");
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function worklistCsv(type: ServiceType, list: Appointment[], personOf: (a: Appointment) => Person | undefined): string {
  const pet = SERVICE_TYPES[type].category === "PET";
  const head = [
    "Patient ID", "Patient", "Age", "Sex", "Mobile", "Ser/Vet name", "Serving / Veteran", "Rank", "Relation", "Unit",
    "OPD / Ward", "Priority", "Scan date", "Indication", "Diagnosis", "Referring doctor", "Referrer rank", "Referrer speciality",
    "Previous scan ID", ...(pet ? ["Category", "Tracer"] : ["Study"]), "NMConnect ID",
  ];
  const rows = list.map((a) => {
    const p = personOf(a);
    return [
      p?.serviceNumber || p?.hospitalId || (p?.id ? "NMC-" + p.id.slice(0, 6).toUpperCase() : ""),
      a.patientName,
      p?.age ? String(p.age) : "",
      p ? SEX[p.sex] : "",
      p?.mobile ?? "",
      p?.servingName || (p?.relation === "SELF" ? p.name : ""),
      p ? SERVICE[p.category] : "",
      p?.servingRank ?? "",
      p ? relation(p) : "",
      p?.unit ?? "",
      a.source === "OPD" ? "OPD" : "Ward",
      a.source === "ICU" || a.priorityReason ? "Urgent" : "Normal",
      ddmmyyyy(a.dateTime),
      a.indication || a.priorityReason,
      a.diagnosis,
      a.referrerName,
      a.referrerRank,
      a.referrerSpeciality,
      a.previousScanId,
      ...(pet ? [a.petCategory ? PET_CATEGORY_LABEL[a.petCategory] : "", PET_TRACER[type] ?? ""] : [gammaStudy(type)]),
      a.id,
    ];
  });
  return "﻿" + [head, ...rows].map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}

export function downloadText(name: string, text: string, mime = "text/csv;charset=utf-8") {
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const worklistFileName = (type: ServiceType, day: number) =>
  `worklist_${serviceLabel(type).replace(/[^A-Za-z0-9]+/g, "-").replace(/-+$/, "")}_${ddmmyyyy(day)}.csv`;
