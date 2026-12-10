"use client";

import { Header } from "../header";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return <>
    <Header active="loyalty" />
    <main className="shell dashboard">
      <h1>Stammkundinnen</h1>
      <div className="panel">
        <p role="alert">Die Stammkundinnenübersicht konnte nicht geladen werden.</p>
        <button onClick={reset}>Erneut laden</button>
      </div>
    </main>
  </>;
}
