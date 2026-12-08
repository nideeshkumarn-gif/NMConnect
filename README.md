# NMConnect

An Android app that connects patients with a Nuclear Medicine department.
One app, two kinds of login: **Patient** and **Doctor / Staff**. Both work on the same live data,
so what staff do (confirm, reschedule, publish a report) shows up for the patient straight away.

## What it does

**Patients**
- Request appointments for PET-CT, gamma camera scans and OPD, with a preferred date and time slot
  (Sundays and department holidays are blocked)
- See upcoming appointments, status, and queue token after check-in
- Ask to **reschedule**, say they are **unable to come**, or **cancel**, and see the department's reply
- Get a notification when a **report is ready**, read the summary and **download the PDF**
- See **therapy** schedules (I-131, Lu-177 PSMA / DOTATATE), what to do before therapy and radiation precautions after
- **Send documents**: therapy documents, follow-up reports, previous scans, referrals (PDF or photo)
- **Doctors' OPD days and availability** and the **holiday list**
- **Scan preparation** for each test (fasting, hydration, medicines)
- **Radiation safety** advice after scans and therapy
- **Contact & directions**: call, email, open in Maps
- In-app **notifications** from the department

**Doctors / staff**
- **Day list** with check-in (auto token number), done, no-show
- Confirm or decline new appointment requests
- Approve or decline reschedule / cancel / unable-to-come requests, with a note to the patient
- **Publish reports** (summary + signed PDF); the patient is notified
- See documents patients sent and mark them reviewed
- **Schedule therapy** or scans for a patient
- Set **doctor availability** and notes, add or remove **holidays** (patients are notified)

## Two apps
- **NMConnect** for patients (patient login only), shared by QR code: see [docs/DISTRIBUTION.md](docs/DISTRIBUTION.md)
- **NMConnect Staff** for department phones (staff login only)

Both use the same backend, so every staff member and the patient see changes straight away.

## Try it now (Demo mode)

Every push builds APKs on GitHub Actions.

1. Open the **Actions** tab → latest **Build Android APK** run → download **NMConnect-patient-debug-apk** or **NMConnect-staff-debug-apk**.
2. Unzip and install the `.apk` on an Android phone (allow "install from unknown sources").
3. Patient app: mobile `9000000001`, code `123456`. Staff app: `staff@demo`, any password.

Demo mode uses sample data kept only on the phone, and it resets when the app closes.
**Never enter real patient information in Demo mode.**

## Going live with Firebase

1. Create a project at <https://console.firebase.google.com> (choose a region close to the hospital, e.g. `asia-south1`).
2. Add an Android app with package name `com.nmconnect` and download `google-services.json`.
3. Enable **Authentication → Email/Password**, **Firestore**, and **Storage**.
4. Deploy the security rules in this repo: `firebase deploy --only firestore:rules,storage`.
5. Either put `google-services.json` in `app/` (it is git-ignored) for local builds, or add its contents as a
   repository secret named `GOOGLE_SERVICES_JSON` so GitHub Actions builds the live version.
6. Create staff accounts: add the user in Firebase Authentication, then in Firestore create
   `users/{uid}` with `role: "STAFF"` and `name`. Patients register themselves in the app.
7. Add doctors in the app (Manage tab) or in Firestore `doctors`.
8. Edit `app/src/main/java/com/nmconnect/data/Guides.kt` with your department's address, phone and approved
   patient instructions.

Step-by-step Firebase setup: [docs/FIREBASE_SETUP.md](docs/FIREBASE_SETUP.md). See [docs/PLAN.md](docs/PLAN.md) for the design and roadmap, and [docs/PRIVACY.md](docs/PRIVACY.md) before using real patient data.

## Building locally

Android Studio (Ladybug or newer) → Open this folder → Run. Or `./gradlew assembleDebug`.
