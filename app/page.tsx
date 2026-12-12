import Link from "next/link";
import { requireAdmin } from "@/lib/admin-access";
import { PackageOpen } from "lucide-react";
import { db } from "@/lib/db";
import { clearanceQuantity, getInventory } from "@/lib/inventory";
import { coverageDays, getMinimumStockSuggestions, historyDays } from "@/lib/minimum-stock";
import { clearanceSuggestion } from "@/lib/sales-recommendations";
import { Header } from "./header";
import { BatchForm, ProductForm } from "./forms";


const currency = new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" });
const quantity = new Intl.NumberFormat("de-DE");
const date = new Intl.DateTimeFormat("de-DE", { dateStyle: "medium", timeZone: "UTC" });

const timestamp = new Intl.DateTimeFormat("de-DE", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Berlin",
});

export default async function Home() {
  await requireAdmin();
  const now = new Date();
  const [products, suggestions] = await Promise.all([
    getInventory(db, undefined, now),
    getMinimumStockSuggestions(db, now),
  ]);
  const suggestionPeriod = `${date.format(suggestions.start)} bis ${date.format(suggestions.through)}`;
  const clearance = products.flatMap((product) => product.batches
    .filter((batch) => batch.clearanceCandidate && batch.availableQuantity > 0)
    .map((batch) => ({ batch, product, available: clearanceQuantity(batch, product.availableStock),
      suggestion: product.allergenStatus === "UNREVIEWED" ? undefined
        : clearanceSuggestion(batch, product.availableStock, product.priceCents) })))
    .sort((a, b) => a.batch.bestBefore.getTime() - b.batch.bestBefore.getTime() || a.batch.id - b.batch.id);

  return (
    <>
      <Header active="inventory" />
      <main className="shell dashboard">
        <h1>Produktion &amp; Bestand</h1>
        <div className="forms-grid">
          <ProductForm />
          <BatchForm products={products.map(({ id, name }) => ({ id, name }))} />
        </div>
        <section className="panel" id="restposten" aria-labelledby="clearance-heading">
          <h2 id="clearance-heading">Mögliche Restposten</h2>
          <Link prefetch={false} className="checkout-link" href="/stammkundinnen">Stammkundinnen zuerst informieren</Link>
          {clearance.length === 0 ? <p className="muted">Aktuell gibt es keine Chargen mit Restbestand und weniger als 30 Tagen Restlaufzeit.</p> : (
            <div className="table-scroll">
              <table className="record-table">
                <thead><tr><th>Produkt und Charge</th><th>MHD</th><th>Chargenbestand</th><th>Frei für Verkauf</th><th>Rabattvorschlag</th><th>Aktion</th></tr></thead>
                <tbody>{clearance.map(({ batch, product, available, suggestion }) => <tr key={batch.id}>
                  <th scope="row">{product.name} · #{batch.id}</th>
                  <td data-label="MHD">{date.format(batch.bestBefore)} <span className="muted">· {batch.daysRemaining === 0
                    ? "heute"
                    : `${batch.daysRemaining} ${batch.daysRemaining === 1 ? "Tag" : "Tage"}`}</span></td>
                  <td data-label="Chargenbestand">{quantity.format(batch.availableQuantity)}</td>
                  <td data-label="Frei für Verkauf">{quantity.format(available)}</td>
                  <td data-label="Rabattvorschlag" className="tabular-nums">
                    {suggestion ? <><span className="badge">{suggestion.discount} %</span>{" "}
                      {currency.format(suggestion.price / 100)} <span className="muted">/ Stück</span>
                      <span className="block muted">Regulär {currency.format(product.priceCents / 100)}</span></>
                      : <span className="muted">–</span>}
                  </td>
                  <td data-label="Aktion">{available > 0
                    ? <a className="checkout-link" href={`/verkaeufe?charge=${batch.id}`}>{suggestion ? `Angebot für Charge #${batch.id} vorbereiten` : `Charge #${batch.id} verkaufen`}</a>
                    : <span className="muted">Kein freier Bestand</span>}</td>
                </tr>)}</tbody>
              </table>
            </div>
          )}
        </section>
        <section className="inventory" aria-labelledby="inventory-heading">
          <h2 id="inventory-heading">Bestandsübersicht</h2>
          {!products.length && (
            <div className="panel empty">
              <PackageOpen size={29} aria-hidden="true" />
              <p>Hier ist noch kein Produkt hinterlegt.</p>
              <p className="muted">Lege oben dein erstes Produkt an.</p>
            </div>
          )}
          {products.map((product) => (
            <article key={product.id} className="panel stock">
              <div className="stock-heading">
                <div>
                  <h3>{product.name}</h3>
                  <p className="muted">{currency.format(product.priceCents / 100)} pro Stück</p>
                </div>
                <div className="stock-count">
                  <strong>{quantity.format(product.availableStock)} Stück verfügbar</strong>
                  <p className="muted">Mindestbestand {quantity.format(product.minimumStock)} Stück</p>
                  {product.previewStock > 0 && <p className="muted">{quantity.format(product.previewStock)} Stück im Vorabzugang frei</p>}
                  {product.reservedStock > 0 && <p className="muted">{quantity.format(product.reservedStock)} Stück reserviert</p>}
                  {product.openDemand > 0 && <p><span className="badge">Offener Bedarf: {quantity.format(product.openDemand)} Stück</span></p>}
                  {product.availableStock < product.minimumStock && <span className="badge">Unter Mindestbestand</span>}
                </div>
              </div>
              {product.allergenInfo && <p className="allergens"><strong>Allergen-Information</strong> {product.allergenInfo}</p>}
              {product.allergenStatus !== "NOTICE" && <p className="muted mt-2">
                {product.allergenStatus === "NONE" ? "Geprüft – keine relevanten Allergene" : "Allergenangaben ungeprüft"}
              </p>}
              <details className="mt-4">
                <summary className="cursor-pointer text-[var(--green)] underline">Produkt bearbeiten</summary>
                <ProductForm product={product} minimumStockHistory={{
                  period: suggestionPeriod, historyDays, coverageDays, suggestion: suggestions.byProduct.get(product.id),
                }} />
              </details>
              {product.batches.length ? (
                <div className="table-scroll">
                  <table className="record-table" aria-label={`Chargen für ${product.name}`}>
                    <thead><tr><th>Charge</th><th>Hergestellt</th><th>Mindestens haltbar bis</th><th>MHD-Status</th><th>Produziert</th><th>Chargenbestand</th></tr></thead>
                    <tbody>
                      {product.batches.map((batch) => (
                        <tr key={batch.id}>
                          <th scope="row">#{batch.id}</th>
                          <td data-label="Hergestellt">{date.format(batch.manufacturedOn)}</td>
                          <td data-label="Mindestens haltbar bis">{date.format(batch.bestBefore)}</td>
                          <td data-label="MHD-Status">{batch.expired ? <span className="badge">MHD überschritten</span>
                            : !batch.released && batch.publicStartsAt ? <span className="badge">Für alle ab {timestamp.format(batch.publicStartsAt)}</span> : "–"}</td>
                          <td data-label="Produziert">{quantity.format(batch.producedQuantity)}</td>
                          <td data-label="Chargenbestand">{quantity.format(batch.availableQuantity)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : <p className="muted no-batches">Für dieses Produkt sind noch keine Chargen eingebucht.</p>}
            </article>
          ))}
        </section>
      </main>
    </>
  );
}
