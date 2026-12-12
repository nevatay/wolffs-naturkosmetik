import { salesChannelLabel } from "@/lib/sales-channel";
import type { getCustomerOrderHistory } from "@/lib/customer-orders";

const date = new Intl.DateTimeFormat("de-DE", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Berlin",
});
const currency = new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" });

export function OrderHistory({ customerName, orders }: {
  customerName: string;
  orders: Awaited<ReturnType<typeof getCustomerOrderHistory>>;
}) {
  return (
    <section className="panel mt-5" aria-labelledby="order-history-heading">
      <h2 id="order-history-heading">Bestellungen von {customerName}</h2>
      {orders.length === 0 && <p className="muted mt-2">Für diesen Kundeneintrag gibt es noch keine Bestellungen.</p>}
      <ol>
        {orders.map((order) => {
          const confirmed = order.status === "CONFIRMED";
          const deliveryAnchor = order.positions.some(({ deliveredQuantity }) => deliveredQuantity > 0) ? "history" : "order";
          return (
            <li key={order.id} className="checkout-product mt-4">
              <article aria-labelledby={`customer-order-${order.id}`}>
                <div className="stock-heading">
                  <div>
                    <h3 id={`customer-order-${order.id}`}>Bestellung #{order.id}</h3>
                    <p className="muted tabular-nums">{salesChannelLabel[order.channel]} · Erfasst am{" "}
                      <time dateTime={order.orderedAt.toISOString()}>{date.format(order.orderedAt)} Uhr</time>
                    </p>
                    {order.confirmedAt && <p className="muted tabular-nums">Bestätigt am{" "}
                      <time dateTime={order.confirmedAt.toISOString()}>{date.format(order.confirmedAt)} Uhr</time>
                    </p>}
                    {order.resellerPaymentDays !== null && <p className="muted tabular-nums">{order.resellerPaymentDays} Tage Zahlungsziel</p>}
                  </div>
                  <dl className="flex flex-wrap gap-4">
                    <div><dt className="muted">Bestellstatus</dt><dd className="badge">{order.orderStatus}</dd></div>
                    <div><dt className="muted">Lieferstatus</dt>
                      <dd className={order.deliveryStatus === "Vollständig geliefert" ? "badge delivered-badge" : "badge"}>
                        {order.deliveryStatus}
                      </dd>
                    </div>
                  </dl>
                </div>
                <div className="table-scroll"><table className="record-table" aria-label={`Positionen zu Bestellung #${order.id}`}>
                  <thead><tr>
                    <th scope="col">Produkt</th><th scope="col" className="text-right">Bestellt</th>
                    <th scope="col" className="text-right">Stückpreis</th><th scope="col">Preisart</th>
                    <th scope="col" className="text-right">Geliefert</th><th scope="col">Noch ausstehend</th>
                    <th scope="col">Offener Bedarf</th>
                  </tr></thead>
                  <tbody>{order.positions.map((line) => (
                    <tr key={line.id}>
                      <th scope="row">{line.product.name}</th>
                      <td data-label="Bestellt" className="text-right">{line.quantity}</td>
                      <td data-label="Stückpreis" className="text-right">{currency.format(line.unitPriceCents / 100)}</td>
                      <td data-label="Preisart">{line.priceType === "CLEARANCE" ? "Restposten" : line.priceType === "LOYALTY" ? "Treuerabatt" : line.priceType}</td>
                      <td data-label="Geliefert" className="text-right">{confirmed ? line.deliveredQuantity : "–"}</td>
                      <td data-label="Noch ausstehend">{confirmed ? line.remaining : "–"}</td>
                      <td data-label="Offener Bedarf">{line.openDemand ?? "–"}</td>
                    </tr>
                  ))}</tbody>
                </table></div>
                {confirmed && <a className="checkout-link" href={`/auslieferung#${deliveryAnchor}-${order.id}`}>
                  {deliveryAnchor === "history" ? "Lieferverlauf ansehen" : order.orderStatus === "Storniert" ? "Storno ansehen" : "Zur Auslieferung"}
                </a>}
              </article>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
