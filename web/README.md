# NMConnect on the web: staff dashboard and patient app

One build, two pages on the same Firebase Hosting site:
- **`/`** the staff dashboard (below).
- **`/patient/`** the patient web app, for iPhone users (and anyone without the Android app). See "Patient web app" at the end.

## Staff dashboard

A browser version of the Staff app for department desktops. It uses the **same Firebase project and data**
as the Android apps, so a booking confirmed here shows up in the patient's app straight away, and the patient
gets the same gentle notification.

What staff can do:
- **Home**: today at a glance (booked, waiting, done), scan requests to plan with ward / ICU / priority counts,
  requests, reports to publish, hard copies to collect, follow-ups due, patients who haven't confirmed yet,
  and the PET / gamma load for the next 7 days.
- **Day list**: today's (or any day's) appointments; Confirm / Decline, Check in (gives the next token), No-show, Mark done.
- **Publish report**: impression text and/or the signed PDF (up to 5 MB). The patient opens it in their app.
- **Scan planning**: PET and gamma scan requests arrive without a date, with the patient's requisition form.
  They're grouped by scan type (gamma groups show "Ready to plan" from 2 requests). Tick the patients, pick a date
  and time, and each one is booked and told. Slots freed by a cancelled or rescheduled scan are listed so a waiting
  patient can take them: confirm a patient's claim, or give the slot to someone in the queue.
- **Planning calendar**: per scan, the usual days (FDG Mon/Wed/Fri by default, gamma Mon to Sat), extra days opened
  for load, closed days, holidays, and bookings per day against an optional daily limit. Click a day to open it
  as an extra day, close it, or plan the waiting requests on it.
- **Priority**: every request shows Ward / ICU and a priority reason, and the queue is sorted ICU, Ward, OPD.
- **Reports**: hard copies waiting to be collected, and who collected them (the patient, or someone else with
  name and mobile). The date is recorded automatically.
- **Follow-ups**: histopathology, other investigations and present condition of scanned patients, with a next
  date. "Ask patient" sends them a gentle request in the app.
- **Teleconsult**: a doctor's own teleconsultations only (link your login to your doctor card with "This is me"
  under Doctors & holidays). Reply with text, voice notes recorded on the computer's microphone, or files, and send
  a structured prescription: investigations, medicines (dose, frequency, duration), advice and follow-up. Close the
  session when done; the patient books a new one for fresh advice. Change-doctor requests appear under Requests.
- **Therapy planning**: Lu-177 PSMA / DOTATATE and I-131 cycles per patient. Any staff member can set, move,
  postpone or cancel a cycle date; the patient is told each time and asked for recent investigations. Shows what
  the patient sent back (documents and "how I'm feeling").
- **Requests**: new OPD requests (with the doctor the patient chose), and reschedule / unable to come / cancel requests with a note to the patient.
- **Patients**: every patient profile (an account can hold several, e.g. self and spouse) with sex, age, mobility,
  service / veteran / civil with rank and serving person, mobile; past visits; schedule a scan or therapy.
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


## Patient web app (`/patient/`, for iPhone)

Live address once merged: `https://<project-id>.web.app/patient/` (e.g. https://nmconnect-a2726.web.app/patient/).
The code is in `web/patient/index.html`, `web/src/patient/` and `web/public/patient/` (icons, manifest, service worker).

It mirrors the Android patient app and writes exactly the same Firestore fields (see `/mnt/project-files/schema/`
and `firestore.rules`): email sign-in and sign-up with patient details and consent; family members under one login;
PET / gamma **scan requests** with a photo or PDF of the requisition form and **no date choice** (staff plan it);
freed slots offered to patients waiting for the same scan ("Yes, I'd like this time"); **OPD** with the doctor and one
of their OPD days; reschedule / unable to come / cancel / see another doctor; "Can you make it?" confirmations;
reports (in-app PDF / photo viewer, Save or share) and hard-copy reminders; documents and "How I'm feeling";
**teleconsultation** with text, photos / PDFs and **voice notes** (recorded as audio/mp4 on iPhone, same as Android),
switch doctor, close, prescriptions; **therapy cycles**; preparation and radiation-safety guides; contact; messages.

- **Install**: in Safari, Share → Add to Home Screen. It then opens full screen, stays signed in, works offline for
  what was already loaded, and shows a badge with the number of unread messages (iOS 16.4+).
- **Appearance**: only in More → Settings: appearance (Phone default / Light / Dark, five colour themes, same as the
  app). Nothing is asked at start-up.
- **Reminders**: confirmed visits have **Add to Calendar** (alerts the day before and 2 hours before, from the
  phone's own Calendar, free and reliable). Pop-up push messages to a closed web app on iPhone need a sender
  server; Cloud Functions need the paid Blaze plan, so that's not set up.
- **Demo**: without a Firebase config, or with `?demo`, it uses sample data: sign in as `patient@demo`.
- **Previews**: every pull request from this repository gets a temporary preview site (7 days); the link is
  commented on the pull request.
- Sign-in is kept separate from the staff dashboard (its own Firebase app name), so both can be used in one browser.
- Department details and guide text are in `src/patient/guides.ts` (copied from the app's `Guides.kt`; keep them in step).
