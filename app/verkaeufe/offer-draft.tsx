"use client";

import { useId, useState } from "react";

export function OfferDraft({ message }: { message: string }) {
  const id = useId();
  const [draft, setDraft] = useState(message);
  const [feedback, setFeedback] = useState("");

  async function copyDraft() {
    try {
      await navigator.clipboard.writeText(draft);
      setFeedback("Angebotstext kopiert.");
    } catch {
      setFeedback("Bitte markiere und kopiere den Angebotstext direkt im Feld.");
    }
  }

  return <>
    <div className="field">
      <label htmlFor={id}>Angebotstext</label>
      <textarea id={id} rows={5} value={draft} onChange={(event) => {
        setDraft(event.target.value);
        setFeedback("");
      }} />
    </div>
    <div className="flex flex-wrap items-center gap-4">
      <button type="button" onClick={copyDraft} disabled={!draft.trim()}>Angebotstext kopieren</button>
      <span className="muted" role="status">{feedback}</span>
    </div>
  </>;
}
