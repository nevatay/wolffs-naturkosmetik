"use client";

import { useId, useRef, useState } from "react";
import { followUpMailto } from "@/lib/follow-up-message";

export function ContactDraft({ email, initialSubject, initialBody, profile }: {
  email: string;
  initialSubject: string;
  initialBody: string;
  profile?: string;
}) {
  const [subject, setSubject] = useState(initialSubject);
  const [body, setBody] = useState(initialBody);
  const [clipboardStatus, setClipboardStatus] = useState("");
  const draft = useRef<HTMLTextAreaElement>(null);
  const fieldId = useId();

  async function copyMessage() {
    try {
      await navigator.clipboard.writeText(body);
      setClipboardStatus("Nachricht kopiert.");
    } catch {
      draft.current?.focus();
      draft.current?.select();
      setClipboardStatus("Kopiere den markierten Text aus dem Nachrichtenfeld.");
    }
  }

  return <details className="mt-4">
    <summary className="cursor-pointer text-[var(--green)] underline">Kontakt vorbereiten</summary>
    <div className="mt-4">
      <div className="field">
        <label htmlFor={`${fieldId}-subject`}>E-Mail-Betreff</label>
        <input id={`${fieldId}-subject`} value={subject} onChange={(event) => setSubject(event.target.value)} />
      </div>
      <div className="field">
        <label htmlFor={`${fieldId}-body`}>Nachricht</label>
        <textarea id={`${fieldId}-body`} ref={draft} rows={8} value={body} onChange={(event) => {
          setBody(event.target.value);
          setClipboardStatus("");
        }} />
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <button type="button" onClick={copyMessage}>Nachricht kopieren</button>
        <a className="checkout-link" href={followUpMailto(email, subject, body)}>E-Mail-Entwurf öffnen</a>
        {profile && <a className="checkout-link" href={profile} target="_blank" rel="noreferrer">Instagram-Profil öffnen</a>}
      </div>
      {clipboardStatus && <p className="muted mt-2" role="status">{clipboardStatus}</p>}
    </div>
  </details>;
}
