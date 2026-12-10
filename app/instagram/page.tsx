import Link from "next/link";
import { connection } from "next/server";
import { searchCustomers } from "@/lib/customer-search";
import { db } from "@/lib/db";
import { berlinCalendarDate, getInventory, integer } from "@/lib/inventory";
import { Header } from "../header";
import { AgreementForm, CustomerForm, InstagramForm } from "./forms";

const agreementDate = new Intl.DateTimeFormat("de-DE", { dateStyle: "medium", timeZone: "UTC" });
const percent = new Intl.NumberFormat("de-DE", { style: "percent", maximumFractionDigits: 2 });
const currency = new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" });

export default async function InstagramPage({ searchParams }: {
  searchParams: Promise<{ q?: string | string[]; customer?: string | string[]; page?: string | string[] }>;
}) {
  await connection();
  const params = await searchParams;
  const query = typeof params.q === "string" ? params.q.trim().slice(0, 254) : "";
  const customerId = typeof params.customer === "string" ? integer(params.customer) : undefined;
  const requestedPage = typeof params.page === "string" ? integer(params.page) ?? 1 : 1;
  const [customers, customer, products, orders] = await Promise.all([
    db.customer.findMany({
      select: { id: true, name: true, email: true, type: true, contactHandle: true },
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
  const { entries, total, page, pageCount } = searchCustomers(customers, query, requestedPage);
  function resultsUrl(targetPage: number, selectedId?: number) {
    const search = new URLSearchParams();
    if (query) search.set("q", query);
    if (targetPage > 1) search.set("page", String(targetPage));
    if (selectedId) search.set("customer", String(selectedId));
    return search.size ? `/instagram?${search}` : "/instagram";
  }

  return (
    <>
      <Header active="instagram" />
      <main className="shell dashboard">
        <h1>Kunden &amp; Instagram</h1>
        <section id="kundentreffer" className="panel mb-5 scroll-mt-4">
          <form action="/instagram">
            <div className="field">
              <label htmlFor="customer-search">Name, E-Mail oder Instagram-Handle</label>
              <input id="customer-search" name="q" type="search" defaultValue={query} />
            </div>
            <button>Suchen</button>
          </form>
          {entries.length ? (
            <>
              <p className="muted mt-4 tabular-nums">{total} {total === 1 ? "Treffer" : "Treffer insgesamt"}</p>
              <ul className="mt-2 space-y-2">
                {entries.map((entry) => (
                  <li key={entry.id}>
                    <a className="block rounded-md px-2 py-2 hover:bg-[#e8eee1] aria-[current=true]:bg-[#e8eee1]"
                      aria-current={entry.id === customer?.id ? "true" : undefined}
                      href={`${resultsUrl(page, entry.id)}#kundenauswahl`}>
                      <span className="font-semibold text-[var(--green)] underline">{entry.name}</span>
                      <span className="muted block break-words">
                        {entry.email} · {entry.type === "RESELLER" ? "Wiederverkäufer" : "Privatkunde"} · Kunden-ID {entry.id}
                      </span>
                      {entry.contactHandle && <span className="muted">
                        @{entry.contactHandle}{entry.duplicateHandle && <span className="badge ml-2">Handle mehrfach vergeben</span>}
                      </span>}
                    </a>
                  </li>
                ))}
              </ul>
              {pageCount > 1 && <nav aria-label="Trefferseiten der Kundensuche" className="mt-3 flex flex-wrap items-center gap-2">
                {page > 1 && <a rel="prev" href={`${resultsUrl(page - 1, customer?.id)}#kundentreffer`}>Zurück</a>}
                <span className="muted tabular-nums">Seite {page} von {pageCount}</span>
                {page < pageCount && <a rel="next" href={`${resultsUrl(page + 1, customer?.id)}#kundentreffer`}>Weiter</a>}
              </nav>}
            </>
          ) : <p className="muted mt-4">{query ? "Keine passenden Kundeneinträge gefunden." : "Noch keine Kundeneinträge vorhanden."}</p>}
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
