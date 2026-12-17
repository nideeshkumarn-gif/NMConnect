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
teleconsult file), exports a worklist or prints a schedule, and whenever someone on the staff adds a patient, gives an appointment,
changes its date or time, takes a scan off its date, cancels it, changes a visit's status (checked in, done, no-show) or answers a
patient's request. Entries carry the staff member's uid and name and the server's time; dates in the details are dd/mm/yyyy.
Only an Admin can read them (dashboard: Settings → Access log; Staff Android app: Manage → Access log); nobody can change or
delete them. Things patients do in their own app (registering, asking for a scan) are not in it, because patients can't write to it.
Entries start from the day the updated rules are published; earlier changes weren't recorded. Roughly one small write per file
opened or visit changed, well inside the free Spark plan (20,000 writes a day).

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
  The only outside sources allowed are Google's sign-in script and window (apis.google.com, the Firebase sign-in page,
  accounts.google.com) for the patients' "Continue with Google", which is also why Cross-Origin-Opener-Policy is
  same-origin-allow-popups.
- No passwords, keys or service accounts are in the repository. The Firebase web config (API key) is public by design;
  the rules above are what protect the data.

## Optional extra steps in the Firebase console (free)
- Authentication → Settings → **Password policy**: require 8+ characters with a number, if your plan shows the option.
- Authentication → Settings → **User actions**: keep "Enable create (sign-up)" on (patients sign themselves up).
- Don't restrict the Browser API key to websites: the desktop reporting apps use the same key.
- Give the staff role only to people who need it; remove it in the console when someone leaves.
