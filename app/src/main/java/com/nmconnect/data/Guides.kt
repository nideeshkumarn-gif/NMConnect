package com.nmconnect.data

/**
 * Patient information shown in the app. This is general sample text: the department
 * must review and replace it with its own approved protocols before going live.
 */
object PrepGuide {
    private val common = listOf(
        "Bring your referral, hospital ID card and all previous scan reports / CDs.",
        "Tell the staff if you are pregnant, may be pregnant, or are breastfeeding.",
        "Expect to spend a few hours in the department; a companion is welcome but should not be pregnant or a child.",
    )

    private const val NO_FAST = "No fasting. Eat normally and take your usual medicines."
    private const val THYROID_STOP = "Thyroxine is usually stopped 4 weeks before, and carbimazole or propylthiouracil 3–7 days before, only if your doctor agrees."
    private const val NO_IODINE = "Avoid extra iodine for 4–8 weeks as advised: CT scans with contrast, amiodarone, iodine cough syrups, Betadine and kelp tablets."
    private const val RENAL_WATER = "Drink 2–3 glasses of water about 30 minutes before the scan unless you are on fluid restriction."

    // Scan-specific advice. Gamma scans follow the patient sheets of the gamma reporting app.
    private val specific = mapOf(
        "fdg" to listOf(
            "Fast for 4–6 hours before the scan. Plain water is allowed and encouraged.",
            "Diabetic patients: ask the department how to adjust insulin / tablets and bring your glucometer readings.",
            "Avoid strenuous exercise for 24 hours before the scan.",
            "Wear warm, comfortable clothing without metal.",
        ),
        "psma" to listOf(
            "No fasting is needed unless told otherwise. Drink plenty of water.",
            "Bring your latest PSA report and details of hormone therapy.",
        ),
        "dota" to listOf(
            "Long-acting octreotide injections may need to be paused; confirm timing with the department.",
            "Drink plenty of water before and after the scan.",
        ),
        "bone" to listOf(
            "No fasting needed. You will be injected and asked to return after 2–3 hours for imaging.",
            "Drink 1–1.5 litres of water between the injection and the scan and pass urine frequently.",
            "Remove metal objects before imaging.",
        ),
        "bone3" to listOf(
            "Pictures are taken during the injection, a few minutes later and again after about 3 hours. Please be on time.",
            NO_FAST,
            "If the painful area is bandaged or in plaster, tell the staff when booking.",
            "Drink 1–1.5 litres of water between the injection and the scan and pass urine frequently.",
        ),
        "thyroid" to listOf(
            "No fasting is needed. Remove necklaces and earrings.",
            "Stop thyroid tablets / anti-thyroid drugs only as advised by the doctor.",
            THYROID_STOP,
            NO_IODINE,
        ),
        "raiu" to listOf(
            "You swallow a small capsule. Your thyroid is measured after about 4 hours and again after 24 hours, so you come back the next day.",
            "Fast for 2 hours before and 1 hour after the capsule.",
            THYROID_STOP,
            NO_IODINE,
            "Tell the staff if you are pregnant or breastfeeding.",
        ),
        "i131wbs" to listOf(
            "Your doctor will tell you whether to stop thyroxine for about 4 weeks or to have Thyrogen injections instead.",
            "Follow a low-iodine diet for 1–2 weeks: no iodised salt, sea food, egg yolk, lots of milk products or red-coloured sweets.",
            "No CT scan with contrast for 6–8 weeks before.",
            "Tell the staff if you are pregnant or breastfeeding.",
        ),
        "parathyroid" to listOf(
            NO_FAST,
            "Tell the staff about thyroid medicines and any recent CT scan with contrast.",
            "Bring your blood reports (calcium, PTH, vitamin D) and neck ultrasound reports.",
        ),
        "renal" to listOf(
            RENAL_WATER,
            "Bring your latest creatinine / kidney function reports.",
            "Tell the staff if you take water tablets or blood-pressure tablets; some tests need them stopped.",
            "Pass urine just before the scan. An injection of a water tablet (furosemide) may be given during the test.",
        ),
        "dmsa" to listOf(
            "No fasting. A parent can stay with the child; bring a favourite toy or video.",
            "Small children may need to be wrapped or given a mild sedative to lie still; the staff will advise.",
        ),
        "mpi" to listOf(
            "Fast for 4 hours before the scan.",
            "Avoid tea, coffee, chocolate and cola for 24 hours.",
            "Ask before stopping heart medicines such as beta-blockers.",
            "Bring a light fatty snack (e.g. sandwich) to eat between the stress and rest images.",
            "Diabetics: ask how to take insulin or tablets on the test day.",
            "Bring your ECG, echo and angiography reports. Wear walking shoes for the treadmill.",
        ),
        "muga" to listOf(
            NO_FAST,
            "Wear clothes that let ECG stickers be put on your chest.",
        ),
        "lung" to listOf(
            NO_FAST,
            "Bring a recent chest X-ray if you have one.",
            "Tell the staff if you are pregnant or may be pregnant; the test can be adapted.",
        ),
        "hida" to listOf(
            "Fast for 4–6 hours before the scan.",
            "Tell staff if you take morphine or other opioid painkillers.",
            "Water is allowed. Do not fast for more than 24 hours; tell us if you have not eaten for a long time.",
            "Infants with jaundice may be advised to take phenobarbital for 3–5 days before.",
        ),
        "gastric" to listOf(
            "Fast overnight (at least 6–8 hours). No smoking on the day of the test.",
            "If your doctor agrees, stop medicines that change stomach emptying 48 hours before (such as metoclopramide, domperidone, morphine, tramadol).",
            "Diabetics: bring your glucometer and ask about the morning insulin dose.",
            "Tell the staff if you are allergic to egg. Plan to stay about 4–5 hours.",
        ),
        "salivary" to listOf(
            "Fast for 2 hours before; no chewing gum or sweets.",
            "Tell the staff about medicines that cause a dry mouth and any earlier radioiodine treatment.",
        ),
        "lympho" to listOf(
            "No fasting needed.",
            "You may be asked to walk or squeeze a ball between pictures; wear comfortable shoes.",
        ),
        "sentinel" to listOf(
            "If your surgery is on the same day, follow the surgeon's fasting advice.",
            "The small injections under the skin may sting for a moment.",
            "Do not wash off skin markings made after the scan; the surgeon uses them.",
        ),
        "mibg" to listOf(
            "Take the potassium iodide or Lugol's iodine as advised, starting the day before the injection, to protect your thyroid.",
            "Many medicines affect this test (some blood-pressure tablets, antidepressants and cold remedies). Bring the full list; your doctor will decide what to stop.",
            "No fasting needed.",
        ),
        "brain" to listOf(
            "Avoid tea, coffee, alcohol and smoking on the day.",
            "The injection is given in a quiet, dim room. Please do not talk or read at that time.",
            "Patients with memory problems should come with a relative.",
        ),
        "i131" to listOf(
            "Follow the low-iodine diet for 1–2 weeks before therapy as advised.",
            "Thyroid hormone tablets are usually stopped 3–4 weeks before (or rhTSH injections are given): follow your doctor's plan.",
            "A pregnancy test is required for women of child-bearing age.",
            "Breastfeeding must stop at least 6–8 weeks before the treatment.",
            "Plan for an isolation-ward stay of 2–3 days; bring simple clothing and personal items you can leave behind if needed.",
            "In the ward, drink 2–3 litres of fluid a day and suck sour sweets or lemon drops as advised to protect the salivary glands.",
        ),
        "lu177" to listOf(
            "Blood tests (blood counts, kidney and liver function) are needed within a week before each cycle.",
            "Drink plenty of water before and after therapy.",
            "Bring your medicines list; some may need to be paused.",
            "Use reliable contraception during treatment and for the time advised after it.",
        ),
        "opd" to listOf(
            "Bring all previous reports, scan CDs, discharge summaries and your list of medicines.",
            "Arrive 15 minutes early for registration.",
        ),
        "general" to listOf(
            "Ask whether you need to fast and whether any medicine must be stopped.",
        ),
    )

    fun forType(type: ServiceType): List<String> = (specific[type.prepKey] ?: emptyList()) + common

    private val expect = mapOf(
        "fdg" to "Plan for about 2 to 3 hours with us. After a small injection you'll rest quietly in a calm room for about an hour, then lie still on the scanner for around 20 minutes. It doesn't hurt.",
        "psma" to "Plan for about 2 to 3 hours. After the injection you'll rest for about an hour, then the scan itself takes around 20 minutes.",
        "dota" to "Plan for about 2 hours. A small injection, some quiet rest, and a painless scan of about 20 to 30 minutes.",
        "bone" to "You'll get a small injection, then you're free to step out, eat and drink for 2 to 3 hours before coming back for a painless scan of about 30 minutes.",
        "bone3" to "Pictures are taken during the injection and again about 3 hours later. You can step out in between.",
        "thyroid" to "A short visit: a small injection, about 20 minutes of waiting, and a few minutes lying still under the camera.",
        "raiu" to "A short visit to swallow a capsule, and a short check the next day at the same time.",
        "i131wbs" to "You swallow a small dose, and come back after 2 to 3 days for a painless whole-body scan.",
        "parathyroid" to "Plan for about 3 hours: a small injection, two sets of painless pictures, and rest in between.",
        "renal" to "About an hour with us. You'll lie comfortably while the camera takes pictures for 20 to 30 minutes.",
        "dmsa" to "A small injection, then 2 to 3 hours of free time before a painless scan of about 30 to 45 minutes.",
        "mpi" to "This test has two parts and can take most of a morning. Bring something to read, and a light snack. We'll guide you through each step.",
        "muga" to "About an hour. You'll lie comfortably with ECG stickers on your chest while the camera takes pictures.",
        "lung" to "About an hour. You'll breathe a harmless mist for a few minutes, get a small injection, and lie still for the pictures.",
        "hida" to "Plan for 2 to 4 hours. You'll lie comfortably under the camera while it takes pictures. Bring something to keep you company.",
        "gastric" to "Plan for about 4 to 5 hours. You'll eat a small meal, then short pictures are taken over the morning.",
        "salivary" to "About 45 minutes. You'll lie still while the camera takes pictures, and get a little lemon juice partway through.",
        "lympho" to "Small injections under the skin, then pictures from a few minutes to a few hours later.",
        "sentinel" to "Small injections under the skin, then pictures from a few minutes to a few hours later.",
        "mibg" to "This test takes two days: a small injection on the first day, and painless pictures the next day.",
        "brain" to "After a small injection in a quiet room you'll rest, then lie still for pictures of about 30 to 45 minutes.",
        "i131" to "You'll stay with us in a private room for a couple of days. Our team checks on you often, and you can talk to them any time through the intercom.",
        "lu177" to "Treatment is a slow drip through a vein over about 30 to 60 minutes. You may stay overnight, and our team will look after you throughout.",
        "opd" to "You'll meet one of our doctors, who will go through your reports and answer your questions. Write your questions down beforehand so nothing is forgotten.",
    )

    /** A short, reassuring description of what the visit is like. */
    fun whatToExpect(type: ServiceType): String =
        expect[type.prepKey] ?: "Our team will explain each step when you arrive. You can ask us anything."
}

/** Small reassuring lines shown on the patient's home screen. */
object Comfort {
    private val lines = listOf(
        "It's normal to feel a little nervous before a scan. We're here, and you can ask us anything.",
        "Bring someone along if it helps you feel at ease.",
        "There are no silly questions. If something worries you, tell us.",
        "Take a deep breath. Every step will be explained before it happens.",
        "Drinking water and resting well before your visit really does help.",
    )
    fun forToday(): String = lines[(java.time.LocalDate.now().dayOfYear) % lines.size]
}

object RadiationSafety {
    val afterScan = listOf(
        "The radioactivity from a diagnostic scan is small and fades within a day.",
        "Drink extra water and pass urine often for the rest of the day.",
        "For the rest of the day, avoid prolonged close contact with pregnant women and small children.",
        "Breastfeeding mothers: ask the department whether and for how long to pause feeding.",
    )
    val afterTherapy = listOf(
        "Follow the exact precautions and durations written on your discharge sheet; they depend on your dose.",
        "Sleep alone and keep at least 1–2 metres from others, especially children and pregnant women, for the advised days.",
        "Use a separate towel, cutlery and toiletries; wash them separately.",
        "Flush the toilet twice after use and wash hands well. Men should sit to pass urine.",
        "Drink plenty of fluids to help clear radioactivity.",
        "Avoid pregnancy / fathering a child for the period advised by your doctor (often 6–12 months).",
        "Carry your therapy card when travelling: airport and border radiation detectors can be triggered.",
    )
}

/**
 * Department details. The values come from ONE file, config/department.json, shared with the iPhone
 * web app (app/build.gradle.kts copies them into BuildConfig). Edit that file, not this object.
 * An empty value means "not given yet": screens hide that line or button instead of showing a wrong one.
 */
object DepartmentInfo {
    val name: String = com.nmconnect.BuildConfig.DEPT_NAME
    val hospital: String = com.nmconnect.BuildConfig.DEPT_HOSPITAL
    val address: String = com.nmconnect.BuildConfig.DEPT_ADDRESS
    val phone: String = com.nmconnect.BuildConfig.DEPT_PHONE
    val email: String = com.nmconnect.BuildConfig.DEPT_EMAIL
    val hours: String = com.nmconnect.BuildConfig.DEPT_HOURS
    /** Directions: the department's Google Maps link, else a search for [mapsQuery]. */
    val mapsUrl: String = com.nmconnect.BuildConfig.DEPT_MAPSURL
    val mapsQuery: String = com.nmconnect.BuildConfig.DEPT_MAPSQUERY
    val emergency: String = com.nmconnect.BuildConfig.DEPT_EMERGENCY

    /** Shown where the phone number would be until the real one is in config/department.json. */
    const val phoneMissing = "Our phone number will be added here soon. Until then, please ask at the Nuclear Medicine reception."

    /** e.g. "Department of Nuclear Medicine, Command Hospital (Eastern Command), Kolkata" */
    val fullName: String get() = listOf(name, hospital).filter { it.isNotBlank() }.joinToString(", ")
}

/**
 * The consent and privacy note patients read and accept when they create an account, and can read again
 * from More > Settings: privacy. DRAFT: the wording must be reviewed by the hospital authorities before it
 * is relied on. When the wording changes in substance, raise [VERSION] so every patient sees and accepts
 * it once more. Keep web/src/patient/guides.ts (PrivacyNote) and assets/i18n/<code>.json in step.
 */
object PrivacyNote {
    const val VERSION = "2026-12-draft1"
    const val title = "Your information and your privacy"
    const val intro = "Before you begin, here is how we look after your information. It only takes a minute to read."
    val sections: List<Pair<String, String>> = listOf(
        "What we keep" to "Your name and contact details, the details of the patients you add, your scan and visit requests and dates, your reports, the documents and photos you send us, and your messages with the care team.",
        "Why we keep it" to "Only to look after you: to plan your scans and treatment, remind you about visits, share your reports and stay in touch about your care. We never use it for advertising and we never sell it.",
        "Who can see it" to "Only the staff of the Department of Nuclear Medicine who look after you. You see only your own account and the patients you have added.",
        "How we keep it safe" to "Your information is stored securely on servers in India, travels over encrypted connections, and staff must sign in to see it. When staff open a report or document, it is recorded.",
        "Correcting or deleting" to "If something is wrong, tell us and we will correct it. You can ask us at any time to delete your account and what you have sent through the app. Speak to the department staff or use Contact & directions. The hospital may still need to keep its own medical records, as the law requires.",
        "Your rights" to "This note follows India's Digital Personal Data Protection Act, 2023. You may withdraw your consent at any time; we will stop using the app for you and your care will simply continue in person. If you are not satisfied with how we handle a request, you may complain to the Data Protection Board of India.",
        "Adding family members" to "Please add a family member only with their agreement. For a child under 18, a parent or legal guardian should look after the account.",
    )
    const val agree = "I have read the privacy note and I agree."
    const val readLink = "Read the privacy note"
    const val acceptButton = "I understand and agree"
    const val readFirst = "Open the privacy note and read it to the end. Then you can tick the box."
    const val scrollToEnd = "Scroll to the end of the note to agree."
}
