"use client";

import { useActionState } from "react";

export function WebsiteAccessForm({ open }: { open: (state: { error?: string }) => Promise<{ error?: string }> }) {
  const [state, action, pending] = useActionState(open, {});
  return (
    <form className="panel" action={action}>
      <p>Öffne die Bestellseite mit deinen hinterlegten Konditionen. Der Link kann einmal verwendet werden.</p>
      <button disabled={pending}>{pending ? "Zugang wird geprüft …" : "Bestellzugang öffnen"}</button>
      {state.error && <p className="error" role="alert">{state.error}</p>}
    </form>
  );
}
