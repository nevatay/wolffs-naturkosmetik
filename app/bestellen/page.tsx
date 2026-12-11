import { randomUUID } from "node:crypto";
import { connection } from "next/server";
import { cookies } from "next/headers";
import { PackageOpen } from "lucide-react";
import { db } from "@/lib/db";
import { allergenVersion, checkoutRevision } from "@/lib/orders";
import { getWebsiteCustomer } from "@/lib/website-access";
import { websiteCookie } from "@/lib/website-cookie";
import { hasLoyalty } from "@/lib/loyalty";
import { Header } from "../header";
import { CheckoutForm } from "./checkout-form";
import { logoutWebsite } from "./actions";

export default async function CheckoutPage() {
  await connection();
  const now = new Date();
  const customer = await getWebsiteCustomer(db, (await cookies()).get(websiteCookie)?.value, now);
  const loyalty = customer?.type === "PRIVATE" && await hasLoyalty(db, customer.id, now);
  const products = await db.product.findMany({
    orderBy: [{ name: "asc" }, { id: "asc" }],
    select: { id: true, name: true, priceCents: true, allergenInfo: true, allergenStatus: true },
  });

  return (
    <>
      <Header />
      <main className="shell dashboard checkout">
        <h1>Website-Bestellung</h1>
        {customer ? <div className="panel mb-5">
          <p>Du bestellst als <strong>{customer.name}</strong>.</p>
          {loyalty && <p className="muted">Dein Treuerabatt und verfügbarer Vorabzugang werden in der Bestellübersicht berücksichtigt.</p>}
          <form action={logoutWebsite}><button>Abmelden und als Gast bestellen</button></form>
        </div> : <p className="muted mb-5">Du bestellst als Gast zum regulären Preis. Für hinterlegte Vorteile öffne deinen persönlichen Bestellzugang von Nina.</p>}
        {products.length ? (
          <CheckoutForm key={customer?.id ?? "guest"} identified={Boolean(customer)} requestId={randomUUID()} products={products.map((product) => ({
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
