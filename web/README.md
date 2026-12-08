# NMConnect Staff (web dashboard)

A browser version of the Staff app for department desktops. It uses the **same Firebase project and data**
as the Android apps, so a booking confirmed here shows up in the patient's app straight away, and the patient
gets the same gentle notification.

What staff can do:
- **Day list**: today's (or any day's) appointments; Confirm / Decline, Check in (gives the next token), No-show, Mark done.
- **Publish report**: impression text and/or the signed PDF (up to 5 MB). The patient opens it in their app.
- **Scan planning**: PET and gamma scan requests arrive without a date, with the patient's requisition form.
  They're grouped by scan type (gamma groups show "Ready to plan" from 2 requests). Tick the patients, pick a date
  and time, and each one is booked and told. Slots freed by a cancelled or rescheduled scan are listed so a waiting
  patient can take them: confirm a patient's claim, or give the slot to someone in the queue.
- **Requests**: new OPD requests (with the doctor the patient chose), and reschedule / unable to come / cancel requests with a note to the patient.
- **Patients**: search by name, hospital ID, phone or email; see past visits; schedule a scan or therapy.
- **Documents**: open what patients uploaded and mark it reviewed.
- **Doctors & holidays**: availability switch, note to patients, add/edit/remove doctors, add/remove holidays.

Appearance: Auto (follows the computer's light/dark setting), Light or Dark, and four colour themes
(Terracotta, Sage, Ocean, Plum), in the sidebar and on the sign-in page. The choice is remembered per computer.

For shared computers: the sign-in lasts only until the browser is closed, staff are signed out after
30 minutes without activity, and patient data isn't stored on the computer.

Only accounts with `role = STAFF` in `users/{uid}` can sign in. Access is enforced by `firestore.rules`.

## Address
After setup (see [docs/FIREBASE_SETUP.md, step 9](../docs/FIREBASE_SETUP.md#9-staff-web-dashboard)) it is at
`https://<your-project-id>.web.app`, and every change merged to `main` is published automatically.

Add `?demo` to the address (e.g. `https://<project-id>.web.app/?demo`) for a training copy with sample data.
Sign in as `staff@demo` with any password. Nothing in demo mode touches real data.

## Developing
```
cd web
npm install
npm run dev          # Demo mode, http://localhost:5173
```
To use the live project locally, copy `.env.example` to `.env.local` and fill in the web config.

Code map: `src/model.ts` (types, booking rules and patient message wording, kept identical to the Android
app), `src/backend.ts` (staff actions), `src/firebaseDriver.ts` / `src/demoDriver.ts` (data), `src/pages/*`.
