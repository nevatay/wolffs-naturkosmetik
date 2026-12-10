"use client";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return <main className="shell dashboard">
    <h1>Verkaufserfassung konnte nicht geladen werden</h1>
    <button onClick={reset}>Erneut versuchen</button>
  </main>;
}
