"use client";

import { Header } from "../header";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <>
      <Header active="order" />
      <main className="shell dashboard checkout">
        <h1>Bestellseite vorübergehend nicht verfügbar</h1>
        <div className="panel">
          <p>Die Produkte konnten gerade nicht geladen werden.</p>
          <button onClick={reset}>Erneut versuchen</button>
        </div>
      </main>
    </>
  );
}
