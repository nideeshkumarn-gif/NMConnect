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

### 7a. Make the first Admin (once)
An Admin can add staff, set job titles and admin rights from the app (web dashboard **Staff & roles**, or
Staff app **Manage → Staff & roles**) and is the only one who can read the access log and archive old reports.
The first Admin is set by hand:
1. **Firestore Database → Data → `users`** → open the document of the person (usually the head of department;
   it must already have `role` = `STAFF`; if they have no staff login yet, make one first as in 7c).
2. **Add field**: `admin`, type **boolean**, value **true**. Optionally also `staffRole` (string), e.g. `DOCTOR`.
3. They sign out and in again. **Staff & roles** now appears for them.
That Admin can then give admin rights to others from the app. An Admin can't remove their own rights, so the
department always keeps at least one.

### 7b. Add staff from the app (easiest, once an Admin exists)
1. The Admin opens **Staff & roles → Add new staff** (web dashboard, or Staff app **Manage → Staff & roles**).
2. Types the colleague's **full name**, **email**, picks a **job title** (Doctor, Technologist, Nursing officer,
   Reception, Office / admin staff, Other) and a **starting password** (or keeps the one the page made up: at least
   8 characters with letters and a number), then **Add staff member**. This makes the login and gives staff access
   in one step; nobody uses the patient app.
3. The Admin gives the email and starting password to the colleague in person.
4. The colleague signs in to the NMConnect Staff app or the web dashboard. Before anything else opens they must
   choose their own password (`users/{uid}.mustChangePassword`). Later they can change it in
   **Settings → Your password** (web) or **Manage & settings → Change password** (app), or use **Forgot password?**.

Staff and patient accounts are never mixed: if the email is already used by any NMConnect account (for example a
patient account), the page says it is in use and a different work email is needed. A patient account can't be
turned into a staff one, not even by an Admin (firestore.rules).
**Remove access** signs a person out of the staff side at once (their `role` becomes `FORMER_STAFF`);
**Restore access** gives it back. Every add, change and removal is written in **Settings → Access log**.

### 7c. Or by hand in the console
For each doctor / staff member:
1. **Authentication → Users → Add user**: their email and a temporary password. Copy the **User UID** shown.
2. **Firestore Database → Data → Start collection** (first time) named `users`, or open `users` → **Add document**.
   - Document ID: paste the **User UID**
   - Fields (all type *string*): `name` = their name, `email` = their email, `role` = `STAFF`,
     `phone` = (optional), `hospitalId` = (leave empty), `staffRole` = job title key (optional: `DOCTOR`,
     `TECHNOLOGIST`, `NURSING_OFFICER`, `RECEPTION`, `OFFICE`, `OTHER`)
3. They sign in on the **NMConnect Staff** app. (To make them choose their own password first, also add
   `mustChangePassword` = boolean **true**.)

Patients create their own accounts in the patient app: mobile number → SMS code → their name. Nobody can make themselves staff from the app.

## 8. First things to do in the Staff app
- **Manage → Add a doctor** for each doctor, with OPD days and hours.
- **Manage → Holidays**: add the year's holidays.

## Removing access
When someone leaves: **Authentication → Users → ⋮ → Disable account**, and change their `role` in `users` to `PATIENT` or delete the document.

## 9. Staff web dashboard
The staff dashboard in [`web/`](../web/README.md) runs in any browser on the department's computers and uses this
same Firebase project. It's free on the Spark plan. About 15 minutes, once.

**a. Register a web app**
1. Firebase console → **Project settings → General → Your apps → Add app → Web (`</>`)**.
2. Nickname `NMConnect Staff Web`. Leave "Also set up Firebase Hosting" unticked → **Register app**.
3. You'll see a block starting `const firebaseConfig = {`. Copy that whole block.
4. GitHub → **Settings → Secrets and variables → Actions → New repository secret**:
   name `FIREBASE_WEB_CONFIG`, value = the block you copied. (These values aren't passwords; they only identify the project.)

**b. Turn on Hosting**
Firebase console → **Build → Hosting → Get started**, and click **Next** through the steps (you don't need to run the commands it shows).

**c. Let GitHub publish the site**
1. Open <https://console.cloud.google.com/iam-admin/serviceaccounts> and pick the NMConnect project at the top.
2. **+ Create service account** → name `github-hosting-deploy` → **Create and continue**.
3. Add two roles: **Firebase Hosting Admin** and **API Keys Viewer** → **Done**.
4. Click the new account → **Keys → Add key → Create new key → JSON**. A file downloads.
5. GitHub → new repository secret named `FIREBASE_SERVICE_ACCOUNT`, value = the whole contents of that file.
6. Delete the downloaded file from your computer.

> If step 4 says key creation is disabled by an organisation policy, tell us and we'll switch to a keyless setup.

**d. Publish**
GitHub → **Actions → Staff web dashboard → Run workflow** (on `main`). After about two minutes the dashboard is at
`https://<project-id>.web.app` (also `https://<project-id>.firebaseapp.com`). Later changes publish themselves.

Staff sign in with the same email and password as the Staff app. Nothing to add under Authentication →
authorized domains: email sign-in works on any address, and the two addresses above are already listed.
If you later use your own domain (e.g. `nmconnect.yourhospital.in`), add it in **Hosting → Add custom domain**.
