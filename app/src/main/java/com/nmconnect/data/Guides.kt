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
        "thyroid" to listOf(
            "Stop thyroid tablets / anti-thyroid drugs only as advised by the doctor.",
            "Avoid iodine-rich food, cough syrups and iodinated CT contrast for the period advised.",
        ),
        "renal" to listOf(
            "Drink 2–3 glasses of water about 30 minutes before the scan unless you are on fluid restriction.",
            "Bring your latest creatinine / kidney function reports.",
        ),
        "mpi" to listOf(
            "Fast for 4 hours before the scan.",
            "Avoid tea, coffee, chocolate and cola for 24 hours.",
            "Ask before stopping heart medicines such as beta-blockers.",
            "Bring a light fatty snack (e.g. sandwich) to eat between the stress and rest images.",
        ),
        "hida" to listOf(
            "Fast for 4–6 hours before the scan.",
            "Tell staff if you take morphine or other opioid painkillers.",
        ),
        "i131" to listOf(
            "Follow the low-iodine diet for 1–2 weeks before therapy as advised.",
            "Thyroid hormone tablets are usually stopped 3–4 weeks before (or rhTSH injections are given): follow your doctor's plan.",
            "A pregnancy test is required for women of child-bearing age.",
            "Plan for an isolation-ward stay of 2–3 days; bring simple clothing and personal items you can leave behind if needed.",
        ),
        "lu177" to listOf(
            "Blood tests (blood counts, kidney and liver function) are needed within a week before each cycle.",
            "Drink plenty of water before and after therapy.",
            "Bring your medicines list; some may need to be paused.",
        ),
        "opd" to listOf(
            "Bring all previous reports, scan CDs, discharge summaries and your list of medicines.",
            "Arrive 15 minutes early for registration.",
        ),
        "general" to emptyList(),
    )

    fun forType(type: ServiceType): List<String> = (specific[type.prepKey] ?: emptyList()) + common

    private val expect = mapOf(
        "fdg" to "Plan for about 2 to 3 hours with us. After a small injection you'll rest quietly in a calm room for about an hour, then lie still on the scanner for around 20 minutes. It doesn't hurt.",
        "psma" to "Plan for about 2 to 3 hours. After the injection you'll rest for about an hour, then the scan itself takes around 20 minutes.",
        "dota" to "Plan for about 2 hours. A small injection, some quiet rest, and a painless scan of about 20 to 30 minutes.",
        "bone" to "You'll get a small injection, then you're free to step out, eat and drink for 2 to 3 hours before coming back for a painless scan of about 30 minutes.",
        "thyroid" to "A short visit: a small injection, about 20 minutes of waiting, and a few minutes lying still under the camera.",
        "renal" to "About an hour with us. You'll lie comfortably while the camera takes pictures for 20 to 30 minutes.",
        "mpi" to "This test has two parts and can take most of a morning. Bring something to read, and a light snack. We'll guide you through each step.",
        "hida" to "Plan for 2 to 4 hours. You'll lie comfortably under the camera while it takes pictures. Bring something to keep you company.",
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

/** Department details. Replace with the real department's information. */
object DepartmentInfo {
    const val name = "Department of Nuclear Medicine"
    const val hospital = "Your Hospital Name"
    const val address = "Block C, Ground Floor, Your Hospital, City – PIN"
    const val phone = "+910000000000"
    const val email = "nuclearmedicine@example.org"
    const val hours = "Mon–Sat, 8:00 AM – 4:00 PM. Closed on Sundays and listed holidays."
    /** Opens directions in Google Maps. */
    const val mapsQuery = "Nuclear Medicine Department, Your Hospital"
    const val emergency = "For medical emergencies go to the hospital Emergency Department or call your local emergency number."
}
