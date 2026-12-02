import Link from "next/link";
import { connection } from "next/server";
import { Boxes, Leaf, PackageOpen } from "lucide-react";
import { db } from "@/lib/db";
import { getInventory } from "@/lib/inventory";
import { BatchForm, ProductForm } from "./forms";


const currency = new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" });
const quantity = new Intl.NumberFormat("de-DE");
const date = new Intl.DateTimeFormat("de-DE", { dateStyle: "medium", timeZone: "UTC" });

export default async function Home() {
  await connection();
  const products = await getInventory(db);

  return (
    <>
      <header className="topbar">
        <div className="shell topbar-inner">
          <span className="brand"><Leaf size={23} aria-hidden="true" /> Wolff’s Naturkosmetik</span>
          <nav aria-label="Hauptnavigation">
            <Link href="/" aria-current="page"><Boxes size={17} aria-hidden="true" /> Produktion &amp; Bestand</Link>
          </nav>
        </div>
      </header>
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
                  {product.availableStock < product.minimumStock && <span className="badge">Unter Mindestbestand</span>}
                </div>
              </div>
              {product.allergenInfo && <p className="allergens"><strong>Allergen-Information</strong> {product.allergenInfo}</p>}
              {product.batches.length ? (
                <div className="table-scroll">
                  <table aria-label={`Chargen für ${product.name}`}>
                    <thead><tr><th>Charge</th><th>Hergestellt</th><th>Mindestens haltbar bis</th><th>Produziert</th><th>Verfügbar</th></tr></thead>
                    <tbody>
                      {product.batches.map((batch) => (
                        <tr key={batch.id}>
                          <th scope="row">#{batch.id}</th>
                          <td>{date.format(batch.manufacturedOn)}</td>
                          <td>{date.format(batch.bestBefore)}</td>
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
