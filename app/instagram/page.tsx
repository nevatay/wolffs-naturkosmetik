import Link from "next/link";
import { randomBytes } from "node:crypto";
import { requireAdmin } from "@/lib/admin-access";
import { getCustomerOrderHistory } from "@/lib/customer-orders";
import { searchCustomers } from "@/lib/customer-search";
import { db } from "@/lib/db";
import { berlinCalendarDate, getInventory, integer } from "@/lib/inventory";
import { hasLoyalty } from "@/lib/loyalty";
import { Header } from "../header";
import { AgreementForm, CustomerForm, InstagramForm, WebsiteLinkForm } from "./forms";
import { OrderHistory } from "./order-history";

const agreementDate = new Intl.DateTimeFormat("de-DE", { dateStyle: "medium", timeZone: "UTC" });
const percent = new Intl.NumberFormat("de-DE", { style: "percent", maximumFractionDigits: 2 });

export default async function InstagramPage({ searchParams }: {
  searchParams: Promise<{ q?: string | string[]; customer?: string | string[]; page?: string | string[] }>;
}) {
  await requireAdmin();
  const params = await searchParams;
  const query = typeof params.q === "string" ? params.q.trim().slice(0, 254) : "";
  const customerId = typeof params.customer === "string" ? integer(params.customer) : undefined;
  const requestedPage = typeof params.page === "string" ? integer(params.page) ?? 1 : 1;
  const now = new Date();
  const [customers, customer, inventory, orders, loyalty] = await Promise.all([
    db.customer.findMany({
      select: { id: true, name: true, email: true, type: true, contactHandle: true, websiteGuest: true },
    }),
    customerId ? db.customer.findUnique({
      where: { id: customerId }, include: { agreements: { orderBy: { validFrom: "desc" } } },
    }) : null,
    getInventory(db, undefined, now),
    customerId ? getCustomerOrderHistory(db, customerId, now) : [],
    customerId ? hasLoyalty(db, customerId, now) : false,
  ]);
  const day = berlinCalendarDate(now);
  const latestAgreement = customer?.agreements.find((agreement) => agreement.validFrom <= day);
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
        <p className="mb-4"><Link prefetch={false} className="checkout-link" href="/instagram/abgelaufene-anfragen">Abgelaufene Anfragen</Link></p>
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
                        {entry.email} · {entry.websiteGuest ? "Website-Gast" : entry.type === "RESELLER" ? "Wiederverkäufer" : "Privatkunde"} · Kunden-ID {entry.id}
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
          {customer && <Link prefetch={false} className="checkout-link" href="/instagram">Neuen Kundeneintrag anlegen</Link>}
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
          <InstagramForm key={`instagram-${formKey}`} customer={customer ?? undefined} products={inventory.map(({ id, name, previewStock }) => ({ id, name, previewStock }))} loyalty={loyalty} publicOrigin={process.env.PUBLIC_APP_ORIGIN}
            requestToken={randomBytes(32).toString("base64url")} />
        </div>
        {customer && !customer.websiteGuest && <WebsiteLinkForm key={customer.id} customerId={customer.id} publicOrigin={process.env.PUBLIC_APP_ORIGIN} />}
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
        {customer && <OrderHistory customerName={customer.name} orders={orders} />}
      </main>
    </>
  );
}
