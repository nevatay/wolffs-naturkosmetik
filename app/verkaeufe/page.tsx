import { randomBytes, randomUUID } from "node:crypto";
import Link from "next/link";
import { requireAdmin } from "@/lib/admin-access";
import { db } from "@/lib/db";
import { clearanceQuantity, getInventory, integer } from "@/lib/inventory";
import { allergenVersion, checkoutRevision } from "@/lib/orders";
import { loyaltyOverview } from "@/lib/loyalty";
import { discountedPrice } from "@/lib/reseller";
import { clearanceSuggestion, getSalesRecommendations } from "@/lib/sales-recommendations";
import { Header } from "../header";
import { CustomerForm } from "../instagram/forms";
import { SalesForm } from "./sales-form";
import { ClearanceForm } from "./clearance-form";

export const metadata = { title: "E-Mail & Messe" };

export default async function SalesPage({ searchParams }: { searchParams: Promise<{ charge?: string | string[] }> }) {
  await requireAdmin();
  const { charge } = await searchParams;
  const batchId = typeof charge === "string" ? integer(charge) : undefined;
  const now = new Date();
  const [customers, inventory, loyalty] = await Promise.all([
    db.customer.findMany({ orderBy: [{ name: "asc" }, { id: "asc" }], select: { id: true, name: true, email: true, type: true } }),
    getInventory(db, undefined, now),
    batchId ? [] : loyaltyOverview(db, now),
  ]);
  const active = new Set(loyalty.filter((entry) => entry.active).map(({ customer }) => customer.id));
  const products = inventory.map((product) => ({
    id: product.id, name: product.name, availableStock: product.availableStock,
    previewStock: product.previewStock, loyaltyPrice: discountedPrice(product.priceCents, 1000),
    allergenInfo: product.allergenInfo, allergenStatus: product.allergenStatus,
    offer: checkoutRevision(product), allergenVersion: allergenVersion(product.allergenInfo),
  }));
  const product = batchId ? inventory.find((product) => product.batches.some((batch) => batch.id === batchId)) : undefined;
  const batch = product?.batches.find((batch) => batch.id === batchId);
  const privateCustomers = customers.filter(({ type }) => type === "PRIVATE");
  const available = batch && product ? clearanceQuantity(batch, product.availableStock) : 0;
  const canOffer = product && available > 0 && product.allergenStatus !== "UNREVIEWED" && product.priceCents > 1;
  const suggestion = canOffer && batch ? clearanceSuggestion(batch, available, product.priceCents) : undefined;
  const recommendations = canOffer ? await getSalesRecommendations(db, product.id, now) : [];
  return <>
    <Header active="sales" />
    <main className="shell dashboard">
      <h1>{charge === undefined ? "E-Mail-Bestellungen & Messeverkäufe" : "Restpostenverkauf"}</h1>
      <p><Link prefetch={false} className="checkout-link" href="/#restposten">Zur Restpostenübersicht</Link></p>
      <div className="forms-grid">
        {charge === undefined ? <SalesForm customers={customers.map((customer) => ({ ...customer, loyalty: active.has(customer.id) }))} products={products} requestId={randomUUID()}
          emailToken={randomBytes(32).toString("base64url")} publicOrigin={process.env.PUBLIC_APP_ORIGIN} />
          : product && batch ? <ClearanceForm key={batch.id} requestId={randomUUID()}
            customers={privateCustomers} batchId={batch.id} bestBefore={batch.bestBefore.toISOString().slice(0, 10)}
            available={available} suggestedDiscount={suggestion?.discount} recommendations={recommendations.map((entry) => ({
              ...entry, recent: entry.recent.toISOString(),
            }))} canOffer={Boolean(canOffer)}
            product={{ id: product.id, name: product.name, priceCents: product.priceCents,
              allergenInfo: product.allergenInfo, allergenStatus: product.allergenStatus,
              offer: checkoutRevision(product), allergenVersion: allergenVersion(product.allergenInfo) }} />
            : <p className="panel" role="status">Die ausgewählte Charge wurde nicht gefunden.</p>}
        <CustomerForm />
      </div>
    </main>
  </>;
}
