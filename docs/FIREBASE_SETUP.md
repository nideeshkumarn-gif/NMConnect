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
**Blaze** plan (card needed) (each SMS has a small charge, see <https://firebase.google.com/pricing>), add the release-key
fingerprints in step 5, and set `PATIENT_PHONE_LOGIN` to `true` in `app/build.gradle.kts`.
</details>

## 3. Create the database (Firestore)
1. **Build → Firestore Database → Create database.**
2. Location: **asia-south1 (Mumbai)**. This cannot be changed later.
3. Start in **production mode**.
4. Open the **Rules** tab, replace everything with the contents of [`firestore.rules`](../firestore.rules), and click **Publish**.

## 4. File storage: nothing to do
Report PDFs and patient documents are stored inside the Firestore database (split into small pieces),
so you **don't** need Cloud Storage, the Blaze plan or a card. Everything stays on the free **Spark** plan.

Limits to know about:
- Each file can be up to **5 MB**. Large phone photos are shrunk automatically before sending.
- The free plan includes 1 GB of database storage and 50,000 reads / 20,000 writes per day. Opening a
  5 MB file uses about 9 reads, so a busy department stays well within this.
- If you outgrow it later, switching to Cloud Storage is a small code change.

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
