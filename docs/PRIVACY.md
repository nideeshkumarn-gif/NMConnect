# Patient data and privacy

NMConnect will hold health information (appointments, reports, documents). Before real patients use it:

1. **Get approval** from the hospital's administration / ethics or IT security team, and follow local law
   (for India: the Digital Personal Data Protection Act 2023 and any hospital or ABDM policies;
   elsewhere HIPAA, GDPR, etc.). The registration screen asks for consent; have the wording reviewed.
2. **This GitHub repository is public.** Never commit patient data, real reports, screenshots with patient
   details, `google-services.json` with production keys you want private, or signing keys.
   Consider making the repository private.
3. **Use the security rules** in `firestore.rules` and `storage.rules`, and test them with the Firebase
   Emulator before going live. Patients can only read their own records; only staff can publish reports.
4. **Staff accounts** are created only by an administrator. Remove access promptly when staff leave.
5. **Choose the data region** (e.g. `asia-south1` Mumbai) when creating Firestore and Storage; it cannot be changed later.
6. **Report links**: Firebase download URLs work for anyone who has the link. A later version should fetch
   files through the authenticated SDK (or short-lived signed URLs) instead of sharing long-lived links.
7. **Demo mode** is for showing the app only. Never type real patient details into it.
8. **Patient information text** in `Guides.kt` is general sample guidance; the department must review
   and approve it before it is shown to patients.
9. Turn on Firebase **App Check** and enforce strong passwords; consider multi-factor login for staff.
10. Keep an audit trail (who changed an appointment or published a report) before scaling up.
