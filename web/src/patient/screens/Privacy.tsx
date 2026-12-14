import { useState } from "react";
import { DepartmentInfo, PrivacyNote } from "../guides";
import { acceptPrivacy, hasAcceptedPrivacy } from "../privacy";
import { useApp } from "../store";
import { Card, Muted, Sheet } from "../ui";

/** The note itself: a short intro, then a few headed paragraphs. */
export function PrivacyNoteBody() {
  return (
    <div className="privacy-note">
      <p>{PrivacyNote.intro}</p>
      {PrivacyNote.sections.map(([heading, body]) => (
        <section key={heading}>
          <h3>{heading}</h3>
          <p>{body}</p>
        </section>
      ))}
    </div>
  );
}

/** Sign-up tick box: "I have read the privacy note and I agree", with a link that opens the note. */
export function PrivacyConsent({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <label className="check">
        <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
        <span>{PrivacyNote.agree}</span>
      </label>
      <button type="button" className="btn-text privacy-link" onClick={() => setOpen(true)}>{PrivacyNote.readLink}</button>
      {open && (
        <Sheet title={PrivacyNote.title} onClose={() => setOpen(false)}>
          <PrivacyNoteBody />
          <button type="button" className="btn btn-wide" onClick={() => { onChange(true); setOpen(false); }}>{PrivacyNote.acceptButton}</button>
        </Sheet>
      )}
    </>
  );
}

/** More > Settings: privacy. The same note patients agreed to at sign-up. */
export function PrivacyScreen() {
  return (
    <div className="screen">
      <Card><PrivacyNoteBody /></Card>
      <Muted>To ask for a correction or deletion, speak to the department staff or use Contact &amp; directions. {DepartmentInfo.fullName}.</Muted>
    </div>
  );
}

/**
 * Patients who had an account before the privacy note existed (or before its wording changed) see it once
 * and agree before carrying on. New patients agreed when they created their account.
 */
export function PrivacyGate() {
  const { driver, user } = useApp();
  const [, setDone] = useState(false);
  if (hasAcceptedPrivacy(user.uid)) return null;
  return (
    <div className="sheet-back">
      <div className="sheet" role="dialog" aria-modal="true" aria-label={PrivacyNote.title}>
        <div className="sheet-head"><h2>{PrivacyNote.title}</h2></div>
        <div className="sheet-body">
          <PrivacyNoteBody />
          <button className="btn btn-wide" onClick={() => { acceptPrivacy(driver, user.uid); setDone(true); }}>{PrivacyNote.acceptButton}</button>
        </div>
      </div>
    </div>
  );
}
