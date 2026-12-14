# NMConnect security notes

Plain-language summary of how patient data is protected, and what to do after a change.

## Who can see what (firestore.rules)
- Nobody can read anything without signing in.
- A patient sees only their own appointments, reports, files, profiles, messages and teleconsultations.
- Staff (`users/{uid}.role == "STAFF"`, set only in the Firebase console) see everything except other doctors' teleconsultations.
- Nobody can make themselves staff from the app: new accounts must be `PATIENT`, and nobody can change their own role.
- Staff notes, team board, follow-up notes, the audit log and storage settings are staff only.
- Rules are tested on the Firebase emulator: `cd rules-tests && npm install && npm test` (needs Java 11+). GitHub runs the same tests on every change to the rules.

## Audit log (`auditLog`)
The staff dashboard and staff Android app add an entry whenever someone opens a patient's file (report, document, requisition form,
teleconsult file), exports a worklist or prints a schedule. Entries carry the staff member's uid and name and the server's time.
Staff can read them (dashboard: Settings → Access log); nobody can change or delete them. Roughly one small write per file opened,
well inside the free Spark plan (20,000 writes a day).

## Apps
| | Staff web | Patient iPhone web app | Staff Android | Patient Android |
|---|---|---|---|---|
| Sign-in kept | until the tab closes | on the phone | on the phone | on the phone |
| Idle sign-out | 15 min | no | 30 min | no |
| App lock | – | optional PIN (More → App lock) | always, phone's screen lock | optional, phone's screen lock (Appearance → App lock) |
| Screenshots / recent-apps preview | – | – | blocked | blocked when app lock is on |
| Data left on the device after sign-out | none (memory only) | wiped at sign-out | none (memory only) | wiped at next start |
| Backups / phone transfer | – | – | off | off |

- New passwords: at least 8 characters, letters and a number, not a very common password, not the email name.
- Hosting sends strict security headers (Content-Security-Policy, HSTS, X-Frame-Options DENY, no referrer, no indexing).
- No passwords, keys or service accounts are in the repository. The Firebase web config (API key) is public by design;
  the rules above are what protect the data.

## Optional extra steps in the Firebase console (free)
- Authentication → Settings → **Password policy**: require 8+ characters with a number, if your plan shows the option.
- Authentication → Settings → **User actions**: keep "Enable create (sign-up)" on (patients sign themselves up).
- Don't restrict the Browser API key to websites: the desktop reporting apps use the same key.
- Give the staff role only to people who need it; remove it in the console when someone leaves.
