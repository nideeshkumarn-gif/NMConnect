import type { Collection, Row } from "./backend";
import { Dates, ServiceType, serviceLabel } from "./model";

/**
 * Extra sample data for a crowded department, added on top of the normal demo with ?demo&busy.
 * About 50 more patients: a full day list, a week of planned scans, many unplanned PET and gamma
 * requests (ward/ICU too), OPD and change requests, reports, follow-ups, freed slots and team posts.
 * Used to judge how the pages look when they are full. Nothing is saved.
 */
export function addBusyDemo(data: Record<Collection, Row[]>) {
  const today = Dates.today();
  const now = Date.now();
  const at = (days: number, h: number, m = 0) => Dates.at(Dates.addDays(today, days), h, m);
  const dow = (new Date(today).getDay() + 6) % 7 + 1; // 1 = Mon … 7 = Sun
  /** Days from today to the next working day `n` working days ahead (skips Sundays). */
  const work = (n: number) => { let d = 0, k = 0; while (k < n) { d++; if ((dow + d - 1) % 7 + 1 !== 7) k++; } return d; };

  const first = ["Amit", "Sanjay", "Pooja", "Deepak", "Rekha", "Manoj", "Anjali", "Rajiv", "Sushma", "Naveen", "Geeta", "Kiran", "Ashok", "Usha", "Vinod",
    "Rita", "Sunil", "Nirmala", "Ajay", "Savita", "Rohit", "Lata", "Dinesh", "Kusum", "Gopal", "Seema", "Hari", "Bina", "Mahesh", "Parvati",
    "Yogesh", "Asha", "Prakash", "Radha", "Satish", "Uma", "Balbir", "Jaya", "Kishore", "Mamta", "Om", "Sheela", "Tarun", "Indira", "Lalit",
    "Champa", "Bhupinder", "Nanda", "Rakesh", "Saroj"];
  const last = ["Verma", "Chauhan", "Reddy", "Thapa", "Pillai", "Mishra", "Bose", "Rathore", "Negi", "Kulkarni", "Das", "Bhatt", "Shetty", "Ghosh", "Rana",
    "Pandey", "Saini", "Iyer", "Tiwari", "Malik"];
  const ranks = ["Sep", "Nk", "Hav", "Nb Sub", "Sub", "Sub Maj", "Capt", "Maj", "Lt Col", "Col"];
  const units = ["4 Sikh", "17 Mech Inf", "21 Fd Regt", "3 Madras", "9 Grenadiers", "1 Bihar", "5 Assam", "HQ EC", "Sig Regt", "MH Kolkata", "11 GR", "7 Guards"];
  const cats = ["SERVICE", "VETERAN", "CIVIL", "SERVICE", "VETERAN"] as const;
  const relations = ["SELF", "SPOUSE", "SELF", "FATHER", "MOTHER", "SELF", "SON"] as const;
  const docs = ["Dr. K. Rao", "Dr. S. Iyer", "Dr. P. Das"];

  let n = 0;
  /** A new patient (added at reception) and returns their id and name. */
  const person = () => {
    const i = n++;
    const id = `b${100 + i}`;
    const name = `${first[i % first.length]} ${last[(i * 7) % last.length]}`;
    const female = /a$|i$|Usha|Lata|Kusum|Bina|Asha|Uma|Saroj|Champa|Indira|Mamta|Sheela|Geeta|Rekha|Rita|Pooja|Anjali|Sushma|Savita|Seema|Parvati|Radha|Jaya|Nanda|Nirmala/.test(first[i % first.length]) && !/Hari|Ravi/.test(first[i % first.length]);
    const category = cats[i % cats.length];
    const r0 = category === "CIVIL" ? "SELF" : relations[i % relations.length];
    // Keep the relation true to the patient's sex (a woman is a mother or daughter, not a father or son).
    const relation = female ? ({ FATHER: "MOTHER", SON: "DAUGHTER" } as Record<string, string>)[r0] ?? r0 : r0 === "MOTHER" ? "FATHER" : r0;
    const rank = category === "CIVIL" ? "" : ranks[i % ranks.length] + (category === "VETERAN" ? " (Retd)" : "");
    data.people.push({
      id, accountId: "", name, sex: female ? "FEMALE" : "MALE", age: 18 + ((i * 13) % 66), mobility: i % 9 === 0 ? "WHEELCHAIR" : i % 17 === 0 ? "BEDRIDDEN" : "WALKING",
      category, servingName: relation === "SELF" ? name : `${first[(i + 11) % first.length]} ${last[(i * 7) % last.length]}`, servingRank: rank, relation,
      mobile: `+91 90000 ${String(20000 + i).padStart(5, "0")}`, hospitalId: `NM-2026-${String(400 + i).padStart(4, "0")}`, createdAt: now - i * 3_600_000,
      serviceNumber: "", unit: category === "CIVIL" ? "" : units[i % units.length], addedByStaff: true,
    });
    return { id, name };
  };
  let a = 0;
  const appt = (type: string, dateTime: number, extra: Record<string, unknown> = {}) => {
    const p = person();
    const row = {
      id: `ba${a++}`, personId: p.id, patientId: "", patientName: p.name, type, dateTime, doctorName: dateTime ? docs[a % docs.length] : "",
      status: dateTime ? "CONFIRMED" : "REQUESTED", notes: "", queueNumber: 0, createdAt: now - ((a * 5) % 9 + 1) * 86_400_000 / 2,
      source: "OPD", priorityReason: "", requisitionUrl: "fs://demo-form", requisitionName: "Requisition.pdf", referrerRank: ranks[(a + 6) % ranks.length],
      referrerName: `${first[(a + 20) % first.length][0]}. ${last[(a + 3) % last.length]}`, referrerSpeciality: ["Oncology", "Surgery", "Medicine", "Urology", "Cardiology", "Endocrinology"][a % 6],
      previousScanId: "", ...extra,
    };
    data.appointments.push(row);
    return row;
  };

  // Today's day list: 16 patients across PET and gamma, at every stage of the day.
  const todayList: [string, number, number, string, Record<string, unknown>?][] = [
    ["PET_CT_FDG", 8, 0, "COMPLETED", { diagnosis: "Ca lung", petCategory: "FRESH" }],
    ["PET_CT_FDG", 8, 30, "COMPLETED", { diagnosis: "Lymphoma (HL)", petCategory: "INTERIM" }],
    ["PET_CT_FDG", 9, 0, "CHECKED_IN", { diagnosis: "Ca oesophagus", petCategory: "FOLLOW_UP", source: "WARD" }],
    ["PET_CT_FDG", 9, 30, "CHECKED_IN", { diagnosis: "Ca colon", petCategory: "FRESH" }],
    ["PET_CT_FDG", 10, 0, "CONFIRMED", { diagnosis: "Ca cervix", petCategory: "RECURRENCE" }],
    ["PET_CT_FDG", 10, 30, "NO_SHOW", { diagnosis: "Ca breast", petCategory: "FOLLOW_UP" }],
    ["PET_CT_DOTA", 11, 0, "CONFIRMED", { diagnosis: "Pancreatic NET", petCategory: "FRESH" }],
    ["BONE_SCAN", 9, 0, "COMPLETED", { diagnosis: "Ca prostate" }],
    ["BONE_SCAN", 9, 15, "CHECKED_IN", { diagnosis: "Ca breast" }],
    ["BONE_SCAN", 9, 30, "CONFIRMED", { diagnosis: "Ca lung", source: "WARD", priorityReason: "Back pain, ? cord compression" }],
    ["THYROID_SCAN", 10, 0, "COMPLETED", { diagnosis: "Hyperthyroidism" }],
    ["THYROID_SCAN", 10, 15, "CONFIRMED", { diagnosis: "Thyroid nodule" }],
    ["RENAL_DTPA", 11, 0, "CONFIRMED", { diagnosis: "Hydronephrosis" }],
    ["RENAL_DMSA", 11, 30, "CONFIRMED", { diagnosis: "Recurrent UTI", source: "ICU", priorityReason: "Paediatric, ventilated" }],
    ["MYOCARDIAL_PERFUSION", 12, 0, "CONFIRMED", { diagnosis: "Atypical chest pain" }],
    ["HIDA", 12, 30, "CANCELLED", { diagnosis: "? Biliary atresia", notes: "Patient unwell, will rebook" }],
  ];
  for (const [type, h, m, status, extra] of todayList) {
    appt(type, at(0, h, m), { status, ...(status !== "CONFIRMED" ? { statusBy: ["s3", "s4", "s1"][a % 3] } : {}), indication: "Staging", ...(extra ?? {}) });
  }

  // Planned for the coming working days: FDG lists on PET days and gamma scans in between.
  const gamma = ["BONE_SCAN", "THYROID_SCAN", "RENAL_DTPA", "BONE_SCAN", "MUGA", "LUNG_VQ", "PARATHYROID", "GASTRIC_EMPTYING", "BONE_SCAN", "MPI_PHARMA"];
  for (let d = 1; d <= 6; d++) {
    const day = work(d);
    for (let k = 0; k < 3; k++) appt("PET_CT_FDG", at(day, 8 + k, 30), { diagnosis: ["Ca lung", "Lymphoma (NHL)", "Ca stomach", "Ca ovary", "Ca head & neck", "Myeloma"][(d + k) % 6], indication: "Response assessment", petCategory: ["FRESH", "INTERIM", "FOLLOW_UP", "RECURRENCE"][(d + k) % 4] });
    for (let k = 0; k < 2; k++) appt(gamma[(d * 2 + k) % gamma.length], at(day, 10 + k, 0), { diagnosis: "Referred for evaluation", indication: "Clinical query" });
  }

  // Unplanned requests waiting for a date: PET and gamma, some from ward/ICU.
  const waiting: [string, Record<string, unknown>][] = [
    ["PET_CT_FDG", { diagnosis: "Ca pancreas", petCategory: "FRESH", indication: "Staging" }],
    ["PET_CT_FDG", { diagnosis: "Hodgkin lymphoma", petCategory: "INTERIM", indication: "After 2 cycles ABVD" }],
    ["PET_CT_FDG", { diagnosis: "Ca tongue", petCategory: "FOLLOW_UP", indication: "Post chemo-RT, 3 months" }],
    ["PET_CT_FDG", { diagnosis: "Ca lung", petCategory: "RECURRENCE", source: "WARD", indication: "New pleural effusion" }],
    ["PET_CT_FDG", { diagnosis: "PUO", petCategory: "FRESH", source: "ICU", priorityReason: "Septic, source unknown", indication: "Source of fever" }],
    ["PET_CT_PSMA", { diagnosis: "Ca prostate", petCategory: "RECURRENCE", indication: "PSA 1.4 after RP" }],
    ["PET_CT_PSMA", { diagnosis: "Ca prostate", petCategory: "FRESH", indication: "High-risk staging", referrerSpeciality: "Urology" }],
    ["PET_CT_DOTA", { diagnosis: "Ileal NET", petCategory: "FOLLOW_UP", indication: "Before PRRT cycle 3" }],
    ["BONE_SCAN", { diagnosis: "Ca breast", indication: "Staging" }],
    ["BONE_SCAN", { diagnosis: "Ca prostate", indication: "Bone pain", source: "WARD" }],
    ["BONE_SCAN", { diagnosis: "Ca lung", indication: "Staging" }],
    ["THYROID_SCAN", { diagnosis: "Thyrotoxicosis", indication: "Graves vs thyroiditis" }],
    ["THYROID_SCAN", { diagnosis: "Neck swelling", indication: "Hot vs cold" }],
    ["RENAL_DTPA", { diagnosis: "PUJ obstruction", indication: "Split function" }],
    ["RENAL_DMSA", { diagnosis: "VUR", indication: "Scarring", source: "WARD" }],
    ["LUNG_VQ", { diagnosis: "? Pulmonary embolism", indication: "D-dimer raised", source: "ICU", priorityReason: "Breathless, CTPA not possible" }],
    ["MUGA", { diagnosis: "On trastuzumab", indication: "LVEF before cycle 6" }],
    ["MUGA", { diagnosis: "On doxorubicin", indication: "Baseline LVEF" }],
    ["GI_BLEED", { diagnosis: "Obscure GI bleed", indication: "Locate bleed", source: "WARD", priorityReason: "Hb dropping" }],
    ["PARATHYROID", { diagnosis: "Primary hyperparathyroidism", indication: "Localisation" }],
  ];
  for (const [type, extra] of waiting) appt(type, 0, extra);

  // OPD requests with a preferred time (shown on OPD & requests).
  const opd = ["Review with PET report", "Thyroid follow-up after I-131", "Discuss Lu-177 therapy", "Bone pain after scan", "Second opinion on bone scan",
    "Plan for radioiodine therapy", "Report explanation", "Fitness for therapy"];
  opd.forEach((note, i) => appt("OPD_CONSULT", at(1 + (i % 5), 9 + (i % 4), (i % 2) * 30), { status: "REQUESTED", notes: note, doctorName: i % 3 === 0 ? "" : docs[i % 3], requisitionUrl: "", requisitionName: "" }));

  // Change requests from patients about planned scans.
  const planned = data.appointments.filter((x) => String(x.id).startsWith("ba") && x.status === "CONFIRMED" && Number(x.dateTime) > at(1, 0));
  const kinds: [string, string][] = [
    ["RESCHEDULE", "Daughter's wedding that week"], ["UNABLE_TO_COME", "Admitted in another hospital"], ["RESCHEDULE", "No train ticket till Friday"],
    ["CANCEL", "Scan done at another centre"], ["CHANGE_DOCTOR", "Would prefer a lady doctor"], ["RESCHEDULE", "Fever since yesterday"], ["RESCHEDULE", ""],
  ];
  kinds.forEach(([kind, reason], i) => {
    const ap = planned[i * 3];
    if (!ap) return;
    data.changeRequests.push({
      id: `bcr${i}`, appointmentId: ap.id, patientId: "", patientName: ap.patientName, appointmentLabel: labelOf(String(ap.type)), kind,
      preferredDate: kind === "RESCHEDULE" ? Dates.addDays(today, 8 + i) : 0, reason, status: "PENDING", staffNote: "", createdAt: now - i * 2_700_000,
      ...(kind === "CHANGE_DOCTOR" ? { newDoctorName: "Dr. P. Das" } : {}),
    });
  });
  // A few resolved ones for the history table.
  for (let i = 0; i < 6; i++) {
    const ap = planned[i * 3 + 1];
    if (!ap) continue;
    data.changeRequests.push({ id: `bcrd${i}`, appointmentId: ap.id, patientId: "", patientName: ap.patientName, appointmentLabel: labelOf(String(ap.type)),
      kind: i % 2 ? "RESCHEDULE" : "CANCEL", preferredDate: 0, reason: "", status: i % 3 ? "APPROVED" : "DECLINED", staffNote: i % 3 ? "Moved as asked" : "Date full, please keep the slot",
      createdAt: now - (i + 2) * 86_400_000 });
  }

  // Reports ready in the last two weeks (some collected), with past scans behind them.
  for (let i = 0; i < 12; i++) {
    const type = ["PET_CT_FDG", "BONE_SCAN", "THYROID_SCAN", "PET_CT_PSMA", "RENAL_DTPA", "MUGA"][i % 6];
    const ap = appt(type, at(-2 - i, 9, 0), { status: "REPORT_READY" });
    data.reports.push({ id: `brep${i}`, patientId: "", personId: ap.personId, patientName: ap.patientName, type, appointmentId: ap.id, title: labelOf(type), summary: "",
      fileUrl: "", readyAt: at(-1 - i, 15), collectedAt: i % 3 === 0 ? at(-i, 11) : 0, collectedBy: i % 3 === 0 ? "Self" : "", collectedByMobile: "" });
  }
  // Scans done but no report yet.
  for (let i = 0; i < 5; i++) appt(["PET_CT_FDG", "BONE_SCAN", "PET_CT_PSMA", "RENAL_DMSA", "THYROID_SCAN"][i], at(-1 - (i % 2), 9 + i, 0), { status: "COMPLETED" });

  // Follow-ups after PET scans, and follow-up questions sent to patients.
  const reportsReady = data.appointments.filter((x) => String(x.id).startsWith("ba") && x.status === "REPORT_READY");
  reportsReady.slice(0, 9).forEach((ap, i) => {
    data.followUps.push({ id: `bf${i}`, appointmentId: ap.id, patientId: "", personId: ap.personId, patientName: ap.patientName, type: ap.type,
      histopathStatus: ["Biopsy done, report awaited", "Adenocarcinoma confirmed", "Not done", "Awaited"][i % 4], investigations: i % 2 ? "CECT done" : "",
      presentCondition: ["Stable", "Improving", "Weight loss", "On chemotherapy"][i % 4], notes: "", nextDate: at(i - 3, 0), status: "OPEN", updatedAt: at(-i, 12), updatedBy: "Sr. Mary Thomas" });
  });
  reportsReady.slice(3, 9).forEach((ap, i) => {
    data.followUpRequests.push({ id: `bfr${i}`, patientId: "", personId: ap.personId, patientName: ap.patientName, appointmentId: ap.id, reportId: "", type: ap.type,
      message: ["Please send your histopathology report.", "How are you feeling after the treatment?", "Please send your latest PSA value."][i % 3],
      createdBy: "Dept. Front Desk", createdAt: at(-i - 1, 11), status: i % 2 ? "ANSWERED" : "OPEN", lastReplyAt: i % 2 ? at(-i, 18) : 0, lastReplyBy: "" });
  });

  // Freed scan times (cancellations) not yet told to patients.
  [["PET_CT_FDG", work(1), 11], ["BONE_SCAN", work(2), 9], ["THYROID_SCAN", work(2), 11], ["PET_CT_PSMA", work(3), 10]].forEach(([type, day, h], i) =>
    data.openSlots.push({ id: `bos${i}`, type, dateTime: at(Number(day), Number(h), 0), doctorName: docs[i % 3], sourceAppointmentId: "", status: "NEW",
      claimedBy: "", claimedByName: "", claimedAppointmentId: "", createdAt: now - i * 900_000, notifiedBy: "", notifiedByName: "", notifiedAt: 0, notifiedCount: 0 }));

  // Team board and staff notes.
  const posts: [string, string, string, string, number][] = [
    ["ANNOUNCEMENT", "F-18 FDG delivery delayed by 45 minutes today. First injection at 9:15.", "s4", "Arun Kumar", 1],
    ["QUESTION", "Can we add an extra FDG day next Tuesday? The waiting list is long. @Dr. S. Iyer", "s3", "Sr. Mary Thomas", 3],
    ["ANNOUNCEMENT", "New Lu-177 PSMA batch arrives on the 22nd. Please confirm the 4 patients by Friday.", "s2", "Dr. S. Iyer", 8],
    ["QUESTION", "Who has the key for the hot lab cupboard? @Arun Kumar", "s1", "Dept. Front Desk", 12],
    ["ANNOUNCEMENT", "Bone scans on Saturday will start at 8:30 instead of 9:00.", "s5", "Dr. K. Rao", 30],
  ];
  posts.forEach(([kind, text, uid, name, hours], i) => data.teamPosts.push({ id: `btp${i}`, kind, text, authorUid: uid, authorName: name, mentions: [],
    createdAt: now - hours * 3_600_000, lastActivityAt: now - hours * 3_600_000, commentCount: 0, answered: false }));
  data.appointments.filter((x) => String(x.id).startsWith("ba") && x.status === "REQUESTED" && x.type !== "OPD_CONSULT").slice(0, 4).forEach((ap, i) =>
    data.staffNotes.push({ id: `bsn${i}`, appointmentId: ap.id, personId: ap.personId, patientName: ap.patientName, about: `${labelOf(String(ap.type))} · not planned yet`,
      text: ["Creatinine 2.1, please check before contrast.", "Diabetic, sugar was 240 last time. Ask to come fasting and bring insulin.", "Claustrophobic, may need a mild sedative.", "Hearing impaired, call the son on the mobile."][i],
      authorUid: "s3", authorName: "Sr. Mary Thomas", mentions: [], createdAt: now - (i + 1) * 3_600_000 }));

  // Documents sent by patients, waiting to be looked at.
  data.appointments.filter((x) => String(x.id).startsWith("ba")).slice(30, 36).forEach((ap, i) =>
    data.documents.push({ id: `bd${i}`, patientId: "", patientName: ap.patientName, kind: ["PREVIOUS_SCAN", "FOLLOW_UP_REPORT", "PRESCRIPTION"][i % 3],
      fileName: ["Old_CT.pdf", "Biopsy.pdf", "Prescription.jpg"][i % 3], fileUrl: "", note: "", uploadedAt: now - i * 5_400_000, reviewed: false }));
}

const labelOf = (t: string) => serviceLabel(t as ServiceType);
