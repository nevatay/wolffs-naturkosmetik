import { connection } from "next/server";
import { PackageOpen } from "lucide-react";
import { db } from "@/lib/db";
import { getInventory } from "@/lib/inventory";
import { Header } from "./header";
import { BatchForm, ProductForm } from "./forms";


const currency = new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" });
const quantity = new Intl.NumberFormat("de-DE");
const date = new Intl.DateTimeFormat("de-DE", { dateStyle: "medium", timeZone: "UTC" });

export default async function Home() {
  await connection();
  const products = await getInventory(db);

  return (
    <>
      <Header active="inventory" />
      <main className="shell dashboard">
        <h1>Produktion &amp; Bestand</h1>
        <div className="forms-grid">
          <ProductForm />
          <BatchForm products={products.map(({ id, name }) => ({ id, name }))} />
        </div>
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
                <ProductForm product={product} />
              </details>
              {product.batches.length ? (
                <div className="table-scroll">
                  <table aria-label={`Chargen für ${product.name}`}>
                    <thead><tr><th>Charge</th><th>Hergestellt</th><th>Mindestens haltbar bis</th><th>MHD-Status</th><th>Produziert</th><th>Chargenbestand</th></tr></thead>
                    <tbody>
                      {product.batches.map((batch) => (
                        <tr key={batch.id}>
                          <th scope="row">#{batch.id}</th>
                          <td>{date.format(batch.manufacturedOn)}</td>
                          <td>{date.format(batch.bestBefore)}</td>
                          <td>{batch.expired ? <span className="badge">MHD überschritten</span> : "–"}</td>
                          <td>{quantity.format(batch.producedQuantity)}</td>
                          <td>{quantity.format(batch.availableQuantity)}</td>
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
