// Ported from app/src/main/java/com/nmconnect/data/Guides.kt (keep the two in step).
// General sample text: the department must review it and replace it with its own approved protocols.
import type { ServiceType } from "../model";

/** Types not listed get the general preparation text. */
const PREP_KEY: Partial<Record<ServiceType, string>> = {
  PET_CT_FDG: "fdg", PET_CT_PSMA: "psma", PET_CT_DOTA: "dota", BONE_SCAN: "bone", THYROID_SCAN: "thyroid",
  RENAL_DTPA: "renal", RENAL_DMSA: "renal", MYOCARDIAL_PERFUSION: "mpi", HIDA: "hida", PARATHYROID: "general",
  OPD_CONSULT: "opd", I131_THERAPY: "i131", LU177_PSMA: "lu177", LU177_DOTATATE: "lu177",
};

const COMMON: string[] = [
  "Bring your referral, hospital ID card and all previous scan reports / CDs.",
  "Tell the staff if you are pregnant, may be pregnant, or are breastfeeding.",
  "Expect to spend a few hours in the department; a companion is welcome but should not be pregnant or a child."
];

const SPECIFIC: Record<string, string[]> = {
  "fdg": [
    "Fast for 4–6 hours before the scan. Plain water is allowed and encouraged.",
    "Diabetic patients: ask the department how to adjust insulin / tablets and bring your glucometer readings.",
    "Avoid strenuous exercise for 24 hours before the scan.",
    "Wear warm, comfortable clothing without metal."
  ],
  "psma": [
    "No fasting is needed unless told otherwise. Drink plenty of water.",
    "Bring your latest PSA report and details of hormone therapy."
  ],
  "dota": [
    "Long-acting octreotide injections may need to be paused; confirm timing with the department.",
    "Drink plenty of water before and after the scan."
  ],
  "bone": [
    "No fasting needed. You will be injected and asked to return after 2–3 hours for imaging.",
    "Drink 1–1.5 litres of water between the injection and the scan and pass urine frequently.",
    "Remove metal objects before imaging."
  ],
  "thyroid": [
    "Stop thyroid tablets / anti-thyroid drugs only as advised by the doctor.",
    "Avoid iodine-rich food, cough syrups and iodinated CT contrast for the period advised."
  ],
  "renal": [
    "Drink 2–3 glasses of water about 30 minutes before the scan unless you are on fluid restriction.",
    "Bring your latest creatinine / kidney function reports."
  ],
  "mpi": [
    "Fast for 4 hours before the scan.",
    "Avoid tea, coffee, chocolate and cola for 24 hours.",
    "Ask before stopping heart medicines such as beta-blockers.",
    "Bring a light fatty snack (e.g. sandwich) to eat between the stress and rest images."
  ],
  "hida": [
    "Fast for 4–6 hours before the scan.",
    "Tell staff if you take morphine or other opioid painkillers."
  ],
  "i131": [
    "Follow the low-iodine diet for 1–2 weeks before therapy as advised.",
    "Thyroid hormone tablets are usually stopped 3–4 weeks before (or rhTSH injections are given): follow your doctor's plan.",
    "A pregnancy test is required for women of child-bearing age.",
    "Plan for an isolation-ward stay of 2–3 days; bring simple clothing and personal items you can leave behind if needed."
  ],
  "lu177": [
    "Blood tests (blood counts, kidney and liver function) are needed within a week before each cycle.",
    "Drink plenty of water before and after therapy.",
    "Bring your medicines list; some may need to be paused."
  ],
  "opd": [
    "Bring all previous reports, scan CDs, discharge summaries and your list of medicines.",
    "Arrive 15 minutes early for registration."
  ]
};

const EXPECT: Record<string, string> = {
  "fdg": "Plan for about 2 to 3 hours with us. After a small injection you'll rest quietly in a calm room for about an hour, then lie still on the scanner for around 20 minutes. It doesn't hurt.",
  "psma": "Plan for about 2 to 3 hours. After the injection you'll rest for about an hour, then the scan itself takes around 20 minutes.",
  "dota": "Plan for about 2 hours. A small injection, some quiet rest, and a painless scan of about 20 to 30 minutes.",
  "bone": "You'll get a small injection, then you're free to step out, eat and drink for 2 to 3 hours before coming back for a painless scan of about 30 minutes.",
  "thyroid": "A short visit: a small injection, about 20 minutes of waiting, and a few minutes lying still under the camera.",
  "renal": "About an hour with us. You'll lie comfortably while the camera takes pictures for 20 to 30 minutes.",
  "mpi": "This test has two parts and can take most of a morning. Bring something to read, and a light snack. We'll guide you through each step.",
  "hida": "Plan for 2 to 4 hours. You'll lie comfortably under the camera while it takes pictures. Bring something to keep you company.",
  "i131": "You'll stay with us in a private room for a couple of days. Our team checks on you often, and you can talk to them any time through the intercom.",
  "lu177": "Treatment is a slow drip through a vein over about 30 to 60 minutes. You may stay overnight, and our team will look after you throughout.",
  "opd": "You'll meet one of our doctors, who will go through your reports and answer your questions. Write your questions down beforehand so nothing is forgotten."
};

export const PrepGuide = {
  forType: (t: ServiceType) => [...(SPECIFIC[PREP_KEY[t] ?? "general"] ?? []), ...COMMON],
  whatToExpect: (t: ServiceType) => EXPECT[PREP_KEY[t] ?? "general"] ?? "Our team will explain each step when you arrive. You can ask us anything.",
};

const COMFORT: string[] = [
  "It's normal to feel a little nervous before a scan. We're here, and you can ask us anything.",
  "Bring someone along if it helps you feel at ease.",
  "There are no silly questions. If something worries you, tell us.",
  "Take a deep breath. Every step will be explained before it happens.",
  "Drinking water and resting well before your visit really does help."
];
/** One reassuring line per day, same rotation as the app (day of year). */
export function comfortForToday() {
  const d = new Date();
  const dayOfYear = Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(d.getFullYear(), 0, 0)) / 86_400_000);
  return COMFORT[dayOfYear % COMFORT.length];
}

export const RadiationSafety = {
  afterScan: [
  "The radioactivity from a diagnostic scan is small and fades within a day.",
  "Drink extra water and pass urine often for the rest of the day.",
  "For the rest of the day, avoid prolonged close contact with pregnant women and small children.",
  "Breastfeeding mothers: ask the department whether and for how long to pause feeding."
] as string[],
  afterTherapy: [
  "Follow the exact precautions and durations written on your discharge sheet; they depend on your dose.",
  "Sleep alone and keep at least 1–2 metres from others, especially children and pregnant women, for the advised days.",
  "Use a separate towel, cutlery and toiletries; wash them separately.",
  "Flush the toilet twice after use and wash hands well. Men should sit to pass urine.",
  "Drink plenty of fluids to help clear radioactivity.",
  "Avoid pregnancy / fathering a child for the period advised by your doctor (often 6–12 months).",
  "Carry your therapy card when travelling: airport and border radiation detectors can be triggered."
] as string[],
};

/** Department details. Replace with the real department's information (same as DepartmentInfo in the app). */
export const DepartmentInfo = {
  "name": "Department of Nuclear Medicine",
  "hospital": "Your Hospital Name",
  "address": "Block C, Ground Floor, Your Hospital, City – PIN",
  "phone": "+910000000000",
  "email": "nuclearmedicine@example.org",
  "hours": "Mon–Sat, 8:00 AM – 4:00 PM. Closed on Sundays and listed holidays.",
  "mapsQuery": "Nuclear Medicine Department, Your Hospital",
  "emergency": "For medical emergencies go to the hospital Emergency Department or call your local emergency number."
};
