import { salesChannelLabel } from "@/lib/sales-channel";
import { randomUUID } from "node:crypto";
import { PackageOpen } from "lucide-react";
import { requireAdmin } from "@/lib/admin-access";
import { db } from "@/lib/db";
import { deliveryStock, getInventory } from "@/lib/inventory";
import { deliveryStatus } from "@/lib/deliveries";
import { Header } from "../header";
import { CancelOrderForm, DeliveryForm } from "./delivery-form";
import { DeliveryCell } from "./delivery-cell";

const date = new Intl.DateTimeFormat("de-DE", { dateStyle: "medium", timeZone: "UTC" });
const timestamp = new Intl.DateTimeFormat("de-DE", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Berlin",
});
const historyLabels = {
  delivery: "Lieferung",
  position: "Bestellposition",
  batch: "Charge",
  bestBefore: "Mindestens haltbar bis",
  quantity: "Gelieferte Stück",
};

export const metadata = { title: "Auslieferung", robots: { index: false, follow: false } };

export default async function DeliveriesPage() {
  await requireAdmin();
  const orders = await db.order.findMany({
    where: { status: "CONFIRMED" },
    orderBy: [{ orderedAt: "desc" }, { id: "desc" }],
    include: {
      customer: { select: { id: true, name: true, type: true } },
      loyaltyExclusion: { select: { reason: true } },
      positions: { orderBy: { id: "asc" }, include: { product: { select: { name: true } } } },
      deliveries: {
        orderBy: [{ deliveredAt: "desc" }, { id: "desc" }],
        include: {
          lines: {
            orderBy: [{ positionId: "asc" }, { batch: { bestBefore: "asc" } }, { batchId: "asc" }],
            include: { batch: true, position: { include: { product: { select: { name: true } } } } },
          },
        },
      },
    },
  });
  const productIds = [...new Set(orders.flatMap((order) => order.positions.map((position) => position.productId)))];
  const inventory = await getInventory(db, productIds);
  const stock = new Map(inventory.map((product) => [product.id, product]));

  return (
    <>
      <Header active="delivery" />
      <main className="shell dashboard delivery-page">
        <h1>Auslieferung</h1>
        {orders.length === 0 && (
          <section className="panel empty">
            <PackageOpen size={29} aria-hidden="true" />
            <p>Es gibt noch keine bestätigten Bestellungen.</p>
            <p className="muted">Sobald eine Bestellung bestätigt ist, erscheint sie hier.</p>
          </section>
        )}
        {orders.map((order) => {
          const status = deliveryStatus(order.positions);
          const started = order.deliveries.length > 0;
          const cancelled = order.loyaltyExclusion?.reason === "CANCELLED";
          const complete = status === "Vollständig geliefert";
          return (
            <article key={order.id} className="panel stock" aria-labelledby={`order-${order.id}`}>
              <div className="stock-heading">
                <div>
                  <h2 id={`order-${order.id}`}>Bestellung #{order.id} · {order.customer.name}</h2>
                  <p className="muted">{salesChannelLabel[order.channel]} · {timestamp.format(order.orderedAt)}</p>
                </div>
                {(!cancelled || started) && <span className={complete ? "badge delivered-badge" : "badge"}>
                  {status}
                </span>}
                {cancelled && <span className="badge overdue-badge">Storniert</span>}
              </div>
              {cancelled && <p className="muted mt-3">Für diese Bestellung sind weitere Lieferungen gesperrt.</p>}
              {!cancelled && <DeliveryForm orderId={order.id} requestId={randomUUID()} lines={order.positions.map((line) => {
                const remaining = line.quantity - line.deliveredQuantity;
                const product = stock.get(line.productId);
                const reserved = product?.reservations.get(line.id) ?? 0;
                return {
                  id: line.id, name: line.product.name, ordered: line.quantity, delivered: line.deliveredQuantity,
                  reserved, shortage: remaining - reserved,
                  deliverable: Math.min(remaining, product ? deliveryStock(product, line.priceType === "LOYALTY", line.id).limit : 0),
                };
              })} />}
              {!order.loyaltyExclusion && !complete && <CancelOrderForm orderId={order.id} />}
              {!order.loyaltyExclusion && complete && <p className="muted mt-3">
                Bei einer Rückgabe gilt der Rücksendungsablauf.
                {order.customer.type === "PRIVATE" && <>{" "}<a className="underline" href={`/stammkundinnen?kundin=${order.customer.id}#kundin`}>Rücksendung kennzeichnen</a></>}
              </p>}
              {started && <section className="mt-5" aria-labelledby={`history-${order.id}`}>
                <h3 id={`history-${order.id}`}>Lieferverlauf</h3>
                <div className="table-scroll delivery-table-wrap">
                  <table className="delivery-table delivery-history" role="table" aria-labelledby={`history-${order.id}`}>
                    <thead role="rowgroup"><tr role="row">
                      {Object.values(historyLabels).map((label) => <th key={label} scope="col" role="columnheader">{label}</th>)}
                    </tr></thead>
                    <tbody role="rowgroup">{order.deliveries.flatMap((delivery) => delivery.lines.map((line) => (
                      <tr key={`${delivery.id}-${line.positionId}-${line.batchId}`} role="row">
                        <DeliveryCell label={historyLabels.delivery}>#{delivery.id} · {timestamp.format(delivery.deliveredAt)}</DeliveryCell>
                        <th scope="row" role="rowheader" className="delivery-row-title">{line.position.product.name} (#{line.positionId})</th>
                        <DeliveryCell label={historyLabels.batch}>#{line.batchId}</DeliveryCell>
                        <DeliveryCell label={historyLabels.bestBefore}>{date.format(line.batch.bestBefore)}</DeliveryCell>
                        <DeliveryCell label={historyLabels.quantity}>{line.quantity}</DeliveryCell>
                      </tr>
                    )))}</tbody>
                  </table>
                </div>
              </section>}
            </article>
          );
        })}
      </main>
    </>
  );
}
