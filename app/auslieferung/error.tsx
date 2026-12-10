"use client";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return <main className="shell dashboard">
    <h1>Auslieferung vorübergehend nicht verfügbar</h1>
    <div className="panel"><button onClick={reset}>Erneut versuchen</button></div>
  </main>;
}
