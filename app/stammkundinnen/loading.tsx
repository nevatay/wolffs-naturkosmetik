import { Header } from "../header";

export default function Loading() {
  return <>
    <Header active="loyalty" />
    <main className="shell dashboard">
      <h1>Stammkundinnen</h1>
      <p className="panel" role="status">Die Stammkundinnenübersicht wird geladen …</p>
    </main>
  </>;
}
