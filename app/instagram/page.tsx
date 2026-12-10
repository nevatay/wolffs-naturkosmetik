import Link from "next/link";
import { connection } from "next/server";
import { db } from "@/lib/db";
import { berlinCalendarDate, getInventory, integer } from "@/lib/inventory";
import { Header } from "../header";
import { AgreementForm, CustomerForm, InstagramForm } from "./forms";

const agreementDate = new Intl.DateTimeFormat("de-DE", { dateStyle: "medium", timeZone: "UTC" });
const percent = new Intl.NumberFormat("de-DE", { style: "percent", maximumFractionDigits: 2 });
const currency = new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" });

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
    customerId ? db.customer.findUnique({
      where: { id: customerId }, include: { agreements: { orderBy: { validFrom: "desc" } } },
    }) : null,
    db.product.findMany({ select: { id: true, name: true }, orderBy: [{ name: "asc" }, { id: "asc" }] }),
    customerId ? db.order.findMany({
      where: { customerId },
      orderBy: [{ orderedAt: "desc" }, { id: "desc" }],
      select: {
        id: true, channel: true, status: true, confirmationExpiresAt: true, resellerPaymentDays: true,
        positions: { select: { id: true, productId: true, quantity: true, deliveredQuantity: true, unitPriceCents: true, priceType: true, product: { select: { name: true } } } },
      },
    }) : [],
  ]);
  const now = new Date();
  const day = berlinCalendarDate(now);
  const latestAgreement = customer?.agreements.find((agreement) => agreement.validFrom <= day);
  const visibleOrders = customer?.type === "RESELLER" ? orders : orders.filter((order) => order.channel === "INSTAGRAM");
  const productIds = [...new Set(visibleOrders.filter((order) => order.status === "CONFIRMED")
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
                    <a className="inline-block rounded-md px-2 py-1 text-[var(--green)] underline hover:bg-[#e8eee1] aria-[current=true]:bg-[#e8eee1] aria-[current=true]:font-semibold"
                      aria-current={entry.id === customer?.id ? "true" : undefined}
                      href={`/instagram?${selection}#kundenauswahl`}>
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
        {customer && (
          <div className="mb-4 flex flex-wrap items-baseline gap-x-4">
            <h2 id="kundenauswahl" tabIndex={-1} className="scroll-mt-4">{customer.name}</h2>
            {customer.type === "RESELLER" && (
              <a className="text-[var(--green)] underline" href="#konditionen">Konditionen verwalten</a>
            )}
          </div>
        )}
        <div className="forms-grid">
          <CustomerForm key={`customer-${formKey}`} customer={customer ?? undefined} />
          <InstagramForm key={`instagram-${formKey}`} customer={customer ?? undefined} products={products} publicOrigin={process.env.PUBLIC_APP_ORIGIN} />
        </div>
        {customer?.type === "RESELLER" && (
          <div id="konditionen" tabIndex={-1} className="forms-grid mt-5 scroll-mt-4">
            <AgreementForm key={customer.id} customerId={customer.id} />
            <section className="panel">
              <h2>Konditionsverlauf</h2>
              {customer.agreements.length ? (
                <ul className="space-y-4">
                  {customer.agreements.map((agreement) => {
                    const status = agreement.validFrom > day ? "Geplant"
                      : agreement.id === latestAgreement?.id && (!agreement.validThrough || agreement.validThrough >= day)
                        ? "Gültig" : "Beendet";
                    return <li key={agreement.id} className="checkout-product">
                      <p><strong>{agreementDate.format(agreement.validFrom)}</strong>
                        {agreement.validThrough && ` bis ${agreementDate.format(agreement.validThrough)}`}{" "}
                        <span className="badge">{status}</span>
                      </p>
                      <p className="muted tabular-nums">Ab {agreement.minimumQuantity} Stück · {percent.format(agreement.discountBps / 10000)} Rabatt · {agreement.paymentDays} Tage Zahlungsziel</p>
                    </li>;
                  })}
                </ul>
              ) : <p className="muted">Für diesen Wiederverkäufer gibt es noch keine Vereinbarung.</p>}
            </section>
          </div>
        )}
        {customer && (
          <section className="panel mt-5">
            <h2>{customer.type === "RESELLER" ? "Bestellungen" : "Instagram-Bestellungen"} von {customer.name}</h2>
            {visibleOrders.length ? <div className="table-scroll"><table>
              <thead><tr><th>Bestellung</th><th>Status</th>{customer.type === "RESELLER" && <th>Konditionen</th>}<th>Offener Bedarf</th></tr></thead>
              <tbody>{visibleOrders.map((order) => {
                const confirmed = order.status === "CONFIRMED";
                const status = confirmed ? "Bestätigt" : order.confirmationExpiresAt && order.confirmationExpiresAt > now
                  ? "Wartet auf Bestätigung" : "Link abgelaufen";
                const open = order.positions.map((line) => ({
                  name: line.product.name,
                  quantity: line.quantity - line.deliveredQuantity - (reservations.get(line.id) ?? 0),
                })).filter((line) => line.quantity > 0);
                return <tr key={order.id}>
                  <th scope="row">#{order.id}{customer.type === "RESELLER" && <span className="muted block">{order.channel === "WEBSITE" ? "Website" : "Instagram"}</span>}</th>
                  <td><span className="badge">{status}</span></td>
                  {customer.type === "RESELLER" && <td>
                    {order.resellerPaymentDays !== null && <p>{order.resellerPaymentDays} Tage Zahlungsziel</p>}
                    <ul>{order.positions.map((line) => <li key={line.id}>
                      {line.product.name} · {currency.format(line.unitPriceCents / 100)} pro Stück ({line.priceType})
                    </li>)}</ul>
                  </td>}
                  <td>{confirmed && open.length ? open.map((line) => `${line.name} (${line.quantity})`).join(", ") : "–"}</td>
                </tr>;
              })}</tbody>
            </table></div> : <p className="muted">Für diesen Kundeneintrag gibt es hier noch keine Bestellungen.</p>}
          </section>
        )}
      </main>
    </>
  );
}
