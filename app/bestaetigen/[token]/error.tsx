"use client";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return <main className="shell dashboard checkout">
    <h1>Bestellung vorübergehend nicht verfügbar</h1>
    <div className="panel"><button onClick={reset}>Erneut versuchen</button></div>
  </main>;
}
