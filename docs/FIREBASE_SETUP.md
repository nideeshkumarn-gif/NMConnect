# Connecting NMConnect to Firebase (live, shared data)

About 20 minutes, done once, in the Firebase console with the department's Google account.
Until this is done the apps run in Demo mode.

## 1. Create the project
1. Go to <https://console.firebase.google.com> → **Create a project** → name it `NMConnect`.
2. Google Analytics: you can turn it off.

## 2. Turn on sign-in
**Build → Authentication → Get started → Sign-in method → Email/Password → Enable → Save.**

## 3. Create the database (Firestore)
1. **Build → Firestore Database → Create database.**
2. Location: **asia-south1 (Mumbai)**. This cannot be changed later.
3. Start in **production mode**.
4. Open the **Rules** tab, replace everything with the contents of [`firestore.rules`](../firestore.rules), and click **Publish**.

## 4. File storage (uploads and report PDFs)
1. **Build → Storage → Get started.** Firebase asks you to upgrade to the **Blaze (pay as you go)** plan
   for Storage. It has a free monthly allowance (several GB) that a single department is unlikely to exceed,
   but it needs a billing account. Set a **budget alert** (e.g. ₹500) in Google Cloud Billing to be safe.
2. Location: **asia-south1** again.
3. Open the **Rules** tab, paste the contents of [`storage.rules`](../storage.rules), and **Publish**.

If you skip Storage for now, everything works except sending documents and attaching report PDFs.

## 5. Register both apps and get the config file
1. **Project settings (gear icon) → General → Your apps → Add app → Android.**
   - Package name: `com.nmconnect` → Register app. Skip the remaining steps.
2. Add another Android app with package name `com.nmconnect.staff`.
3. Download **`google-services.json`** (download it *after* adding both apps so it contains both).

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

Patients create their own accounts in the patient app. Nobody can make themselves staff from the app.

## 8. First things to do in the Staff app
- **Manage → Add a doctor** for each doctor, with OPD days and hours.
- **Manage → Holidays**: add the year's holidays.

## Removing access
When someone leaves: **Authentication → Users → ⋮ → Disable account**, and change their `role` in `users` to `PATIENT` or delete the document.
