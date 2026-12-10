import { randomBytes, randomUUID } from "node:crypto";
import { connection } from "next/server";
import { db } from "@/lib/db";
import { getInventory } from "@/lib/inventory";
import { allergenVersion, checkoutRevision } from "@/lib/orders";
import { Header } from "../header";
import { CustomerForm } from "../instagram/forms";
import { SalesForm } from "./sales-form";

export const metadata = { title: "E-Mail & Messe" };

export default async function SalesPage() {
  await connection();
  const [customers, inventory] = await Promise.all([
    db.customer.findMany({ orderBy: [{ name: "asc" }, { id: "asc" }], select: { id: true, name: true, email: true, type: true } }),
    getInventory(db),
  ]);
  const products = inventory.map((product) => ({
    id: product.id, name: product.name, availableStock: product.availableStock,
    allergenInfo: product.allergenInfo, allergenStatus: product.allergenStatus,
    offer: checkoutRevision(product), allergenVersion: allergenVersion(product.allergenInfo),
  }));
  return <>
    <Header active="sales" />
    <main className="shell dashboard">
      <h1>E-Mail-Bestellungen &amp; Messeverkäufe</h1>
      <div className="forms-grid">
        <SalesForm customers={customers} products={products} requestId={randomUUID()}
          emailToken={randomBytes(32).toString("base64url")} publicOrigin={process.env.PUBLIC_APP_ORIGIN} />
        <CustomerForm />
      </div>
    </main>
  </>;
}
