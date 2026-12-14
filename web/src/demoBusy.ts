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
      mobile: `90000${String(20000 + i).padStart(5, "0")}`, hospitalId: `NM-2026-${String(400 + i).padStart(4, "0")}`, createdAt: now - i * 3_600_000,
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

  addHistory(data, person, at, now);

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

/**
 * About three months of past work for the Statistics page: scans done with reports (opened, collected), people who
 * did not come, cancellations, freed slots, change requests and therapy cycles. A pool of returning patients keeps
 * the Patients list from growing too long. Fixed pseudo-random numbers, so every load looks the same.
 */
function addHistory(data: Record<Collection, Row[]>, person: () => { id: string; name: string }, at: (days: number, h: number, m?: number) => number, now: number) {
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const pick = <T,>(xs: readonly T[]) => xs[Math.floor(rnd() * xs.length)];
  const pool = Array.from({ length: 44 }, (_, i) => {
    const p = person();
    const row = data.people.find((x) => x.id === p.id)!;
    // Half of them have the app, so "opened in the app" has something to count.
    if (i % 2 === 0) { row.accountId = `bu${i}`; row.addedByStaff = false; row.relation = "SELF"; }
    return { ...p, uid: String(row.accountId) };
  });
  const gamma = ["BONE_SCAN", "BONE_SCAN", "BONE_SCAN", "THYROID_SCAN", "THYROID_SCAN", "RENAL_DTPA", "RENAL_DMSA", "MYOCARDIAL_PERFUSION", "MPI_PHARMA", "MUGA",
    "LUNG_VQ", "PARATHYROID", "HIDA", "GASTRIC_EMPTYING", "RAIU", "LYMPHO_LIMBS", "MIBG", "GI_BLEED"];
  const specs = ["Oncology", "Oncology", "Oncology", "Surgery", "Medicine", "Urology", "Cardiology", "Endocrinology", "Paediatrics", "Nephrology", ""];
  const cats = ["FRESH", "FRESH", "INTERIM", "FOLLOW_UP", "RECURRENCE", ""];
  const docs = ["Dr. K. Rao", "Dr. S. Iyer", "Dr. P. Das"];
  let k = 0;
  for (let d = -92; d <= -1; d++) {
    const day = at(d, 0);
    const wd = new Date(day).getDay(); // 0 = Sunday
    if (wd === 0) continue;
    const petDay = wd === 1 || wd === 3 || wd === 5;
    const visits: string[] = [];
    if (petDay) for (let i = 0, n = 4 + Math.floor(rnd() * 3); i < n; i++) visits.push(rnd() < 0.8 ? "PET_CT_FDG" : rnd() < 0.6 ? "PET_CT_PSMA" : "PET_CT_DOTA");
    for (let i = 0, n = 3 + Math.floor(rnd() * (wd === 6 ? 3 : 6)); i < n; i++) visits.push(pick(gamma));
    if (rnd() < 0.5) visits.push("OPD_CONSULT");
    if (wd === 2 && rnd() < 0.5) visits.push(pick(["I131_THERAPY", "LU177_PSMA", "LU177_DOTATATE"]));
    visits.forEach((type, i) => {
      const p = pool[(k * 7 + i) % pool.length];
      const pet = type.startsWith("PET");
      const r = rnd();
      const source = r < 0.05 ? "ICU" : r < 0.18 ? "WARD" : "OPD";
      const waitDays = source !== "OPD" ? Math.floor(rnd() * 3) : pet ? 3 + Math.floor(rnd() * 12) : 1 + Math.floor(rnd() * 8);
      const dateTime = at(d, 8 + Math.floor(i / 2), (i % 2) * 30);
      const s = rnd();
      const status = s < 0.06 ? "NO_SHOW" : s < 0.11 ? "CANCELLED" : d > -3 && rnd() < 0.5 ? "COMPLETED" : type === "OPD_CONSULT" || type.includes("THERAPY") || type.startsWith("LU177") ? "COMPLETED" : "REPORT_READY";
      const id = `bh${k++}`;
      data.appointments.push({
        id, personId: p.id, patientId: p.uid, patientName: p.name, type, dateTime, doctorName: pick(docs), status, notes: "", queueNumber: 0,
        createdAt: Math.min(dateTime - 3_600_000, at(d - waitDays, 10 + (i % 5))), source, priorityReason: source === "OPD" && rnd() < 0.05 ? "Pain, needs early scan" : "",
        requisitionUrl: "", requisitionName: "", referrerSpeciality: type === "OPD_CONSULT" ? "" : pick(specs), referrerName: "", referrerRank: "", previousScanId: "",
        diagnosis: "", indication: "", petCategory: pet ? pick(cats) : "", statusBy: "s3",
      });
      if (status !== "REPORT_READY") return;
      // Most scans are already in follow-up, so the Follow-ups page shows only a handful due, as it would in real use.
      if (k % 40 !== 0) {
        const f = rnd();
        data.followUps.push({ id: `bhf${k}`, appointmentId: id, patientId: p.uid, personId: p.id, patientName: p.name, type, histopathStatus: "", investigations: "",
          presentCondition: "Stable", notes: "", nextDate: f < 0.6 ? 0 : f < 0.95 ? dateTime + 120 * 86_400_000 : at(d + 30, 0), status: f < 0.6 ? "CLOSED" : "OPEN",
          updatedAt: Math.min(now - 3_600_000, dateTime + (3 + Math.floor(rnd() * 20)) * 86_400_000), updatedBy: "Sr. Mary Thomas", ...(f < 0.3 ? { source: "REPORTER" } : {}) });
      }
      const readyAt = at(d + (pet ? 1 + Math.floor(rnd() * 2) : Math.floor(rnd() * 2)), 15);
      const collected = rnd() < 0.7;
      data.reports.push({
        id: `bhr${k}`, patientId: p.uid, personId: p.id, patientName: p.name, type, appointmentId: id, title: labelOf(type), summary: "", fileUrl: "fs://demo-report",
        readyAt, collectedAt: collected ? Math.min(now - 3_600_000, readyAt + Math.floor(rnd() * 7) * 86_400_000) : 0, collectedBy: collected ? "Self" : "", collectedByMobile: "",
        openedAt: p.uid && rnd() < 0.75 ? Math.min(now - 3_600_000, readyAt + Math.floor(rnd() * 3) * 86_400_000 + 3_600_000) : 0,
        archivedAt: 0, archivedIn: "", reRequestedAt: 0,
      });
    });
  }
  // Freed slots from past cancellations: most notified, many filled.
  for (let i = 0; i < 18; i++) {
    const d = -3 - i * 5;
    const st = i % 5 === 0 ? "WITHDRAWN" : i % 7 === 3 ? "NEW" : i % 3 === 1 ? "OPEN" : "FILLED";
    const p = pool[(i * 5) % pool.length];
    data.openSlots.push({ id: `bhs${i}`, type: i % 2 ? "BONE_SCAN" : "PET_CT_FDG", dateTime: at(d + 2, 10), doctorName: docs[i % 3], sourceAppointmentId: "", status: st,
      claimedBy: st === "FILLED" ? p.uid || p.id : "", claimedByName: st === "FILLED" ? p.name : "", claimedAppointmentId: "", createdAt: at(d, 9),
      notifiedBy: st === "NEW" ? "" : "s3", notifiedByName: st === "NEW" ? "" : "Sr. Mary Thomas", notifiedAt: st === "NEW" ? 0 : at(d, 11), notifiedCount: st === "NEW" ? 0 : 2 + (i % 6) });
  }
  // Past change requests.
  const kinds = ["RESCHEDULE", "RESCHEDULE", "RESCHEDULE", "UNABLE_TO_COME", "CANCEL", "CHANGE_DOCTOR"];
  for (let i = 0; i < 30; i++) {
    const p = pool[(i * 3) % pool.length];
    data.changeRequests.push({ id: `bhc${i}`, appointmentId: "", patientId: p.uid, patientName: p.name, appointmentLabel: labelOf(i % 2 ? "BONE_SCAN" : "PET_CT_FDG"),
      kind: kinds[i % kinds.length], preferredDate: 0, reason: "", status: i % 4 === 3 ? "DECLINED" : "APPROVED", staffNote: "", createdAt: at(-3 - i * 3, 12) });
  }
  // Therapy cycles given over the period.
  ["LU177_PSMA", "LU177_DOTATATE", "I131_THERAPY", "LU177_PSMA"].forEach((type, i) => {
    const p = pool[i * 9 + 1];
    data.therapyPlans.push({ id: `bht${i}`, patientId: p.uid, personId: p.id, patientName: p.name, type, totalCycles: type === "I131_THERAPY" ? 1 : 4, investigationsNeeded: "", notes: "",
      active: true, updatedAt: at(-2, 12), updatedBy: "Dr. K. Rao",
      cycles: type === "I131_THERAPY"
        ? [{ number: 1, date: at(-20 - i, 9), status: "DONE", appointmentId: "", note: "" }]
        : [0, 1, 2, 3].map((c) => ({ number: c + 1, date: at(-84 + c * 42 + i * 3, 9), status: c * 42 + i * 3 - 84 < 0 ? (c === 1 && i === 3 ? "POSTPONED" : "DONE") : "PLANNED", appointmentId: "", note: "" })) });
  });
}
