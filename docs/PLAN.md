# NMConnect plan

## Why one app with two logins
One app with a Patient / Staff role is simpler to build, publish and update than two apps, and
both sides read the same data so nothing has to be synced. The role is stored on the user's profile
and enforced by the server's security rules, so a patient cannot see staff screens or other patients' data.
If the department later wants a separate staff app (or a web dashboard for the front desk), it can
reuse the same Firebase backend without changes.

## Stack
- Kotlin + Jetpack Compose (Material 3), minSdk 26 (Android 8.0)
- Firebase Authentication (email/password), Cloud Firestore (files stored in Firestore in chunks, free Spark plan)
- `DemoRepository` for running without a backend; `FirebaseRepository` for live use
- GitHub Actions builds the APK on every push

## Data model (Firestore collections)
| Collection | Key fields |
|---|---|
| users | name, email, phone, role (PATIENT/STAFF), hospitalId |
| appointments | patientId, type, dateTime, doctorName, status, queueNumber, notes |
| changeRequests | appointmentId, patientId, kind (RESCHEDULE/UNABLE_TO_COME/CANCEL), preferredDate, status, staffNote |
| reports | patientId, appointmentId, title, summary, fileUrl |
| documents | patientId, kind, fileName, fileUrl, note, reviewed |
| doctors | name, designation, opdDays, hours, availableToday, note |
| holidays | date, name |
| notifications | userId ("" = everyone), title, body, read |

## Done in v0.1
Everything listed in the README, in both Demo and Firebase modes.

## Next steps
1. **Push notifications** (Firebase Cloud Messaging + a Cloud Function that sends a push when a
   notification document is created), so patients are alerted even with the app closed.
2. **Appointment reminders** the day before, including preparation reminders (e.g. "start fasting at 4 AM").
3. **Slot capacity** per service per day (PET slots depend on FDG delivery), shown to patients when booking.
4. **Phone OTP login** for patients who don't use email.
5. **Languages**: add regional languages for instructions.
6. **Therapy follow-up schedule** (e.g. post-therapy scan, blood tests between Lu-177 cycles) with reminders.
7. Web dashboard for the front desk using the same backend.
8. Play Store release (signing key, privacy policy page, data-safety form).
