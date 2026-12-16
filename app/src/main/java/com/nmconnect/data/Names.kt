package com.nmconnect.data

/** Rules for typing names and filling the patient form (the same as web/src/names.ts). */
object Names {
    /**
     * Each word starts with a capital letter and the rest is small: "samir KUMAR chatterjee" becomes
     * "Samir Kumar Chatterjee". A letter after a space, full stop, hyphen, apostrophe or bracket starts a new word,
     * so "dr. a.k. d'souza-menon" becomes "Dr. A.K. D'Souza-Menon". The length never changes, so the cursor stays put.
     */
    fun titleCase(s: String): String {
        val out = StringBuilder(s.length)
        var start = true
        for (c in s) {
            if (c.isLetter()) {
                out.append(if (start) c.uppercaseChar() else c.lowercaseChar())
                start = false
            } else {
                out.append(c)
                start = c.isWhitespace() || c in ".-'’("
            }
        }
        return out.toString()
    }

    /**
     * The sex that follows from the relation: son and father are male, daughter and mother female. A serving person's
     * or veteran's spouse is filled in as female (it can still be changed); otherwise nothing is filled in.
     */
    fun sexFor(relation: Relation, category: PersonCategory): Sex? = when (relation) {
        Relation.SON, Relation.FATHER -> Sex.MALE
        Relation.DAUGHTER, Relation.MOTHER -> Sex.FEMALE
        Relation.SPOUSE -> if (category != PersonCategory.CIVIL) Sex.FEMALE else null
        Relation.SELF, Relation.OTHER -> null
    }
}
