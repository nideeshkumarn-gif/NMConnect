// Runs firestore.rules on the local emulator. `npm test` in this folder (needs Java 11+).
import { readFileSync } from "node:fs";
import { after, before, beforeEach, describe, test } from "node:test";
import { assertFails, assertSucceeds, initializeTestEnvironment } from "@firebase/rules-unit-testing";
import {
  addDoc, collection, deleteDoc, doc, getDoc, getDocs, query, serverTimestamp, setDoc, updateDoc, where,
} from "firebase/firestore";

let env;
const STAFF = "staff1", ADMIN = "admin1", P1 = "patient1", P2 = "patient2";

before(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-nmconnect",
    firestore: { rules: readFileSync(new URL("../firestore.rules", import.meta.url), "utf8") },
  });
});
after(() => env.cleanup());

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, "users", STAFF), { name: "Dr Staff", role: "STAFF", staffRole: "DOCTOR" });
    await setDoc(doc(db, "users", ADMIN), { name: "Head", role: "STAFF", staffRole: "DOCTOR", admin: true });
    await setDoc(doc(db, "users", P1), { name: "Patient One", role: "PATIENT" });
    await setDoc(doc(db, "users", P2), { name: "Patient Two", role: "PATIENT" });
    await setDoc(doc(db, "appointments", "a1"), { patientId: P1, type: "PET_CT_FDG", dateTime: 0, status: "REQUESTED" });
    await setDoc(doc(db, "appointments", "a2"), { patientId: P2, type: "PET_CT_FDG", dateTime: 0, status: "REQUESTED" });
    await setDoc(doc(db, "reports", "r1"), { patientId: P1, title: "PET report" });
    await setDoc(doc(db, "files", "f1"), { patientId: P1, size: 100, chunkCount: 1 });
    await setDoc(doc(db, "files", "f1", "chunks", "0"), { data: "x" });
    await setDoc(doc(db, "people", "pp1"), { accountId: P1, name: "Patient One" });
    await setDoc(doc(db, "notifications", "n1"), { userId: P1, title: "t", read: false });
    await setDoc(doc(db, "notifications", "n0"), { userId: "", title: "holiday", read: false });
    await setDoc(doc(db, "openSlots", "open1"), { status: "OPEN", type: "PET_CT_FDG", dateTime: 1, claimedBy: "", claimedByName: "" });
    await setDoc(doc(db, "openSlots", "claimed2"), { status: "CLAIMED", type: "PET_CT_FDG", dateTime: 1, claimedBy: P2, claimedByName: "Patient Two", claimedAppointmentId: "a2" });
    await setDoc(doc(db, "openSlots", "new3"), { status: "NEW", type: "PET_CT_FDG", dateTime: 1, claimedBy: "", claimedByName: "", claimedAppointmentId: "", notifiedAt: 0, notifiedBy: "" });
    await setDoc(doc(db, "staffNotes", "s1"), { authorUid: STAFF, text: "note" });
    await setDoc(doc(db, "auditLog", "l1"), { action: "VIEW_FILE", byUid: STAFF });
  });
});

const as = (uid) => env.authenticatedContext(uid).firestore();
const anon = () => env.unauthenticatedContext().firestore();

describe("not signed in", () => {
  test("can read nothing", async () => {
    for (const p of ["users/patient1", "appointments/a1", "reports/r1", "files/f1", "openSlots/open1", "doctors/d1", "scanDays/X"]) {
      await assertFails(getDoc(doc(anon(), p)));
    }
  });
});

describe("patient privacy", () => {
  test("reads own appointment, report, file, chunks, people, notifications", async () => {
    const db = as(P1);
    await assertSucceeds(getDoc(doc(db, "appointments", "a1")));
    await assertSucceeds(getDoc(doc(db, "reports", "r1")));
    await assertSucceeds(getDoc(doc(db, "files", "f1")));
    await assertSucceeds(getDoc(doc(db, "files", "f1", "chunks", "0")));
    await assertSucceeds(getDocs(query(collection(db, "people"), where("accountId", "==", P1))));
    await assertSucceeds(getDocs(query(collection(db, "notifications"), where("userId", "in", [P1, ""]))));
  });
  test("cannot read another patient's data", async () => {
    const db = as(P2);
    await assertFails(getDoc(doc(db, "users", P1)));
    await assertFails(getDoc(doc(db, "appointments", "a1")));
    await assertFails(getDoc(doc(db, "reports", "r1")));
    await assertFails(getDoc(doc(db, "files", "f1")));
    await assertFails(getDoc(doc(db, "files", "f1", "chunks", "0")));
    await assertFails(getDoc(doc(db, "people", "pp1")));
    await assertFails(getDoc(doc(db, "notifications", "n1")));
    await assertFails(getDocs(collection(db, "appointments")));
    await assertFails(getDocs(collection(db, "reports")));
    await assertFails(getDocs(collection(db, "users")));
  });
  test("cannot read staff-only collections", async () => {
    const db = as(P1);
    await assertFails(getDoc(doc(db, "staffNotes", "s1")));
    await assertFails(getDocs(collection(db, "followUps")));
    await assertFails(getDocs(collection(db, "teamPosts")));
    await assertFails(getDoc(doc(db, "auditLog", "l1")));
  });
  test("freed times: sees open ones and own claim, not another patient's claim", async () => {
    await assertSucceeds(getDocs(query(collection(as(P1), "openSlots"), where("status", "==", "OPEN"))));
    await assertSucceeds(getDocs(query(collection(as(P2), "openSlots"), where("claimedBy", "==", P2))));
    await assertFails(getDoc(doc(as(P1), "openSlots", "claimed2")));
    await assertFails(getDocs(query(collection(as(P1), "openSlots"), where("status", "in", ["OPEN", "CLAIMED"]))));
  });
});

describe("no self-made staff", () => {
  test("new account must be PATIENT", async () => {
    await assertFails(setDoc(doc(as("new1"), "users", "new1"), { name: "x", role: "STAFF" }));
    await assertSucceeds(setDoc(doc(as("new2"), "users", "new2"), { name: "x", role: "PATIENT" }));
  });
  test("patient cannot change their role or someone else's profile", async () => {
    await assertFails(updateDoc(doc(as(P1), "users", P1), { role: "STAFF" }));
    await assertSucceeds(updateDoc(doc(as(P1), "users", P1), { name: "New name" }));
    await assertFails(updateDoc(doc(as(P1), "users", P2), { name: "x" }));
    await assertFails(updateDoc(doc(as(P1), "users", P1), { admin: true }));
    await assertFails(updateDoc(doc(as(P1), "users", P1), { staffRole: "DOCTOR" }));
  });
});

describe("staff management (Admin only)", () => {
  test("Admin sets job title and admin rights, removes and restores access of staff", async () => {
    const db = as(ADMIN);
    await assertSucceeds(updateDoc(doc(db, "users", STAFF), { staffRole: "TECHNOLOGIST", staffUpdatedAt: 1, staffUpdatedBy: "Head" }));
    await assertSucceeds(updateDoc(doc(db, "users", STAFF), { admin: true }));
    await assertSucceeds(updateDoc(doc(db, "users", STAFF), { role: "FORMER_STAFF", admin: false }));
    await assertSucceeds(updateDoc(doc(db, "users", STAFF), { role: "STAFF" }));
    await assertFails(updateDoc(doc(db, "users", STAFF), { role: "STAFF", name: "Renamed" })); // only staff fields
    await assertFails(updateDoc(doc(db, "users", STAFF), { role: "SUPERUSER" }));
    await assertFails(updateDoc(doc(db, "users", STAFF), { role: "FORMER_STAFF", admin: true }));
  });
  test("a patient account never becomes staff, not even by an Admin", async () => {
    const db = as(ADMIN);
    await assertFails(updateDoc(doc(db, "users", P1), { role: "STAFF", staffRole: "TECHNOLOGIST", staffUpdatedAt: 1, staffUpdatedBy: "Head" }));
    await assertFails(updateDoc(doc(db, "users", P1), { role: "FORMER_STAFF" }));
    await assertFails(updateDoc(doc(db, "users", P1), { staffRole: "DOCTOR" }));
  });
  test("Admin adds a new staff account (made on the Staff & roles page) that must change its password", async () => {
    const db = as(ADMIN);
    const fresh = { uid: "new9", name: "Arun", email: "arun@x.in", phone: "", role: "STAFF", hospitalId: "", staffRole: "TECHNOLOGIST",
      admin: false, mustChangePassword: true, createdAt: 1, createdBy: "Head", staffUpdatedAt: 1, staffUpdatedBy: "Head" };
    await assertSucceeds(setDoc(doc(db, "users", "new9"), fresh));
    await assertFails(setDoc(doc(db, "users", "new10"), { ...fresh, uid: "new10", admin: true })); // no admin rights at creation
    await assertFails(setDoc(doc(db, "users", "new11"), { ...fresh, uid: "new11", mustChangePassword: false }));
    await assertFails(setDoc(doc(db, "users", "new12"), { ...fresh, uid: "new12", role: "SUPERUSER" }));
    await assertFails(setDoc(doc(db, "users", "new13"), { ...fresh, uid: "new13", extra: "x" }));
    await assertFails(setDoc(doc(db, "users", P1), fresh)); // can't overwrite an existing account this way
    await assertFails(setDoc(doc(as(STAFF), "users", "new14"), { ...fresh, uid: "new14" })); // staff without admin rights
    await assertFails(setDoc(doc(as("new15"), "users", "new15"), { ...fresh, uid: "new15" })); // nobody makes themselves staff
    // The new colleague clears the flag after changing the password, but can't touch staff fields.
    await assertSucceeds(updateDoc(doc(as("new9"), "users", "new9"), { mustChangePassword: false, passwordChangedAt: 2 }));
    await assertFails(updateDoc(doc(as("new9"), "users", "new9"), { admin: true }));
  });
  test("Admin can change own job title but not drop own access or admin rights", async () => {
    const db = as(ADMIN);
    await assertSucceeds(updateDoc(doc(db, "users", ADMIN), { staffRole: "OFFICE" }));
    await assertFails(updateDoc(doc(db, "users", ADMIN), { admin: false }));
    await assertFails(updateDoc(doc(db, "users", ADMIN), { role: "FORMER_STAFF", admin: false }));
  });
  test("staff without admin rights cannot manage staff or give themselves rights", async () => {
    const db = as(STAFF);
    await assertFails(updateDoc(doc(db, "users", P1), { role: "STAFF" }));
    await assertFails(updateDoc(doc(db, "users", STAFF), { admin: true }));
    await assertFails(updateDoc(doc(db, "users", STAFF), { staffRole: "RECEPTION" }));
    await assertSucceeds(updateDoc(doc(db, "users", STAFF), { phone: "123" }));
  });
  test("removed staff lose staff access", async () => {
    await env.withSecurityRulesDisabled((ctx) => updateDoc(doc(ctx.firestore(), "users", STAFF), { role: "FORMER_STAFF" }));
    await assertFails(getDocs(collection(as(STAFF), "appointments")));
    await assertFails(getDoc(doc(as(STAFF), "users", P1)));
  });
  test("staff change goes in the access log", async () => {
    await assertSucceeds(addDoc(collection(as(ADMIN), "auditLog"), { action: "STAFF_CHANGE", byUid: ADMIN, byName: "Head", at: serverTimestamp(), detail: "x" }));
  });
});

describe("patient writes are limited", () => {
  test("scan request must be unplanned; OPD may carry the chosen day", async () => {
    const db = as(P1);
    await assertSucceeds(addDoc(collection(db, "appointments"), { patientId: P1, type: "PET_CT_FDG", dateTime: 0, status: "REQUESTED", queueNumber: 0 }));
    await assertSucceeds(addDoc(collection(db, "appointments"), { patientId: P1, type: "OPD_CONSULT", dateTime: 5, status: "REQUESTED", queueNumber: 0 }));
    await assertFails(addDoc(collection(db, "appointments"), { patientId: P1, type: "PET_CT_FDG", dateTime: 5, status: "REQUESTED" }));
    await assertFails(addDoc(collection(db, "appointments"), { patientId: P1, type: "PET_CT_FDG", dateTime: 0, status: "CONFIRMED" }));
    await assertFails(addDoc(collection(db, "appointments"), { patientId: P2, type: "PET_CT_FDG", dateTime: 0, status: "REQUESTED" }));
  });
  test("can only confirm attendance on own appointment", async () => {
    await assertSucceeds(updateDoc(doc(as(P1), "appointments", "a1"), { patientConfirmedAt: 1 }));
    await assertFails(updateDoc(doc(as(P1), "appointments", "a1"), { status: "CONFIRMED" }));
    await assertFails(updateDoc(doc(as(P1), "appointments", "a2"), { patientConfirmedAt: 1 }));
  });
  test("can copy a corrected name from own profile onto own visit, and nothing else", async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, "people", "pp1"), { accountId: P1, name: "Kanhaya Tiwari" });
      await setDoc(doc(db, "people", "pp2"), { accountId: P2, name: "Someone Else" });
      await setDoc(doc(db, "appointments", "a3"), { patientId: P1, personId: "pp1", patientName: "Kanhaya Tiwri", type: "PET_CT_FDG", dateTime: 0, status: "REQUESTED" });
      await setDoc(doc(db, "appointments", "a4"), { patientId: P1, personId: "pp2", patientName: "Kanhaya Tiwri", type: "PET_CT_FDG", dateTime: 0, status: "REQUESTED" });
      await setDoc(doc(db, "appointments", "a5"), { patientId: P2, personId: "pp1", patientName: "Kanhaya Tiwri", type: "PET_CT_FDG", dateTime: 0, status: "REQUESTED" });
    });
    const db = as(P1);
    await assertSucceeds(updateDoc(doc(db, "appointments", "a3"), { patientName: "Kanhaya Tiwari" }));
    // Only the profile's own name, and only that field.
    await assertFails(updateDoc(doc(db, "appointments", "a3"), { patientName: "Anyone" }));
    await assertFails(updateDoc(doc(db, "appointments", "a3"), { patientName: "Kanhaya Tiwari", status: "CONFIRMED" }));
    // Not through someone else's profile, not on someone else's visit, not on a visit with no profile.
    await assertFails(updateDoc(doc(db, "appointments", "a4"), { patientName: "Someone Else" }));
    await assertFails(updateDoc(doc(db, "appointments", "a5"), { patientName: "Kanhaya Tiwari" }));
    await assertFails(updateDoc(doc(db, "appointments", "a1"), { patientName: "Patient One" }));
  });
  test("cannot write reports or notifications", async () => {
    await assertFails(setDoc(doc(as(P1), "reports", "r9"), { patientId: P1 }));
    await assertFails(updateDoc(doc(as(P1), "reports", "r1"), { title: "x" }));
    await assertFails(addDoc(collection(as(P1), "notifications"), { userId: "", title: "spam" }));
  });
  test("report: patient may only mark it opened or ask again (archived report)", async () => {
    await assertSucceeds(updateDoc(doc(as(P1), "reports", "r1"), { openedAt: 1 }));
    await assertSucceeds(updateDoc(doc(as(P1), "reports", "r1"), { reRequestedAt: 2 }));
    await assertFails(updateDoc(doc(as(P2), "reports", "r1"), { openedAt: 1 }));
    await assertFails(getDoc(doc(as(P1), "appMeta", "storage")));
    await assertSucceeds(getDoc(doc(as(STAFF), "appMeta", "storage")));
  });
  test("files: own file, only the announced chunks", async () => {
    const db = as(P1);
    await assertSucceeds(setDoc(doc(db, "files", "f2"), { patientId: P1, size: 1000, chunkCount: 2 }));
    await assertSucceeds(setDoc(doc(db, "files", "f2", "chunks", "1"), { data: "x" }));
    await assertFails(setDoc(doc(db, "files", "f2", "chunks", "2"), { data: "x" }));
    await assertFails(setDoc(doc(db, "files", "f2", "chunks", "junk"), { data: "x" }));
    await assertFails(setDoc(doc(db, "files", "f3"), { patientId: P1, size: 50 * 1024 * 1024, chunkCount: 2 }));
    await assertFails(setDoc(doc(as(P2), "files", "f1", "chunks", "5"), { data: "x" }));
  });
  test("claim a freed time only for own waiting request", async () => {
    const claim = (uid, apptId) => updateDoc(doc(as(uid), "openSlots", "open1"),
      { status: "CLAIMED", claimedBy: uid, claimedByName: "n", claimedAppointmentId: apptId });
    await assertFails(claim(P1, "a2"));
    await assertSucceeds(claim(P1, "a1"));
  });
});

describe("staff", () => {
  test("reads all patient data", async () => {
    const db = as(STAFF);
    await assertSucceeds(getDocs(collection(db, "appointments")));
    await assertSucceeds(getDoc(doc(db, "files", "f1", "chunks", "0")));
    await assertSucceeds(getDocs(collection(db, "openSlots")));
  });
  test("free slot stays hidden from patients until staff notify, and notify works only once", async () => {
    await assertFails(getDoc(doc(as(P1), "openSlots", "new3")));
    await assertFails(updateDoc(doc(as(P1), "openSlots", "new3"), { status: "CLAIMED", claimedBy: P1, claimedByName: "n", claimedAppointmentId: "a1" }));
    const notify = (uid, by = uid) => updateDoc(doc(as(uid), "openSlots", "new3"), { status: "OPEN", notifiedBy: by, notifiedByName: "x", notifiedAt: Date.now() });
    await assertFails(notify(P1));
    await assertFails(notify(STAFF, ADMIN)); // must be in own name
    await assertSucceeds(notify(STAFF));
    await assertFails(notify(ADMIN)); // second press refused
    await assertSucceeds(getDoc(doc(as(P1), "openSlots", "new3")));
    await assertSucceeds(updateDoc(doc(as(STAFF), "openSlots", "new3"), { notifiedCount: 2 }));
    await assertSucceeds(addDoc(collection(as(STAFF), "auditLog"), { action: "NOTIFY_SLOT", byUid: STAFF, byName: "Dr Staff", at: serverTimestamp(), detail: "x" }));
  });
  test("audit log is append-only, in own name, with server time", async () => {
    const db = as(STAFF);
    await assertSucceeds(addDoc(collection(db, "auditLog"), { action: "VIEW_FILE", byUid: STAFF, byName: "Dr Staff", at: serverTimestamp(), fileRef: "fs://f1", fileName: "r.pdf", patientId: P1 }));
    await assertFails(addDoc(collection(db, "auditLog"), { action: "VIEW_FILE", byUid: "someoneElse", at: serverTimestamp() }));
    await assertFails(addDoc(collection(db, "auditLog"), { action: "VIEW_FILE", byUid: STAFF, at: 12345 }));
    await assertFails(addDoc(collection(db, "auditLog"), { action: "ANYTHING", byUid: STAFF, at: serverTimestamp() }));
    for (const action of ["ADD_PATIENT", "BOOK", "WAITLIST", "CHANGE_DATE", "CHANGE_TIME", "UNPLAN", "CANCEL", "STATUS", "ANSWER_REQUEST"]) {
      await assertSucceeds(addDoc(collection(db, "auditLog"), { action, byUid: STAFF, byName: "Dr Staff", at: serverTimestamp(), detail: "Asha Roy: Bone scan on 18/12/2026, 9:30 AM" }));
      // A patient can't write in the log, even about their own visit.
      await assertFails(addDoc(collection(as(P1), "auditLog"), { action, byUid: P1, byName: "Patient", at: serverTimestamp() }));
    }
    await assertFails(updateDoc(doc(db, "auditLog", "l1"), { action: "EXPORT_LIST" }));
    await assertFails(deleteDoc(doc(db, "auditLog", "l1")));
    await assertFails(getDocs(collection(db, "auditLog"))); // only an Admin reads the log
    await assertSucceeds(getDocs(collection(as(ADMIN), "auditLog")));
    await assertFails(addDoc(collection(as(P1), "auditLog"), { action: "VIEW_FILE", byUid: P1, at: serverTimestamp() }));
  });
});

// Round 16: a patient added at reception (no app) is linked by staff to the app account they make later.
describe("linking a reception patient to their app account", () => {
  const seedReception = () => env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, "people", "rec1"), { accountId: "", name: "Ravi Menon", mobile: "9000000007", addedByStaff: true });
    await setDoc(doc(db, "appointments", "ra1"), { patientId: "", personId: "rec1", type: "BONE_SCAN", dateTime: 1, status: "REPORT_READY", requisitionUrl: "fs://rf1" });
    await setDoc(doc(db, "reports", "rr1"), { patientId: "", personId: "rec1", appointmentId: "ra1", title: "Bone scan", fileUrl: "fs://rp1" });
    await setDoc(doc(db, "files", "rf1"), { patientId: "", size: 100, chunkCount: 1 });
    await setDoc(doc(db, "files", "rf1", "chunks", "0"), { data: "x" });
    await setDoc(doc(db, "files", "rp1"), { patientId: "", size: 100, chunkCount: 1 });
    await setDoc(doc(db, "files", "rp1", "chunks", "0"), { data: "x" });
  });

  test("before linking, no patient can see a reception patient's records", async () => {
    await seedReception();
    for (const uid of [P1, P2]) {
      const db = as(uid);
      await assertFails(getDoc(doc(db, "people", "rec1")));
      await assertFails(getDoc(doc(db, "appointments", "ra1")));
      await assertFails(getDoc(doc(db, "reports", "rr1")));
      await assertFails(getDoc(doc(db, "files", "rp1")));
      await assertFails(getDoc(doc(db, "files", "rp1", "chunks", "0")));
      await assertFails(getDocs(query(collection(db, "people"), where("accountId", "==", ""))));
      await assertFails(getDocs(query(collection(db, "appointments"), where("patientId", "==", ""))));
    }
  });

  test("a patient can't link records to themselves", async () => {
    await seedReception();
    const db = as(P1);
    await assertFails(updateDoc(doc(db, "people", "rec1"), { accountId: P1 }));
    await assertFails(updateDoc(doc(db, "appointments", "ra1"), { patientId: P1 }));
    await assertFails(updateDoc(doc(db, "reports", "rr1"), { patientId: P1 }));
    await assertFails(updateDoc(doc(db, "files", "rp1"), { patientId: P1 }));
  });

  test("staff link: records move to the account, the patient can read them, others still can't", async () => {
    await seedReception();
    const s = as(STAFF);
    await assertSucceeds(updateDoc(doc(s, "people", "rec1"), { mergedInto: "pp1", linkedAccountId: P1, linkedAt: 1, linkedBy: STAFF, linkedByName: "Dr Staff" }));
    await assertSucceeds(updateDoc(doc(s, "appointments", "ra1"), { patientId: P1, personId: "pp1", linkedFromPersonId: "rec1" }));
    await assertSucceeds(updateDoc(doc(s, "reports", "rr1"), { patientId: P1, personId: "pp1", linkedFromPersonId: "rec1" }));
    await assertSucceeds(updateDoc(doc(s, "files", "rf1"), { patientId: P1 }));
    await assertSucceeds(updateDoc(doc(s, "files", "rp1"), { patientId: P1 }));
    await assertSucceeds(addDoc(collection(s, "notifications"), { userId: P1, title: "Your earlier records are now in the app", body: "x", read: false, createdAt: 1 }));
    await assertSucceeds(addDoc(collection(s, "auditLog"), { action: "LINK_PATIENT", byUid: STAFF, byName: "Dr Staff", at: serverTimestamp(), patientId: P1, detail: "x" }));
    await assertSucceeds(addDoc(collection(s, "auditLog"), { action: "UNLINK_PATIENT", byUid: STAFF, byName: "Dr Staff", at: serverTimestamp(), patientId: P1, detail: "x" }));

    const p1 = as(P1);
    await assertSucceeds(getDoc(doc(p1, "appointments", "ra1")));
    await assertSucceeds(getDoc(doc(p1, "reports", "rr1")));
    await assertSucceeds(getDoc(doc(p1, "files", "rp1", "chunks", "0")));
    await assertSucceeds(getDocs(query(collection(p1, "reports"), where("patientId", "==", P1))));
    await assertFails(getDoc(doc(p1, "people", "rec1"))); // the merged reception record stays staff only
    const p2 = as(P2);
    await assertFails(getDoc(doc(p2, "reports", "rr1")));
    await assertFails(getDoc(doc(p2, "files", "rp1")));
    // The patient still can't change the moved records beyond what they always could.
    await assertFails(updateDoc(doc(p1, "appointments", "ra1"), { linkedFromPersonId: "" }));
    await assertFails(updateDoc(doc(p1, "reports", "rr1"), { personId: "x" }));
  });

  test("a relative linked as a new profile is the patient's to edit; only staff can merge or hide a profile", async () => {
    await seedReception();
    await assertSucceeds(updateDoc(doc(as(STAFF), "people", "rec1"), { accountId: P1, linkedAccountId: P1, linkedAt: 1 }));
    const p1 = as(P1);
    await assertSucceeds(getDoc(doc(p1, "people", "rec1")));
    await assertSucceeds(setDoc(doc(p1, "people", "rec1"), { name: "Ravi K Menon", accountId: P1 }, { merge: true }));
    await assertFails(updateDoc(doc(p1, "people", "rec1"), { mergedInto: "pp1" }));
    await assertFails(updateDoc(doc(p1, "people", "pp1"), { mergedInto: "rec1" }));
    await assertFails(setDoc(doc(p1, "people", "new1"), { accountId: P1, name: "X", mergedInto: "pp1" }));
    await assertSucceeds(setDoc(doc(p1, "people", "new2"), { accountId: P1, name: "X" }));
    await assertFails(updateDoc(doc(p1, "people", "rec1"), { accountId: P2 })); // can't hand it to someone else
  });

  test("staff unlink: records go back to staff only", async () => {
    await seedReception();
    const s = as(STAFF);
    await updateDoc(doc(s, "reports", "rr1"), { patientId: P1, personId: "pp1", linkedFromPersonId: "rec1" });
    await updateDoc(doc(s, "files", "rp1"), { patientId: P1 });
    await assertSucceeds(getDoc(doc(as(P1), "reports", "rr1")));
    await assertSucceeds(updateDoc(doc(s, "reports", "rr1"), { patientId: "", personId: "rec1", linkedFromPersonId: "" }));
    await assertSucceeds(updateDoc(doc(s, "files", "rp1"), { patientId: "" }));
    await assertFails(getDoc(doc(as(P1), "reports", "rr1")));
    await assertFails(getDoc(doc(as(P1), "files", "rp1", "chunks", "0")));
  });
  test("staff correct a patient's details and log it; patients can't write the log", async () => {
    await seedReception();
    const s = as(STAFF);
    await assertSucceeds(updateDoc(doc(s, "people", "rec1"), { name: "Ravi K Menon", mobile: "9000000008" }));
    await assertSucceeds(updateDoc(doc(s, "appointments", "ra1"), { patientName: "Ravi K Menon" }));
    await assertSucceeds(addDoc(collection(s, "auditLog"), { action: "EDIT_PATIENT", byUid: STAFF, byName: "Dr Staff", at: serverTimestamp(), detail: "name: Ravi Menon → Ravi K Menon" }));
    await assertFails(addDoc(collection(as(P1), "auditLog"), { action: "EDIT_PATIENT", byUid: P1, byName: "P", at: serverTimestamp(), detail: "x" }));
    await assertFails(updateDoc(doc(as(P1), "people", "rec1"), { name: "Someone else" }));
  });
});

describe("FDG planning settings (round 18)", () => {
  const rules = (uid, over = {}) => ({
    opdPerDay: 3, wardPerDay: 3, fresh: 40, recurrence: 30, interim: 20, notSet: 20, followUp: 10, perWaitDay: 1, maxWaitPoints: 30,
    urgent: 50, dischargeSoonDays: 7, dischargeSoon: 25, icuFirst: true, spillOver: true, spillDaysBefore: 1, reportTime: "08:30",
    horizonDays: 120, updatedAt: 1, updatedBy: uid, updatedByName: "Head", ...over,
  });
  test("an Admin saves them and logs it; all staff read them", async () => {
    await assertSucceeds(setDoc(doc(as(ADMIN), "settings", "fdgPlanning"), rules(ADMIN, { opdPerDay: 4, wardPerDay: 2 })));
    await assertSucceeds(addDoc(collection(as(ADMIN), "auditLog"), { action: "FDG_SETTINGS", byUid: ADMIN, byName: "Head", at: serverTimestamp(), detail: "OPD places 3 → 4" }));
    await assertSucceeds(getDoc(doc(as(STAFF), "settings", "fdgPlanning")));
  });
  test("other staff, patients and bad values are refused", async () => {
    await assertFails(setDoc(doc(as(STAFF), "settings", "fdgPlanning"), rules(STAFF)));
    await assertFails(setDoc(doc(as(P1), "settings", "fdgPlanning"), rules(P1)));
    await assertFails(getDoc(doc(as(P1), "settings", "fdgPlanning")));
    await assertFails(setDoc(doc(as(ADMIN), "settings", "fdgPlanning"), rules(ADMIN, { opdPerDay: 99 })));
    await assertFails(setDoc(doc(as(ADMIN), "settings", "fdgPlanning"), rules(ADMIN, { reportTime: "8.30am" })));
    await assertFails(setDoc(doc(as(ADMIN), "settings", "fdgPlanning"), rules(ADMIN, { extra: 1 })));
    await assertFails(setDoc(doc(as(ADMIN), "settings", "fdgPlanning"), rules(STAFF)));
    await assertFails(setDoc(doc(as(ADMIN), "settings", "other"), rules(ADMIN)));
  });
});

describe("delete test patient (round 19, Admin only)", () => {
  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, "followUpRequests", "q1"), { patientId: P1, status: "OPEN" });
      await setDoc(doc(db, "followUpRequests", "q1", "replies", "rp1"), { fromUid: P1, fromStaff: false, text: "ok" });
    });
  });
  test("an Admin deletes the patient record, visits, replies, staff notes and the patient's account record", async () => {
    const db = as(ADMIN);
    await assertSucceeds(deleteDoc(doc(db, "followUpRequests", "q1", "replies", "rp1")));
    await assertSucceeds(deleteDoc(doc(db, "staffNotes", "s1")));
    await assertSucceeds(deleteDoc(doc(db, "appointments", "a1")));
    await assertSucceeds(deleteDoc(doc(db, "people", "pp1")));
    await assertSucceeds(deleteDoc(doc(db, "users", P1)));
    await assertSucceeds(addDoc(collection(db, "auditLog"), { action: "DELETE_PATIENT", byUid: ADMIN, byName: "Head", at: serverTimestamp(), detail: "Test: deleted" }));
  });
  test("an Admin can never delete a staff account this way", async () => {
    await assertFails(deleteDoc(doc(as(ADMIN), "users", STAFF)));
  });
  test("other staff and patients can't delete patients, visits, replies or accounts", async () => {
    for (const uid of [STAFF, P1]) {
      const db = as(uid);
      await assertFails(deleteDoc(doc(db, "people", "pp1")));
      await assertFails(deleteDoc(doc(db, "appointments", "a1")));
      await assertFails(deleteDoc(doc(db, "users", P1)));
      await assertFails(deleteDoc(doc(db, "followUpRequests", "q1", "replies", "rp1")));
    }
    await assertFails(deleteDoc(doc(as(P1), "staffNotes", "s1")));
  });
});

describe("delete a wrong staff entry (round 20, Admin only)", () => {
  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, "users", "wrong1"), { name: "Typo", email: "a@gmial.com", role: "STAFF", admin: false, mustChangePassword: true });
      await setDoc(doc(db, "users", "wrong2"), { name: "Typo removed", email: "b@gmial.com", role: "FORMER_STAFF", admin: false, mustChangePassword: true });
      await setDoc(doc(db, "users", "newAdmin"), { name: "Fresh admin", role: "STAFF", admin: true, mustChangePassword: true });
      await setDoc(doc(db, "users", "used1"), { name: "Worked here", role: "FORMER_STAFF", admin: false, mustChangePassword: false });
      await setDoc(doc(db, "users", "freshPatient"), { name: "Pat", role: "PATIENT", mustChangePassword: true });
    });
  });
  test("an Admin deletes never-signed-in staff entries and logs it", async () => {
    const db = as(ADMIN);
    await assertSucceeds(deleteDoc(doc(db, "users", "wrong1")));
    await assertSucceeds(deleteDoc(doc(db, "users", "wrong2")));
    await assertSucceeds(addDoc(collection(db, "auditLog"), { action: "DELETE_STAFF", byUid: ADMIN, byName: "Head", at: serverTimestamp(), detail: "Typo: deleted" }));
  });
  test("never someone who signed in, another Admin, or themself", async () => {
    const db = as(ADMIN);
    await assertFails(deleteDoc(doc(db, "users", "used1")));
    await assertFails(deleteDoc(doc(db, "users", "newAdmin")));
    await assertFails(deleteDoc(doc(db, "users", STAFF)));
    await assertFails(deleteDoc(doc(db, "users", ADMIN)));
  });
  test("a fresh Admin can't delete themself either", async () => {
    await assertFails(deleteDoc(doc(as("newAdmin"), "users", "newAdmin")));
  });
  test("other staff and patients can't delete staff entries", async () => {
    await assertFails(deleteDoc(doc(as(STAFF), "users", "wrong1")));
    await assertFails(deleteDoc(doc(as(P1), "users", "wrong1")));
    await assertFails(deleteDoc(doc(as("wrong1"), "users", "wrong1")));
  });
});

describe("custom job titles (round 20)", () => {
  test("an Admin types a custom title for a colleague, a new colleague or themself", async () => {
    const db = as(ADMIN);
    await assertSucceeds(updateDoc(doc(db, "users", STAFF), { staffRole: "Medical physicist", staffUpdatedAt: 1, staffUpdatedBy: "Head" }));
    await assertSucceeds(updateDoc(doc(db, "users", ADMIN), { staffRole: "Head of Department", staffUpdatedAt: 1, staffUpdatedBy: "Head" }));
    await assertSucceeds(setDoc(doc(db, "users", "new8"), { uid: "new8", name: "Mini", email: "mini@x.in", phone: "", role: "STAFF", hospitalId: "",
      staffRole: "Radiation safety officer", admin: false, mustChangePassword: true, createdAt: 1, createdBy: "Head", staffUpdatedAt: 1, staffUpdatedBy: "Head" }));
  });
  test("a title longer than 40 characters is refused", async () => {
    const long = "x".repeat(41);
    await assertFails(updateDoc(doc(as(ADMIN), "users", STAFF), { staffRole: long, staffUpdatedAt: 1, staffUpdatedBy: "Head" }));
    await assertFails(setDoc(doc(as(ADMIN), "users", "new7"), { uid: "new7", name: "L", email: "l@x.in", phone: "", role: "STAFF", hospitalId: "",
      staffRole: long, admin: false, mustChangePassword: true, createdAt: 1, createdBy: "Head", staffUpdatedAt: 1, staffUpdatedBy: "Head" }));
  });
  test("other staff still can't set titles", async () => {
    await assertFails(updateDoc(doc(as(STAFF), "users", STAFF), { staffRole: "Chief" }));
  });
});

describe("notices to patients (round 21)", () => {
  const notice = (uid) => ({ title: "FDG PET-CT paused", text: "Isotope not available. We will tell you when it restarts.", createdAt: 1, authorUid: uid, authorName: "Dr Staff", endedAt: 0, endedBy: "", notificationId: "" });
  test("staff post, end and remove a notice; every signed-in patient reads it", async () => {
    const ref = doc(as(STAFF), "patientNotices", "pn1");
    await assertSucceeds(setDoc(ref, notice(STAFF)));
    await assertSucceeds(getDoc(doc(as(P1), "patientNotices", "pn1")));
    await assertSucceeds(getDocs(collection(as(P2), "patientNotices")));
    await assertSucceeds(updateDoc(doc(as(ADMIN), "patientNotices", "pn1"), { endedAt: 5, endedBy: "Head" }));
    await assertSucceeds(deleteDoc(doc(as(STAFF), "patientNotices", "pn1")));
  });
  test("patients can't post, change or remove notices; nobody signed out reads them", async () => {
    await assertFails(setDoc(doc(as(P1), "patientNotices", "pn2"), notice(P1)));
    await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), "patientNotices", "pn3"), notice(STAFF)));
    await assertFails(updateDoc(doc(as(P1), "patientNotices", "pn3"), { endedAt: 5 }));
    await assertFails(deleteDoc(doc(as(P1), "patientNotices", "pn3")));
    await assertFails(getDoc(doc(anon(), "patientNotices", "pn3")));
  });
  test("staff can't post in someone else's name or post an ended notice", async () => {
    await assertFails(setDoc(doc(as(STAFF), "patientNotices", "pn4"), notice(ADMIN)));
    await assertFails(setDoc(doc(as(STAFF), "patientNotices", "pn5"), { ...notice(STAFF), endedAt: 3 }));
    await assertFails(setDoc(doc(as(STAFF), "patientNotices", "pn6"), { ...notice(STAFF), title: "" }));
  });
});

describe("questions from patients (round 21)", () => {
  const question = (uid) => ({ patientId: uid, personId: "pp1", patientName: "Patient One", mobile: "9876543210", topic: "", text: "Is the FDG scan available next week?",
    status: "OPEN", createdAt: 1, lastMessageAt: 1, lastFromStaff: false, lastPreview: "Is the FDG scan available next week?", lastByName: "Patient One", closedBy: "" });
  const seed = () => env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, "enquiries", "q1"), question(P1));
    await setDoc(doc(db, "enquiries", "q1", "messages", "m1"), { fromUid: P1, fromStaff: false, fromName: "Patient One", text: "Is the FDG scan available next week?", createdAt: 1 });
  });
  test("a patient asks a question and writes its first message", async () => {
    const db = as(P1);
    await assertSucceeds(setDoc(doc(db, "enquiries", "q9"), question(P1)));
    await assertSucceeds(setDoc(doc(db, "enquiries", "q9", "messages", "m1"), { fromUid: P1, fromStaff: false, fromName: "Patient One", text: "Hello", createdAt: 1 }));
  });
  test("a patient can't ask in another patient's name, as answered, or with extra fields", async () => {
    await assertFails(setDoc(doc(as(P2), "enquiries", "q8"), question(P1)));
    await assertFails(setDoc(doc(as(P1), "enquiries", "q7"), { ...question(P1), status: "ANSWERED" }));
    await assertFails(setDoc(doc(as(P1), "enquiries", "q6"), { ...question(P1), admin: true }));
    await assertFails(setDoc(doc(as(P1), "enquiries", "q5"), { ...question(P1), text: "" }));
  });
  test("only the patient who asked and staff read the question and its messages", async () => {
    await seed();
    await assertSucceeds(getDoc(doc(as(P1), "enquiries", "q1")));
    await assertSucceeds(getDocs(collection(as(P1), "enquiries", "q1", "messages")));
    await assertSucceeds(getDocs(query(collection(as(P1), "enquiries"), where("patientId", "==", P1))));
    await assertSucceeds(getDoc(doc(as(STAFF), "enquiries", "q1")));
    await assertSucceeds(getDocs(collection(as(STAFF), "enquiries", "q1", "messages")));
    await assertFails(getDoc(doc(as(P2), "enquiries", "q1")));
    await assertFails(getDocs(collection(as(P2), "enquiries", "q1", "messages")));
    await assertFails(getDocs(collection(as(P2), "enquiries")));
  });
  test("any staff member replies and marks it answered", async () => {
    await seed();
    const db = as(STAFF);
    await assertSucceeds(setDoc(doc(db, "enquiries", "q1", "messages", "m2"), { fromUid: STAFF, fromStaff: true, fromName: "Dr Staff", text: "Not yet, we will tell you.", createdAt: 2 }));
    await assertSucceeds(updateDoc(doc(db, "enquiries", "q1"), { status: "ANSWERED", lastMessageAt: 2, lastFromStaff: true, lastPreview: "Not yet", lastByName: "Dr Staff" }));
  });
  test("a patient can't write as staff, mark it answered or write in someone else's question", async () => {
    await seed();
    await assertFails(setDoc(doc(as(P1), "enquiries", "q1", "messages", "m3"), { fromUid: P1, fromStaff: true, fromName: "Patient One", text: "x", createdAt: 2 }));
    await assertFails(updateDoc(doc(as(P1), "enquiries", "q1"), { status: "ANSWERED", lastFromStaff: true }));
    await assertFails(updateDoc(doc(as(P1), "enquiries", "q1"), { patientId: P2 }));
    await assertFails(setDoc(doc(as(P2), "enquiries", "q1", "messages", "m4"), { fromUid: P2, fromStaff: false, fromName: "Patient Two", text: "x", createdAt: 2 }));
    await assertFails(updateDoc(doc(as(P2), "enquiries", "q1"), { status: "CLOSED" }));
  });
  test("the patient writes again or closes their own question", async () => {
    await seed();
    const db = as(P1);
    await assertSucceeds(setDoc(doc(db, "enquiries", "q1", "messages", "m5"), { fromUid: P1, fromStaff: false, fromName: "Patient One", text: "Thank you", createdAt: 3 }));
    await assertSucceeds(updateDoc(doc(db, "enquiries", "q1"), { status: "OPEN", lastMessageAt: 3, lastFromStaff: false, lastPreview: "Thank you", lastByName: "Patient One" }));
    await assertSucceeds(updateDoc(doc(db, "enquiries", "q1"), { status: "CLOSED", closedBy: "Patient One" }));
  });
  test("the patient closes a question after staff answered, but can't mark it answered", async () => {
    await seed();
    await assertSucceeds(updateDoc(doc(as(STAFF), "enquiries", "q1"), { status: "ANSWERED", lastFromStaff: true, lastMessageAt: 2 }));
    await assertSucceeds(updateDoc(doc(as(P1), "enquiries", "q1"), { status: "CLOSED", closedBy: "Patient One" }));
    await assertFails(updateDoc(doc(as(P1), "enquiries", "q1"), { status: "ANSWERED" }));
  });
  test("messages can't be changed; only an Admin removes them", async () => {
    await seed();
    await assertFails(updateDoc(doc(as(P1), "enquiries", "q1", "messages", "m1"), { text: "edited" }));
    await assertFails(updateDoc(doc(as(STAFF), "enquiries", "q1", "messages", "m1"), { text: "edited" }));
    await assertFails(deleteDoc(doc(as(STAFF), "enquiries", "q1", "messages", "m1")));
    await assertFails(deleteDoc(doc(as(P1), "enquiries", "q1")));
    await assertSucceeds(deleteDoc(doc(as(ADMIN), "enquiries", "q1", "messages", "m1")));
    await assertSucceeds(deleteDoc(doc(as(ADMIN), "enquiries", "q1")));
  });
});

describe("closing and restoring an app account (round 24)", () => {
  const OLD = "old1", NEW = "new1", EMAIL = "asha@gmail.com";
  const withEmail = (uid, email, verified = true) => env.authenticatedContext(uid, { email, email_verified: verified }).firestore();
  const closed = { uid: OLD, email: EMAIL, name: "Asha", closedAt: 1000, restoredTo: "", restoredAt: 0 };
  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, "users", OLD), { name: "Asha", role: "PATIENT", email: EMAIL });
      await setDoc(doc(db, "people", "po"), { accountId: OLD, name: "Asha", createdAt: 500 });
      await setDoc(doc(db, "appointments", "ao"), { patientId: OLD, type: "BONE_SCAN", dateTime: 0, status: "REQUESTED" });
      await setDoc(doc(db, "reports", "ro"), { patientId: OLD, title: "Bone scan" });
      await setDoc(doc(db, "files", "fo"), { patientId: OLD, size: 10, chunkCount: 1 });
      await setDoc(doc(db, "notifications", "no"), { userId: OLD, title: "t", read: false });
    });
  });
  const seedClosed = () => env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), "closedAccounts", EMAIL), closed);
    await setDoc(doc(ctx.firestore(), "users", NEW), { name: "Asha", role: "PATIENT" });
    await setDoc(doc(ctx.firestore(), "people", "pn"), { accountId: NEW, name: "Asha", createdAt: 2000 });
  });

  test("a patient closes their own account; nobody can close one for another login or email", async () => {
    await assertSucceeds(setDoc(doc(withEmail(OLD, EMAIL, false), "closedAccounts", EMAIL), closed));
    await assertFails(setDoc(doc(withEmail(P1, "x@y.in"), "closedAccounts", EMAIL), { ...closed, uid: P1 }));
    await assertFails(setDoc(doc(withEmail(P1, EMAIL), "closedAccounts", "other@y.in"), { ...closed, uid: P1, email: "other@y.in" }));
    await assertFails(setDoc(doc(withEmail(OLD, EMAIL), "closedAccounts", "b@y.in"), { ...closed, email: "b@y.in" }));
  });

  test("a new login with the same verified email claims it and moves the old records", async () => {
    await seedClosed();
    const db = withEmail(NEW, EMAIL);
    await assertSucceeds(getDoc(doc(db, "closedAccounts", EMAIL)));
    await assertFails(updateDoc(doc(db, "users", NEW), { restoredFrom: OLD })); // must claim first
    await assertSucceeds(updateDoc(doc(db, "closedAccounts", EMAIL), { restoredTo: NEW, restoredAt: 3000 }));
    await assertSucceeds(updateDoc(doc(db, "users", NEW), { restoredFrom: OLD }));
    for (const [col, field] of [["appointments", "patientId"], ["reports", "patientId"], ["files", "patientId"], ["people", "accountId"], ["notifications", "userId"]]) {
      const found = await assertSucceeds(getDocs(query(collection(db, col), where(field, "==", OLD))));
      if (!found.size) throw new Error(`nothing found in ${col}`);
    }
    await assertFails(updateDoc(doc(db, "appointments", "ao"), { patientId: NEW, status: "CONFIRMED" })); // only the owner field
    await assertSucceeds(updateDoc(doc(db, "appointments", "ao"), { patientId: NEW }));
    await assertSucceeds(updateDoc(doc(db, "reports", "ro"), { patientId: NEW }));
    await assertSucceeds(updateDoc(doc(db, "files", "fo"), { patientId: NEW }));
    await assertSucceeds(updateDoc(doc(db, "notifications", "no"), { userId: NEW }));
    await assertSucceeds(updateDoc(doc(db, "people", "po"), { accountId: NEW, accountClosedAt: 0, restoredAt: 3000 }));
    // The fresh sign-up's own profile folds into the restored one.
    await assertSucceeds(updateDoc(doc(db, "people", "pn"), { mergedInto: "po", mergedAt: 3000 }));
  });

  test("an unverified email, another email or a second claim can't restore", async () => {
    await seedClosed();
    await assertFails(updateDoc(doc(withEmail(NEW, EMAIL, false), "closedAccounts", EMAIL), { restoredTo: NEW, restoredAt: 1 }));
    await assertFails(getDoc(doc(withEmail(P2, "p2@y.in"), "closedAccounts", EMAIL)));
    await assertFails(updateDoc(doc(withEmail(P2, "p2@y.in"), "users", P2), { restoredFrom: OLD }));
    await assertFails(getDoc(doc(withEmail(P2, "p2@y.in"), "appointments", "ao")));
    await assertSucceeds(updateDoc(doc(withEmail(NEW, EMAIL), "closedAccounts", EMAIL), { restoredTo: NEW, restoredAt: 1 }));
    await assertFails(updateDoc(doc(withEmail("third", EMAIL), "closedAccounts", EMAIL), { restoredTo: "third", restoredAt: 2 }));
    // Without restoredFrom, a patient can't touch another login's records.
    await assertFails(updateDoc(doc(withEmail(P2, "p2@y.in"), "appointments", "ao"), { patientId: P2 }));
  });

  test("a profile made before the account closed can't be folded away", async () => {
    await seedClosed();
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), "people", "pnOld"), { accountId: NEW, name: "Mother", createdAt: 10 });
    });
    const db = withEmail(NEW, EMAIL);
    await updateDoc(doc(db, "closedAccounts", EMAIL), { restoredTo: NEW, restoredAt: 3000 });
    await assertFails(updateDoc(doc(db, "people", "pnOld"), { mergedInto: "pn", mergedAt: 3000 }));
  });

  test("staff read it and mark it reactivated; a patient can't", async () => {
    await seedClosed();
    await assertSucceeds(getDoc(doc(as(STAFF), "closedAccounts", EMAIL)));
    await assertSucceeds(updateDoc(doc(as(STAFF), "closedAccounts", EMAIL), { reactivatedAt: 5, reactivatedBy: STAFF, reactivatedByName: "Dr Staff" }));
    await assertFails(updateDoc(doc(as(STAFF), "closedAccounts", EMAIL), { restoredTo: STAFF }));
    await assertFails(updateDoc(doc(withEmail(NEW, EMAIL), "closedAccounts", EMAIL), { reactivatedAt: 6, reactivatedBy: NEW, reactivatedByName: "x" }));
    await assertSucceeds(addDoc(collection(as(STAFF), "auditLog"), { action: "REACTIVATE_ACCOUNT", byUid: STAFF, byName: "Dr Staff", at: serverTimestamp() }));
  });

  test("the patient takes the record back if removing the login failed", async () => {
    await env.withSecurityRulesDisabled(async (ctx) => { await setDoc(doc(ctx.firestore(), "closedAccounts", EMAIL), closed); });
    await assertFails(deleteDoc(doc(withEmail(P2, "p2@y.in"), "closedAccounts", EMAIL)));
    await assertSucceeds(deleteDoc(doc(withEmail(OLD, EMAIL, false), "closedAccounts", EMAIL)));
  });
});

describe("remove test items (round 23, Admin only)", () => {
  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, "consults", "c1"), { patientId: P1, doctorUid: STAFF, status: "OPEN", question: "test" });
      await setDoc(doc(db, "consults", "c1", "messages", "m1"), { fromUid: P1, text: "hello" });
      await setDoc(doc(db, "teamPosts", "tp1"), { authorUid: STAFF, kind: "ANNOUNCEMENT", text: "test" });
      await setDoc(doc(db, "teamPosts", "tp1", "comments", "tc1"), { authorUid: STAFF, text: "ok" });
      await setDoc(doc(db, "patientNotices", "pn1"), { authorUid: STAFF, title: "FDG paused", text: "", endedAt: 0 });
    });
  });
  test("an Admin opens and deletes a teleconsultation with its messages, team posts and comments, and logs it", async () => {
    const db = as(ADMIN);
    await assertSucceeds(getDocs(collection(db, "consults")));
    await assertSucceeds(getDocs(collection(db, "consults", "c1", "messages")));
    await assertSucceeds(deleteDoc(doc(db, "consults", "c1", "messages", "m1")));
    await assertSucceeds(deleteDoc(doc(db, "consults", "c1")));
    await assertSucceeds(deleteDoc(doc(db, "teamPosts", "tp1", "comments", "tc1")));
    await assertSucceeds(deleteDoc(doc(db, "teamPosts", "tp1")));
    await assertSucceeds(deleteDoc(doc(db, "patientNotices", "pn1")));
    await assertSucceeds(deleteDoc(doc(db, "notifications", "n0")));
    await assertSucceeds(addDoc(collection(db, "auditLog"), { action: "DELETE_ITEM", byUid: ADMIN, byName: "Head", at: serverTimestamp(), detail: "Notice: deleted" }));
  });
  test("other staff still can't open someone else's teleconsultation or delete one, or delete others' team posts", async () => {
    const db = as("staff2");
    await env.withSecurityRulesDisabled(async (ctx) => setDoc(doc(ctx.firestore(), "users", "staff2"), { name: "Other", role: "STAFF" }));
    await assertFails(getDoc(doc(db, "consults", "c1")));
    await assertFails(getDocs(collection(db, "consults", "c1", "messages")));
    await assertFails(deleteDoc(doc(db, "consults", "c1")));
    await assertFails(deleteDoc(doc(db, "teamPosts", "tp1")));
    await assertFails(deleteDoc(doc(db, "teamPosts", "tp1", "comments", "tc1")));
  });
  test("the consult's own doctor and patient can't delete it", async () => {
    await assertFails(deleteDoc(doc(as(STAFF), "consults", "c1")));
    await assertFails(deleteDoc(doc(as(P1), "consults", "c1")));
    await assertFails(deleteDoc(doc(as(P1), "consults", "c1", "messages", "m1")));
  });
});
