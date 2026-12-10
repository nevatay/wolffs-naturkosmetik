import Link from "next/link";
import { connection } from "next/server";
import { db } from "@/lib/db";
import { getInventory, integer } from "@/lib/inventory";
import { Header } from "../header";
import { CustomerForm, InstagramForm } from "./forms";

export default async function InstagramPage({ searchParams }: {
  searchParams: Promise<{ q?: string | string[]; customer?: string | string[] }>;
}) {
  await connection();
  const params = await searchParams;
  const query = typeof params.q === "string" ? params.q.trim().slice(0, 254) : "";
  const customerId = typeof params.customer === "string" ? integer(params.customer) : undefined;
  const [customers, customer, products, orders] = await Promise.all([
    db.customer.findMany({
      where: query ? { OR: [
        { name: { contains: query } }, { email: { contains: query } },
        { contactHandle: { contains: query.replace(/^@/, "") || query } },
      ] } : undefined,
      orderBy: [{ name: "asc" }, { id: "asc" }],
      take: 30,
    }),
    customerId ? db.customer.findUnique({ where: { id: customerId } }) : null,
    db.product.findMany({ select: { id: true, name: true }, orderBy: [{ name: "asc" }, { id: "asc" }] }),
    customerId ? db.order.findMany({
      where: { customerId, channel: "INSTAGRAM" },
      orderBy: [{ orderedAt: "desc" }, { id: "desc" }],
      select: {
        id: true, status: true, confirmationExpiresAt: true,
        positions: { select: { id: true, productId: true, quantity: true, deliveredQuantity: true, product: { select: { name: true } } } },
      },
    }) : [],
  ]);
  const now = new Date();
  const productIds = [...new Set(orders.filter((order) => order.status === "CONFIRMED")
    .flatMap((order) => order.positions.map((line) => line.productId)))];
  const inventory = productIds.length ? await getInventory(db, productIds, now) : [];
  const reservations = new Map(inventory.flatMap((product) => [...product.reservations]));
  const formKey = customer?.id ?? "new";

  return (
    <>
      <Header active="instagram" />
      <main className="shell dashboard">
        <h1>Kunden &amp; Instagram</h1>
        <section className="panel mb-5">
          <form action="/instagram">
            <div className="field">
              <label htmlFor="customer-search">Name, E-Mail oder Instagram-Handle</label>
              <input id="customer-search" name="q" type="search" defaultValue={query} />
            </div>
            <button>Suchen</button>
          </form>
          {customers.length ? (
            <ul className="mt-4 space-y-2">
              {customers.map((entry) => {
                const selection = new URLSearchParams({ customer: String(entry.id) });
                if (query) selection.set("q", query);
                return (
                  <li key={entry.id}>
                    <a className="underline" aria-current={entry.id === customer?.id ? "true" : undefined}
                      href={`/instagram?${selection}`}>
                      {entry.name} · {entry.email}{entry.contactHandle && ` · @${entry.contactHandle}`}
                    </a>
                  </li>
                );
              })}
            </ul>
          ) : <p className="muted mt-4">{query ? "Keine passenden Kundeneinträge gefunden." : "Noch keine Kundeneinträge vorhanden."}</p>}
          {customers.length === 30 && <p className="muted mt-2">Bis zu 30 Treffer. Grenze die Suche bei Bedarf ein.</p>}
          {customer && <Link className="checkout-link" href="/instagram">Neuen Kundeneintrag anlegen</Link>}
        </section>
        <div className="forms-grid">
          <CustomerForm key={`customer-${formKey}`} customer={customer ?? undefined} />
          <InstagramForm key={`instagram-${formKey}`} customer={customer ?? undefined} products={products} publicOrigin={process.env.PUBLIC_APP_ORIGIN} />
        </div>
        {customer && (
          <section className="panel mt-5">
            <h2>Instagram-Bestellungen von {customer.name}</h2>
            {orders.length ? <div className="table-scroll"><table>
              <thead><tr><th>Bestellung</th><th>Status</th><th>Offener Bedarf</th></tr></thead>
              <tbody>{orders.map((order) => {
                const confirmed = order.status === "CONFIRMED";
                const status = confirmed ? "Bestätigt" : order.confirmationExpiresAt && order.confirmationExpiresAt > now
                  ? "Wartet auf Bestätigung" : "Link abgelaufen";
                const open = order.positions.map((line) => ({
                  name: line.product.name,
                  quantity: line.quantity - line.deliveredQuantity - (reservations.get(line.id) ?? 0),
                })).filter((line) => line.quantity > 0);
                return <tr key={order.id}>
                  <th scope="row">#{order.id}</th>
                  <td><span className="badge">{status}</span></td>
                  <td>{confirmed && open.length ? open.map((line) => `${line.name} (${line.quantity})`).join(", ") : "–"}</td>
                </tr>;
              })}</tbody>
            </table></div> : <p className="muted">Für diesen Kundeneintrag gibt es noch keine Instagram-Bestellungen.</p>}
          </section>
        )}
      </main>
    </>
  );
}
