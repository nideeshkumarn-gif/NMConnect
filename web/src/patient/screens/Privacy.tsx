import { useEffect, useRef, useState } from "react";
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

/**
 * The note in a box of its own that scrolls, with the agree button under it. The button only works once the note
 * has been scrolled to the end; [onReadToEnd] is told then. A note that fits without scrolling counts as read.
 */
export function PrivacyReader({ onAccept, onReadToEnd }: { onAccept: () => void; onReadToEnd?: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [read, setRead] = useState(false);
  const check = () => {
    const el = box.current;
    if (!el || read) return;
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 24) { setRead(true); onReadToEnd?.(); }
  };
  useEffect(check);
  return (
    <>
      <div className="privacy-scroll" ref={box} onScroll={check} tabIndex={0} aria-label={PrivacyNote.title}>
        <PrivacyNoteBody />
      </div>
      {!read && <Muted>{PrivacyNote.scrollToEnd}</Muted>}
      <button type="button" className="btn btn-wide" disabled={!read} onClick={onAccept}>{PrivacyNote.acceptButton}</button>
    </>
  );
}

/**
 * Sign-up privacy box: a short panel with a button that opens the note, and the tick box "I have read the privacy
 * note and I agree". The box can only be ticked once the note has been opened and read to the end.
 */
export function PrivacyConsent({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  const [open, setOpen] = useState(false);
  const [read, setRead] = useState(checked);
  return (
    <div className="privacy-box">
      <strong>{PrivacyNote.title}</strong>
      {!read && <Muted>{PrivacyNote.readFirst}</Muted>}
      <button type="button" className="btn-outline btn-wide" onClick={() => setOpen(true)}>{PrivacyNote.readLink}</button>
      <label className={read ? "check" : "check check-off"}>
        <input type="checkbox" checked={checked} disabled={!read} onChange={(e) => onChange(e.target.checked)} />
        <span>{PrivacyNote.agree}</span>
      </label>
      {open && (
        <Sheet title={PrivacyNote.title} onClose={() => setOpen(false)}>
          <PrivacyReader onReadToEnd={() => setRead(true)} onAccept={() => { setRead(true); onChange(true); setOpen(false); }} />
        </Sheet>
      )}
    </div>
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
          <PrivacyReader onAccept={() => { acceptPrivacy(driver, user.uid); setDone(true); }} />
        </div>
      </div>
    </div>
  );
}
