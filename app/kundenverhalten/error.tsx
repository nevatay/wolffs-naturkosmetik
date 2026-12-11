"use client";

import { Header } from "../header";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return <>
    <Header active="behavior" />
    <main className="shell dashboard">
      <h1>Kundenverhalten</h1>
      <div className="panel">
        <p role="alert">Die Auswertung zum Kundenverhalten konnte nicht geladen werden.</p>
        <button onClick={reset}>Erneut laden</button>
      </div>
    </main>
  </>;
}
