package com.nmconnect.data

/**
 * Mobile numbers (round 18): asked, saved, shown and exported as plain 10-digit Indian numbers, without +91.
 * Older records may still hold "+91 90000 01101" or "09000001101"; every reader passes them through [ten], so
 * they show and match as 10 digits too. +91 is added only inside a call / WhatsApp link or an SMS sign-in, never shown.
 * Same rules on the web: web/src/mobile.ts (both have tests with the same cases).
 */
object Mobile {
    /** Any way of writing an Indian mobile → its 10 digits. Less than 10 digits are kept as typed (digits only). */
    fun ten(raw: String?): String {
        var d = raw.orEmpty().filter { it.isDigit() }
        if (d.length > 10 && d.startsWith("0")) d = d.trimStart('0')
        if (d.length == 12 && d.startsWith("91")) d = d.substring(2)
        if (d.length > 10) d = d.takeLast(10)
        return d
    }

    /** For a text box while typing: digits only, at most 10; a pasted +91 or leading 0 is dropped. */
    fun typed(raw: String): String {
        // "+91" (or "+ 91-") in front is the country code, even before all 10 digits are in.
        var d = raw.trim().replace(Regex("^\\+\\s*91[\\s-]*"), "").filter { it.isDigit() }.trimStart('0')
        if (d.length > 10 && d.startsWith("91")) d = d.substring(2)
        return d.take(10)
    }

    /** 10 digits starting with 6, 7, 8 or 9. */
    fun isValid(m: String): Boolean = Regex("^[6-9]\\d{9}$").matches(ten(m))

    /** "" when the number is fine (or empty and not required), else a gentle message for the form. */
    fun problem(m: String, required: Boolean = true): String {
        val d = ten(m)
        return when {
            d.isEmpty() -> if (required) "Please enter a 10-digit mobile number." else ""
            d.length < 10 -> "Please enter all 10 digits (${d.length} so far)."
            d.first() !in '6'..'9' -> "A mobile number starts with 6, 7, 8 or 9. Please check it."
            else -> ""
        }
    }

    /** Typed but not a usable mobile yet (an empty box is fine where the mobile is optional). */
    fun isBad(m: String) = ten(m).isNotEmpty() && problem(m).isNotEmpty()

    /** Same number? "+91 90000 01101" and "9000001101" match; blanks never do. */
    fun same(a: String, b: String): Boolean { val x = ten(a); return x.length == 10 && x == ten(b) }

    /** The phone app and SMS sign-in need the country code, so +91 is added here only. */
    fun e164(m: String) = "+91" + ten(m)
    fun telLink(m: String) = "tel:" + e164(m)
    fun whatsAppLink(m: String) = "https://wa.me/91" + ten(m)

    /**
     * WhatsApp chat with "your report is ready" already typed; the staff member presses send. No scan name or
     * result in the text. [hasApp]: the patient can also see it in NMConnect.
     */
    fun reportReadyLink(m: String, name: String, hasApp: Boolean, from: String): String {
        val text = "Dear ${name.trim()}, your report is ready." + (if (hasApp) " You can see it in the NMConnect app." else "") +
            " The signed copy can be collected from $from."
        return whatsAppLink(m) + "?text=" + java.net.URLEncoder.encode(text, "UTF-8").replace("+", "%20")
    }

    /** Department or other contact: a mobile shows as 10 digits; anything else (a landline) as written. */
    fun show(raw: String) = if (isValid(raw)) ten(raw) else raw.trim()
    fun callLink(raw: String) = if (isValid(raw)) telLink(raw) else "tel:" + raw.filter { it.isDigit() || it == '+' }
}
