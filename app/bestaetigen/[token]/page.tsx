import { salesChannelLabel } from "@/lib/sales-channel";
import { connection } from "next/server";
import { db } from "@/lib/db";
import { findConfirmationOrder, linkExpired } from "@/lib/instagram";
import { getInventory } from "@/lib/inventory";
import { allergenRevision, allergenVersion } from "@/lib/orders";
import { ConfirmForm } from "./confirm-form";
import { confirmAction } from "./actions";

export const metadata = { title: "Bestellung bestätigen", robots: { index: false, follow: false } };

const currency = new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" });
const date = new Intl.DateTimeFormat("de-DE", { dateStyle: "long", timeStyle: "short", timeZone: "Europe/Berlin" });

export default async function ConfirmationPage({ params }: { params: Promise<{ token: string }> }) {
  await connection();
  const { token } = await params;
  const order = await findConfirmationOrder(db, token);
  if (!order || linkExpired(order.confirmationExpiresAt, new Date())) {
    return <main className="shell dashboard checkout">
      <h1>Bestätigungslink ungültig</h1>
      <section className="panel empty"><p>Dieser Link ist ungültig oder abgelaufen.</p></section>
    </main>;
  }
  if (order.loyaltyExclusion?.reason === "CANCELLED") {
    return <main className="shell dashboard checkout">
      <h1>Bestellung storniert</h1>
      <section className="panel empty"><p>Zu dieser Bestellung steht keine weitere Lieferung aus.</p></section>
    </main>;
  }

  const confirmed = order.status === "CONFIRMED";
  const stock = confirmed ? await getInventory(db, order.positions.map((line) => line.productId)) : [];
  const reservations = new Map(stock.flatMap((product) => [...product.reservations]));
  const hasDeliveries = order.positions.some((line) => line.deliveredQuantity > 0);
  const allergens = order.positions.map(({ product }) => ({
    id: product.id, name: product.name, text: product.allergenInfo, status: product.allergenStatus,
    version: allergenVersion(product.allergenInfo), revision: allergenRevision(product),
  }));

  return (
    <main className="shell dashboard checkout">
      <h1>{confirmed ? `Bestellung #${order.id} bestätigt` : `${salesChannelLabel[order.channel]}-Bestellung bestätigen`}</h1>
      <section className="panel">
        {confirmed && order.paymentDueAt && (
          <p>Bitte bezahle bis zum <time dateTime={order.paymentDueAt.toISOString()}>{date.format(order.paymentDueAt)} Uhr</time>.</p>
        )}
        {!confirmed && order.resellerPaymentDays !== null && <p>Zahlungsziel ab Bestätigung: {order.resellerPaymentDays} Tage.</p>}
        <div className="table-scroll">
          <table className="record-table">
            <thead><tr><th>Produkt</th><th>Stückpreis</th><th>Bestellt</th>{confirmed && <><th>Reserviert</th>{hasDeliveries && <th>Geliefert</th>}<th>Offen</th></>}</tr></thead>
            <tbody>{order.positions.map((line) => (
              <tr key={line.id}>
                <th scope="row">{line.product.name}
                  {confirmed && line.confirmedAllergenInfo && <p className="muted whitespace-normal">{line.confirmedAllergenInfo}</p>}
                </th>
                <td data-label="Stückpreis">{currency.format(line.unitPriceCents / 100)}
                  {line.priceType === "LOYALTY" && <span className="muted block">10 % Treuerabatt</span>}
                </td><td data-label="Bestellt">{line.quantity}</td>
                {confirmed && <><td data-label="Reserviert">{reservations.get(line.id) ?? 0}</td>{hasDeliveries && <td data-label="Geliefert">{line.deliveredQuantity}</td>}<td data-label="Offen">{line.quantity - line.deliveredQuantity - (reservations.get(line.id) ?? 0)}</td></>}
              </tr>
            ))}</tbody>
          </table>
        </div>
        {!confirmed && <ConfirmForm confirm={confirmAction.bind(null, token)} allergens={allergens} />}
      </section>
    </main>
  );
}
