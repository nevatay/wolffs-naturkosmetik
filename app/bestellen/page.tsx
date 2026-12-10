import { randomUUID } from "node:crypto";
import { connection } from "next/server";
import { PackageOpen } from "lucide-react";
import { db } from "@/lib/db";
import { allergenVersion, checkoutRevision } from "@/lib/orders";
import { Header } from "../header";
import { CheckoutForm } from "./checkout-form";

export default async function CheckoutPage() {
  await connection();
  const products = await db.product.findMany({
    orderBy: [{ name: "asc" }, { id: "asc" }],
    select: { id: true, name: true, priceCents: true, allergenInfo: true, allergenStatus: true },
  });

  return (
    <>
      <Header active="order" />
      <main className="shell dashboard checkout">
        <h1>Website-Bestellung</h1>
        {products.length ? (
          <CheckoutForm requestId={randomUUID()} products={products.map((product) => ({
            ...product, allergenVersion: allergenVersion(product.allergenInfo), offerRevision: checkoutRevision(product),
          }))} />
        ) : (
          <div className="panel empty">
            <PackageOpen size={29} aria-hidden="true" />
            <p>Derzeit sind keine Produkte zur Bestellung hinterlegt.</p>
          </div>
        )}
      </main>
    </>
  );
}
