import Link from "next/link";
import { requireAdmin } from "@/lib/admin-access";
import { db } from "@/lib/db";
import { getInventory, integer } from "@/lib/inventory";
import { loyaltyOverview } from "@/lib/loyalty";
import { Header } from "../header";
import { ExclusionForm, ExtensionForm } from "./forms";

export const metadata = { title: "Stammkundinnen", robots: { index: false, follow: false } };

const date = new Intl.DateTimeFormat("de-DE", { dateStyle: "medium", timeZone: "UTC" });
const timestamp = new Intl.DateTimeFormat("de-DE", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Berlin",
});

export default async function LoyaltyPage({ searchParams }: {
  searchParams: Promise<{ kundin?: string | string[] }>;
}) {
  await requireAdmin();
  const { kundin } = await searchParams;
  const customerId = typeof kundin === "string" ? integer(kundin) : undefined;
  const now = new Date();
  const [customers, inventory] = await Promise.all([loyaltyOverview(db, now), getInventory(db, undefined, now)]);
  const selected = customers.find(({ customer }) => customer.id === customerId);
  const active = customers.filter(({ active }) => active);
  const near = customers.filter(({ count }) => count === 4 || count === 5);
  const previews = inventory.flatMap((product) => product.batches
    .filter((batch) => !batch.released && !batch.expired && batch.availableQuantity > 0)
    .map((batch) => ({ product, batch })));
  const hasClearance = inventory.some((product) => product.availableStock > 0 &&
    product.batches.some((batch) => batch.clearanceCandidate && batch.availableQuantity > 0));
  const orderLabel = (order: { id: number; confirmedAt: Date | null }) =>
    `Bestellung #${order.id}${order.confirmedAt ? ` · ${timestamp.format(order.confirmedAt)}` : ""}`;

  return <>
    <Header active="loyalty" />
    <main className="shell dashboard">
      <h1>Stammkundinnen</h1>
      <p className="mb-4"><Link prefetch={false} className="checkout-link" href="/stammkundinnen/testpostausgang">Testpostausgang</Link></p>
      <div className="forms-grid">
        <section className="panel" aria-labelledby="loyalty-active">
          <h2 id="loyalty-active">Aktiver Status</h2>
          {active.length ? <ul className="space-y-4">
            {active.map(({ customer, count, inGrace, graceEnd, extension }) => <li key={customer.id}>
              <Link prefetch={false} className="checkout-link" href={`/stammkundinnen?kundin=${customer.id}#kundin`}>{customer.name}</Link>
              <p className="muted tabular-nums">{count} anrechenbare Bestellungen
                {inGrace && graceEnd && ` · Nachfrist bis ${timestamp.format(graceEnd)}`}
                {extension && ` · Verlängert bis einschließlich ${date.format(extension.through)}`}
              </p>
              <a className="checkout-link" href={`mailto:${customer.email}`}>{customer.email}</a>
              {customer.contactHandle && <span className="muted"> · @{customer.contactHandle}</span>}
            </li>)}
          </ul> : <p className="muted">Derzeit hat keine Kundin einen aktiven Stammkundinnenstatus.</p>}
        </section>
        <section className="panel">
          <h2>Kurz vor dem Stammkundinnenstatus</h2>
          {near.length ? <ul className="space-y-3">{near.map(({ customer, count }) => <li key={customer.id}>
            <Link prefetch={false} className="checkout-link" href={`/stammkundinnen?kundin=${customer.id}#kundin`}>{customer.name}</Link>
            <p className="muted tabular-nums">{count} von 6 anrechenbaren Bestellungen</p>
          </li>)}</ul> : <p className="muted">Derzeit haben keine Kundinnen vier oder fünf anrechenbare Bestellungen.</p>}
        </section>
        <section className="panel">
          <h2>Vorabzugang zu neuen Chargen</h2>
          {previews.length ? <ul className="space-y-3">{previews.map(({ product, batch }) => <li key={batch.id}>
            <strong>{product.name} · Charge #{batch.id}</strong>
            <p className="muted tabular-nums">
              {batch.preview ? `${product.previewStock} Stück im Vorabzugang für dieses Produkt frei`
                : `Vorabzugang ab ${timestamp.format(batch.previewStartsAt!)}`}
              {` · Für alle ab ${timestamp.format(batch.publicStartsAt!)}`}
            </p>
          </li>)}</ul> : <p className="muted">Derzeit sind keine Chargen für den Vorabzugang geplant oder freigegeben.</p>}
          <Link prefetch={false} className="checkout-link" href="/#batch-heading">Charge mit Vorabzugang einbuchen</Link>
        </section>
        <section className="panel">
          <h2>Vorrang bei Restposten</h2>
          {hasClearance
            ? <p>Informiere Kundinnen mit aktivem Status zuerst. Die Kontaktdaten stehen in der Liste „Aktiver Status“.</p>
            : <p className="muted">Aktuell gibt es keine frei verkäuflichen Restposten.</p>}
          <Link prefetch={false} className="checkout-link" href="/#restposten">Restpostenübersicht öffnen</Link>
        </section>
      </div>
      <section id="kundin" className="panel mt-5 scroll-mt-4">
        <h2>Kundin verwalten</h2>
        {customers.length ? <form action="/stammkundinnen#kundin">
          <div className="field">
            <label htmlFor="loyalty-customer">Privatkundin</label>
            <select id="loyalty-customer" name="kundin" defaultValue={selected?.customer.id ?? ""} required>
              <option value="">Bitte auswählen</option>
              {customers.map(({ customer }) => <option key={customer.id} value={customer.id}>{customer.name} · {customer.email}</option>)}
            </select>
          </div>
          <button>Kundin öffnen</button>
        </form> : <p className="muted">Lege unter „Kunden &amp; Instagram“ zuerst eine Privatkundin an.</p>}
        {selected && <div className="mt-5">
          <h3>{selected.customer.name}</h3>
          <p className="muted">{selected.count} anrechenbare Bestellungen in den letzten 365 Tagen</p>
          <Link prefetch={false} className="checkout-link" href={`/instagram?customer=${selected.customer.id}#kundenauswahl`}>Kundenhistorie öffnen</Link>
          <div className="forms-grid mt-4">
            {selected.active && <ExtensionForm key={`extension-${selected.customer.id}`} customerId={selected.customer.id} />}
            {selected.customer.orders.length > 0 &&
              <ExclusionForm key={selected.customer.id} orders={selected.customer.orders
                .filter(({ loyaltyExclusion }) => !loyaltyExclusion)
                .sort((left, right) => right.id - left.id)
                .map((order) => ({ id: order.id, label: orderLabel(order) }))} />}
          </div>
          {selected.customer.orders.some(({ loyaltyExclusion }) => loyaltyExclusion) && <ul className="mt-4">
            {selected.customer.orders.filter(({ loyaltyExclusion }) => loyaltyExclusion).map((order) => <li key={order.id}>
              {orderLabel(order)} · {order.loyaltyExclusion?.reason === "CANCELLED" ? "Storniert" : "Zurückgesendet"}
            </li>)}
          </ul>}
          {selected.customer.loyaltyExtensions.length > 0 && <div className="mt-4">
            <h4>Gespeicherte Verlängerungen</h4>
            <ul>{[...selected.customer.loyaltyExtensions].sort((a, b) => b.id - a.id).map((extension) => <li key={extension.id}>
              Bis {date.format(extension.through)} · {extension.reason}
            </li>)}</ul>
          </div>}
        </div>}
      </section>
    </main>
  </>;
}
