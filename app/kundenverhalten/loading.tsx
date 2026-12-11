import { Header } from "../header";

export default function Loading() {
  return <>
    <Header active="behavior" />
    <main className="shell dashboard">
      <h1>Kundenverhalten</h1>
      <p className="panel" role="status">Die Auswertung zum Kundenverhalten wird geladen …</p>
    </main>
  </>;
}
