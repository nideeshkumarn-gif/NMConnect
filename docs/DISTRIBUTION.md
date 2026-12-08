# Getting the apps to people

## Two apps from one codebase
| App | Package | Who | Login |
|---|---|---|---|
| **NMConnect** | `com.nmconnect` | Patients | Patient sign-in and self-registration only |
| **NMConnect Staff** | `com.nmconnect.staff` | Doctors, technologists, front desk | Staff sign-in only |

Both talk to the same Firebase backend, so a change made by any staff member shows up for every
other staff phone and for the patient within seconds. If a staff account signs into the patient app
(or the other way round), the app says which app to use instead.

When you set up Firebase, register **both** package names as Android apps in the same Firebase project,
then download `google-services.json` again (it will contain both).

## Patient download link and QR code
Every push to `main` builds a signed patient APK and publishes it as the newest GitHub Release.
This link always gives the latest version:

https://github.com/nideeshkumarn-gif/NMConnect/releases/latest/download/NMConnect.apk

`docs/qr/` holds a QR code for that link and a printable A4 poster (`NMConnect-QR-poster.pdf`).
The QR code never needs to change when the app is updated.

The staff app is **not** published in Releases. Download it from the latest **Publish patient app**
run in the Actions tab (artifact `NMConnect-Staff-release-apk`) and install it on department phones.

## One-time setup: signing key (needed before anything is published)
Android only installs an update if it is signed with the same key as the version already on the phone,
so all releases must use one permanent key. Add these four repository secrets
(GitHub → Settings → Secrets and variables → Actions → New repository secret):

| Secret | Value |
|---|---|
| `SIGNING_KEYSTORE_BASE64` | contents of `nmconnect-release.jks.base64.txt` |
| `SIGNING_STORE_PASSWORD` | the password |
| `SIGNING_KEY_PASSWORD` | the same password |
| `SIGNING_KEY_ALIAS` | `nmconnect` |

Keep a safe offline backup of the keystore and password. **Never commit them to this repository.**
If the key is lost, patients would have to uninstall and reinstall the app.

## Trade-offs: direct download now, Play Store later
- **Direct APK (now):** free, instant, no review. But patients must allow "install unknown apps",
  some phones show a warning, and updates are not automatic (the app can later show an "update available" note).
- **Google Play (later):** one-time USD 25 developer fee, review takes days, needs a privacy policy and
  a health-app declaration; in return patients get a trusted install, automatic updates, and the QR
  can point to the Play Store page instead. The same signing key can be used as the Play upload key.
- iPhone users would need an iOS version (not built yet).
