# Connecting NMConnect to Firebase (live, shared data)

About 20 minutes, done once, in the Firebase console with the department's Google account.
Until this is done the apps run in Demo mode.

## 1. Create the project
1. Go to <https://console.firebase.google.com> → **Create a project** → name it `NMConnect`.
2. Google Analytics: you can turn it off.

## 2. Turn on sign-in
**Build → Authentication → Get started → Sign-in method → Email/Password → Enable → Save.**

Patients and staff both sign in with email and password (free). Patients create their own account in the app
and can reset a forgotten password from the sign-in screen.

<details><summary>Optional later: mobile number + SMS code for patients</summary>

The code for this is already in the app, switched off. To turn it on: enable the **Phone** provider, move to the
**Blaze** plan (each SMS has a small charge, see <https://firebase.google.com/pricing>), add the release-key
fingerprints in step 5, and set `PATIENT_PHONE_LOGIN` to `true` in `app/build.gradle.kts`.
</details>

## 3. Create the database (Firestore)
1. **Build → Firestore Database → Create database.**
2. Location: **asia-south1 (Mumbai)**. This cannot be changed later.
3. Start in **production mode**.
4. Open the **Rules** tab, replace everything with the contents of [`firestore.rules`](../firestore.rules), and click **Publish**.

## 4. File storage (uploads and report PDFs)
1. **Build → Storage → Get started.** Since late 2024 Firebase requires the **Blaze (pay as you go)** plan,
   with a card on file, to create Storage
   ([Firebase FAQ](https://firebase.google.com/docs/storage/faqs-storage-changes-announced-sept-2024)).
   The free allowance only covers US-region buckets; a Mumbai bucket is billed from the first GB, but at
   department scale (a few GB of PDFs) that is very small. Set a **budget alert** (e.g. ₹200) in Google Cloud Billing.
2. Location: **asia-south1** again.
3. Open the **Rules** tab, paste the contents of [`storage.rules`](../storage.rules), and **Publish**.

If you skip Storage for now, everything works except sending documents and attaching report PDFs.

## 5. Register both apps and get the config file
1. **Project settings (gear icon) → General → Your apps → Add app → Android.**
   - Package name: `com.nmconnect` → Register app. Skip the remaining steps.
2. Add another Android app with package name `com.nmconnect.staff`.
3. *(Only if you turn on SMS sign-in later)* **Add the signing fingerprints.** In **Project settings → Your apps**, open each of
   the two apps → **Add fingerprint**, and add both of these (they belong to the NMConnect release key):
   - SHA-1: `4F:D3:F8:04:1F:9A:FC:52:EE:19:17:C6:39:82:4F:63:EA:51:85:7C`
   - SHA-256: `C8:ED:4F:DB:42:9A:40:78:02:1C:B3:0E:98:A7:F9:74:4C:DD:8B:41:08:22:2D:3C:F2:3F:3C:27:D9:C0:08:F5`

4. Download **`google-services.json`** (download it *after* adding both apps so it contains both).

## 6. Give the config to GitHub
GitHub → repository **Settings → Secrets and variables → Actions → New repository secret**
- Name: `GOOGLE_SERVICES_JSON`
- Value: open `google-services.json` in a text editor, copy **everything**, paste.

The next published build will use live data. Phones that already have the app just install the update over it.

## 7. Create staff accounts
For each doctor / staff member:
1. **Authentication → Users → Add user**: their email and a temporary password. Copy the **User UID** shown.
2. **Firestore Database → Data → Start collection** (first time) named `users`, or open `users` → **Add document**.
   - Document ID: paste the **User UID**
   - Fields (all type *string*): `name` = their name, `email` = their email, `role` = `STAFF`,
     `phone` = (optional), `hospitalId` = (leave empty)
3. They sign in on the **NMConnect Staff** app.

Patients create their own accounts in the patient app: mobile number → SMS code → their name. Nobody can make themselves staff from the app.

## 8. First things to do in the Staff app
- **Manage → Add a doctor** for each doctor, with OPD days and hours.
- **Manage → Holidays**: add the year's holidays.

## Removing access
When someone leaves: **Authentication → Users → ⋮ → Disable account**, and change their `role` in `users` to `PATIENT` or delete the document.
