package com.nmconnect.data

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** Same cases as web/src/personEdit.test.ts. */
class PersonEditTest {
    private val base = Person(id = "p1", name = "Rajesh Kumr", sex = Sex.MALE, age = 54, category = PersonCategory.CIVIL, mobile = "9845012345", addedByStaff = true)

    @Test
    fun listsOnlyChangedFields() {
        val c = personChanges(base, base.copy(name = "Rajesh Kumar", age = 45))
        assertEquals(listOf("name", "age"), c.map { it.field })
        assertEquals("name: Rajesh Kumr → Rajesh Kumar; age: 54 → 45", describeChanges(c))
        assertEquals(emptyList<PersonChange>(), personChanges(base, base.copy(name = "Rajesh Kumr ")))
        assertEquals("hospital ID: (blank) → H12", describeChanges(personChanges(base, base.copy(hospitalId = "H12"))))
    }

    @Test
    fun warnsOnlyForAppUsers() {
        assertEquals("", editWarning(base, base.copy(mobile = "9000000000", name = "X")))
        val app = base.copy(accountId = "u1")
        assertTrue(editWarning(app, app.copy(mobile = "9000000000")).contains("mobile number"))
        assertEquals("", editWarning(app, app.copy(mobile = "+91 98450 12345")))
        assertTrue(editWarning(app, app.copy(name = "Rajesh Kumar")).contains("corrected name"))
    }
}
