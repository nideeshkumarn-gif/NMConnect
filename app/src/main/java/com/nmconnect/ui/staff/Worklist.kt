package com.nmconnect.ui.staff

import android.content.Context
import android.content.Intent
import androidx.core.content.FileProvider
import com.nmconnect.data.Appointment
import com.nmconnect.data.PatientSource
import com.nmconnect.data.Person
import com.nmconnect.data.PersonCategory
import com.nmconnect.data.Relation
import com.nmconnect.data.ServiceCategory
import com.nmconnect.data.ServiceType
import com.nmconnect.data.Sex
import java.io.File
import java.time.LocalDate
import java.time.format.DateTimeFormatter

/**
 * Worklist CSV for the PET/CT and gamma reporting apps (their "Import worklist").
 * The column names and values follow the reporting apps' import format exactly.
 */
object Worklist {
    private val dmy = DateTimeFormatter.ofPattern("dd-MM-yyyy")

    /** Gamma reporter study names, so the import picks the right study template. */
    val gammaStudy: Map<ServiceType, String> = mapOf(
        ServiceType.BONE_SCAN to "Bone scan (whole body)",
        ServiceType.THREE_PHASE_BONE to "Three-phase bone scan",
        ServiceType.THYROID_SCAN to "Thyroid scan",
        ServiceType.RAIU to "Radioiodine uptake (RAIU)",
        ServiceType.I131_WBS to "I-131 whole body scan",
        ServiceType.PARATHYROID to "Parathyroid scan",
        ServiceType.PARATHYROID_DUAL to "Parathyroid scan - dual isotope",
        ServiceType.RENAL_DTPA to "Renal DTPA (dynamic, GFR)",
        ServiceType.RENAL_DTPA_ACEI to "Renal DTPA - ACE inhibitor (enalapril)",
        ServiceType.RENAL_DTPA_DONOR to "Renal DTPA - prospective renal donor",
        ServiceType.RENAL_EC to "Renal EC (dynamic)",
        ServiceType.RENAL_DMSA to "Renal DMSA (cortical)",
        ServiceType.DRCG to "Direct radionuclide cystography (DRCG)",
        ServiceType.MYOCARDIAL_PERFUSION to "Myocardial perfusion (stress / rest)",
        ServiceType.MPI_PHARMA to "MPI - pharmacological stress",
        ServiceType.MPI_REST to "MPI - rest (viability)",
        ServiceType.MUGA to "MUGA (gated blood pool)",
        ServiceType.LUNG_VQ to "Lung V/Q scan",
        ServiceType.LUNG_PERFUSION to "Lung perfusion scan",
        ServiceType.MAA_SHUNT to "MAA scan (right-to-left shunt)",
        ServiceType.HIDA to "Hepatobiliary (HIDA)",
        ServiceType.LIVER_SCAN to "Liver scan - HIDA, sulphur colloid and RBC",
        ServiceType.GASTRIC_EMPTYING to "Gastric emptying",
        ServiceType.GASTRIC_EMPTYING_LIQUID to "Gastric emptying - liquid",
        ServiceType.GE_REFLUX to "GE reflux study",
        ServiceType.GI_BLEED to "GI bleed scan",
        ServiceType.MECKELS to "Meckel's scan",
        ServiceType.HSA_PROTEIN_LOSS to "Tc-99m HSA scintigraphy (protein loss)",
        ServiceType.SALIVARY to "Salivary scintigraphy",
        ServiceType.LYMPHO_LIMBS to "Lymphoscintigraphy (limbs)",
        ServiceType.SENTINEL_NODE to "Lymphoscintigraphy / sentinel node",
        ServiceType.MIBG to "MIBG scan",
        ServiceType.BRAIN_SPECT to "Brain perfusion SPECT",
        ServiceType.DACRYO to "Dacryoscintigraphy",
        ServiceType.HSSG to "HSSG (hysterosalpingoscintigraphy)",
        ServiceType.TESTICULAR to "Testicular scintigraphy",
        ServiceType.PLEURO_PERITONEAL to "Pleuro-peritoneal scan",
        ServiceType.OTHER_GAMMA to "Other gamma study",
    )

    private fun tracer(t: ServiceType) = when (t) {
        ServiceType.PET_CT_FDG -> "18F-FDG"
        ServiceType.PET_CT_PSMA -> "68Ga-PSMA-11"
        ServiceType.PET_CT_DOTA -> "68Ga-DOTATATE"
        else -> ""
    }

    private fun relation(p: Person) = when (p.relation) {
        Relation.SELF -> "Self"
        Relation.SPOUSE -> when (p.sex) { Sex.FEMALE -> "Wife"; Sex.MALE -> "Husband"; else -> "Other" }
        Relation.SON -> "Son"
        Relation.DAUGHTER -> "Daughter"
        Relation.FATHER -> "Father"
        Relation.MOTHER -> "Mother"
        Relation.OTHER -> "Other"
    }

    private fun category(p: Person) = when (p.category) {
        PersonCategory.SERVICE -> "Serving"
        PersonCategory.VETERAN -> "Veteran"
        PersonCategory.CIVIL -> "Civilian"
    }

    private fun cell(s: String): String {
        val v = s.replace("\r", " ").replace("\n", " ").trim()
        return if (v.any { it == ',' || it == '"' }) "\"" + v.replace("\"", "\"\"") + "\"" else v
    }

    /** Builds the CSV text (with a UTF-8 byte order mark so Excel opens Indian names correctly). */
    fun csv(category: ServiceCategory, rows: List<Pair<Appointment, Person?>>): String {
        val header = listOf(
            "Patient ID", "Patient", "Age", "Sex", "Mobile", "Ser/Vet name", "Serving / Veteran", "Rank", "Relation",
            "Unit", "OPD / Ward", "Priority", "Referring doctor", "Referrer rank", "Referrer speciality", "Diagnosis",
            "Scan date", "Previous scan ID", "Indication",
            if (category == ServiceCategory.PET) "Tracer" else "Study",
        ) + (if (category == ServiceCategory.PET) listOf("Category") else emptyList()) + listOf("NMConnect ID")
        val lines = rows.sortedBy { it.first.dateTime }.map { (a, p) ->
            val urgent = a.priorityReason.isNotBlank() || a.source == PatientSource.ICU
            listOf(
                p?.patientCode.orEmpty(),
                a.patientName.ifBlank { p?.name.orEmpty() },
                p?.age?.takeIf { it > 0 }?.toString().orEmpty(),
                p?.sex?.label.orEmpty(),
                p?.mobile.orEmpty(),
                p?.servingName.orEmpty(),
                p?.let { category(it) }.orEmpty(),
                p?.servingRank.orEmpty(),
                p?.let { relation(it) }.orEmpty(),
                p?.unit.orEmpty(),
                a.source.label,
                if (urgent) "Urgent" else "Normal",
                a.referrerName, a.referrerRank, a.referrerSpeciality, a.diagnosis,
                com.nmconnect.data.Dates.toLocalDate(a.dateTime).format(dmy),
                a.previousScanId,
                a.indication.ifBlank { a.priorityReason },
                if (category == ServiceCategory.PET) tracer(a.type) else gammaStudy[a.type] ?: a.type.label,
            ).plus(if (category == ServiceCategory.PET) listOf(com.nmconnect.data.PetCategory.labelOf(a.petCategory)) else emptyList())
                .plus(a.id).joinToString(",") { cell(it) }
        }
        return "﻿" + (listOf(header.joinToString(",")) + lines).joinToString("\r\n") + "\r\n"
    }

    /** Saves the worklist and opens the share sheet (email, WhatsApp, Drive, Nearby Share…). */
    fun share(context: Context, category: ServiceCategory, day: LocalDate, rows: List<Pair<Appointment, Person?>>) {
        val dir = File(context.cacheDir, "shared").apply { mkdirs() }
        val name = "Worklist_${if (category == ServiceCategory.PET) "PET-CT" else "Gamma"}_${day}.csv"
        val file = File(dir, name)
        file.writeText(csv(category, rows), Charsets.UTF_8)
        val uri = FileProvider.getUriForFile(context, context.packageName + ".files", file)
        val send = Intent(Intent.ACTION_SEND).setType("text/csv")
            .putExtra(Intent.EXTRA_STREAM, uri)
            .putExtra(Intent.EXTRA_SUBJECT, name.removeSuffix(".csv"))
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        context.startActivity(Intent.createChooser(send, "Send worklist").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        com.nmconnect.NMConnectApp.repository.audit("EXPORT_WORKLIST", detail = "$name (${rows.size} patients)")
    }
}
