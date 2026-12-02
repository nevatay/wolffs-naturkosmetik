"use client";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="shell dashboard">
      <h1>Bestand vorübergehend nicht verfügbar</h1>
      <div className="panel">
        <p>Die Bestandsübersicht konnte gerade nicht geladen werden.</p>
        <button onClick={reset}>Erneut versuchen</button>
      </div>
    </main>
  );
}
