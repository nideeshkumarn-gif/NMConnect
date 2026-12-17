# "Continue with Google" for patients

Patients can sign in with their Google account in the Android patient app and in the iPhone web app,
instead of an email and password. The first time, they give their name and 10-digit mobile number
(and Hospital ID if they have one) and tick the privacy box; after that, one tap signs them in.

The button stays hidden until the steps below are done, so nothing changes for patients before then.
Staff keep signing in with email and password; a staff Google account is turned away by the patient apps.

## One-time setup (about 10 minutes)

**1. Switch on Google in Firebase**
Firebase console → **Authentication → Sign-in method → Add new provider → Google** → Enable →
pick a support email → **Save**.

**2. Add the patient app's signing fingerprints (Android only)**
Android checks that the app asking for a Google sign-in is really yours, by its SHA-1 fingerprint.
On a computer with Java, run this against the release keystore you made for publishing (see DISTRIBUTION.md):

```
keytool -list -v -keystore nmconnect-release.jks -alias nmconnect
```

Copy the **SHA1** line. Then Firebase console → **Project settings → Your apps → Android app `com.nmconnect`**
→ **Add fingerprint** → paste → Save. (If you also install test builds from the Actions tab, add their
SHA-1 the same way, or Google sign-in only works in the published app.)

**3. Give the Android build the new config**
Still in Project settings, download a fresh **google-services.json** for `com.nmconnect` (it now carries
the Google sign-in details). In GitHub → Settings → Secrets and variables → Actions, replace the
`GOOGLE_SERVICES_JSON` secret with the new file's contents. The next build shows the button.

**4. Web app**
Nothing more if patients use `https://<project-id>.web.app` or `https://<project-id>.firebaseapp.com`,
which are already allowed. For your own domain, add it under **Authentication → Settings → Authorized domains**.

## Good to know
- A patient who already has an email login and then uses Google with the **same** email lands in the
  same account. If they never confirmed that email, Firebase may switch them to Google-only, so their
  old password may stop working; "Forgot password?" sets a new one.
- On iPhone, when the app is opened from the home screen it may go to Google's page and come back,
  instead of a pop-up. If that ever fails to come back signed in, the usual fix is to set
  `VITE_FIREBASE_AUTH_DOMAIN` to the address the app is opened from (for example `<project-id>.web.app`).
- No changes to the database rules are needed for this.
