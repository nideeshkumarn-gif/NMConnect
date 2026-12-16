package com.nmconnect.data

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class NamesTest {
    @Test fun capitalsEachWord() {
        assertEquals("Samir Kumar Chatterjee", Names.titleCase("samir KUMAR chatterjee"))
        assertEquals("Samir ", Names.titleCase("samir "))
        assertEquals("Dr. A.K. D'Souza-Menon", Names.titleCase("dr. a.k. d'souza-menon"))
        assertEquals("", Names.titleCase(""))
    }

    @Test fun keepsLength() {
        val typed = "  mARY   ann  "
        assertEquals(typed.length, Names.titleCase(typed).length)
        assertEquals("  Mary   Ann  ", Names.titleCase(typed))
    }

    @Test fun sexFromRelation() {
        assertEquals(Sex.MALE, Names.sexFor(Relation.SON, PersonCategory.SERVICE))
        assertEquals(Sex.FEMALE, Names.sexFor(Relation.MOTHER, PersonCategory.CIVIL))
        assertEquals(Sex.FEMALE, Names.sexFor(Relation.SPOUSE, PersonCategory.VETERAN))
        assertNull(Names.sexFor(Relation.SPOUSE, PersonCategory.CIVIL))
        assertNull(Names.sexFor(Relation.SELF, PersonCategory.SERVICE))
    }
}
