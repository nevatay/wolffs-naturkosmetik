import Link from "next/link";
import { requireAdmin } from "@/lib/admin-access";
import { ArrowDown, ArrowUp, ChartNoAxesColumnIncreasing } from "lucide-react";
import { customerTypeLabel, getCustomerBehavior, sortCustomers, type CustomerSort } from "@/lib/customer-behavior";
import { db } from "@/lib/db";
import { formatEuros } from "@/lib/invoices";
import { Header } from "../header";

const columns = [
  ["name", "Kunde"],
  ["orders", "Bestellungen"],
  ["recent", "Letzter Kauf"],
  ["value", "Bestellwert"],
] as const;
const date = new Intl.DateTimeFormat("de-DE", { dateStyle: "medium", timeZone: "Europe/Berlin" });
const number = new Intl.NumberFormat("de-DE");
const percent = new Intl.NumberFormat("de-DE", { style: "percent", maximumFractionDigits: 1 });

function BarChart({ id, title, unit, entries }: {
  id: string;
  title: string;
  unit: string;
  entries: { label: string; count: number }[];
}) {
  const max = Math.max(1, ...entries.map(({ count }) => count));
  return (
    <section className="panel" aria-labelledby={id}>
      <h2 id={id}>{title}</h2>
      <p className="muted">{unit}</p>
      <ul className="customer-behavior-bars">
        {entries.map(({ label, count }, index) => (
          <li key={index}>
            <div className="customer-behavior-bar-label"><span>{label}</span><strong>{number.format(count)}</strong></div>
            <div className="customer-behavior-track" aria-hidden="true">
              <div className="customer-behavior-bar" style={{ width: `${100 * count / max}%` }} />
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default async function CustomerBehaviorPage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdmin();
  const params = await searchParams;
  const days = params.days === "30" ? 30 : params.days === "90" ? 90 : 365;
  const type = params.type === "PRIVATE" || params.type === "RESELLER" ? params.type : undefined;
  const sort: CustomerSort = columns.find(([key]) => key === params.sort)?.[0] ?? "orders";
  const descending = params.direction === "desc" || (params.direction !== "asc" && sort !== "name");
  const report = await getCustomerBehavior(db, days, type);
  const rows = sortCustomers(report.customers, sort, descending);

  return (
    <>
      <Header active="behavior" />
      <main className="shell dashboard customer-behavior">
        <div>
          <h1>Kundenverhalten</h1>
          <p className="muted">Vollständig bezahlte und gelieferte Bestellungen nach Bestätigungsdatum. Stornos und Rücksendungen sind ausgenommen.</p>
        </div>

        <form className="panel customer-behavior-filters" action="/kundenverhalten" method="get" aria-label="Auswertung filtern">
          <div className="field">
            <label htmlFor="days">Zeitraum</label>
            <select id="days" name="days" defaultValue={days}>
              <option value="30">Letzte 30 Tage</option>
              <option value="90">Letzte 90 Tage</option>
              <option value="365">Letzte 365 Tage</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="type">Kundengruppe</label>
            <select id="type" name="type" defaultValue={type ?? ""}>
              <option value="">Alle Kundengruppen</option>
              <option value="PRIVATE">Privatkundinnen</option>
              <option value="RESELLER">Wiederverkäufer</option>
            </select>
          </div>
          <input type="hidden" name="sort" value={sort} />
          <input type="hidden" name="direction" value={descending ? "desc" : "asc"} />
          <button type="submit">Anzeigen</button>
          <p className="muted">{date.formatRange(report.start, report.through)} · Berliner Ortszeit</p>
        </form>

        <dl className="customer-behavior-metrics">
          <div className="panel"><dt>Kaufende Kunden</dt><dd>{number.format(rows.length)}</dd></div>
          <div className="panel"><dt>Bestellungen</dt><dd>{number.format(report.orderCount)}</dd></div>
          <div className="panel">
            <dt>Wiederkaufquote</dt>
            <dd>{rows.length ? percent.format(report.repeatCustomers / rows.length) : "–"}</dd>
            <dd className="muted">{number.format(report.repeatCustomers)} mit mindestens zwei Käufen im Zeitraum</dd>
          </div>
        </dl>

        {rows.length ? (
          <>
            <div className="forms-grid">
              <BarChart id="products" title="Meistgekaufte Produkte" unit="Bis zu fünf Produkte nach Stückzahl" entries={report.products.slice(0, 5)} />
              <BarChart id="channels" title="Verkaufskanäle" unit="Anzahl der Bestellungen je Kanal" entries={report.channels} />
            </div>
            <section className="panel" aria-labelledby="customer-table">
              <h2 id="customer-table">Käufe je Kunde</h2>
              <div className="table-scroll" role="region" aria-labelledby="customer-table" tabIndex={0}>
                <table className="customer-behavior-table" aria-labelledby="customer-table">
                  <thead>
                    <tr>
                      {columns.map(([key, title]) => {
                        const active = sort === key;
                        const direction = active ? (descending ? "asc" : "desc") : (key === "name" ? "asc" : "desc");
                        return (
                          <th key={key} scope="col" aria-sort={active ? (descending ? "descending" : "ascending") : undefined}>
                            <Link prefetch={false} href={{ pathname: "/kundenverhalten", query: { days, type: type ?? "", sort: key, direction } }}>
                              {title}
                              {active && (descending ? <ArrowDown size={15} aria-hidden="true" /> : <ArrowUp size={15} aria-hidden="true" />)}
                            </Link>
                          </th>
                        );
                      })}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row) => (
                      <tr key={row.id}>
                        <th scope="row">
                          <Link prefetch={false} href={`/instagram?customer=${row.id}#order-history-heading`}>{row.name}</Link>
                          <div className="muted">{customerTypeLabel[row.type]}</div>
                        </th>
                        <td>{number.format(row.orders)}</td>
                        <td><time dateTime={row.recent.toISOString()}>{date.format(row.recent)}</time></td>
                        <td>{formatEuros(row.value)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        ) : (
          <section className="panel empty">
            <ChartNoAxesColumnIncreasing size={26} aria-hidden="true" />
            <h2>Keine Käufe im gewählten Zeitraum</h2>
            <p className="muted">Wähle einen längeren Zeitraum oder eine andere Kundengruppe.</p>
          </section>
        )}
      </main>
    </>
  );
}
