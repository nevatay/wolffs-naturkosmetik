import { salesChannelLabel } from "@/lib/sales-channel";
import { randomUUID } from "node:crypto";
import { Receipt } from "lucide-react";
import { connection } from "next/server";
import { Suspense } from "react";
import { db } from "@/lib/db";
import { berlinCalendarDate } from "@/lib/inventory";
import { formatEuros, invoiceBalance, invoiceTotal, paymentMethods } from "@/lib/invoices";
import { Header } from "../header";
import { CreateInvoiceForm, PaymentForm } from "./forms";

const date = new Intl.DateTimeFormat("de-DE", { dateStyle: "medium", timeZone: "UTC" });
const timestamp = new Intl.DateTimeFormat("de-DE", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Berlin",
});
export const metadata = { title: "Rechnungen", robots: { index: false, follow: false } };

export default function InvoicesPage() {
  return (
    <>
      <Header active="invoice" />
      <main className="shell dashboard">
        <h1>Rechnungen</h1>
        <Suspense fallback={<p className="panel muted" role="status">Rechnungen werden geladen …</p>}>
          <InvoiceList />
        </Suspense>
      </main>
    </>
  );
}

async function InvoiceList() {
  await connection();
  const now = new Date();
  const today = berlinCalendarDate(now).toISOString().slice(0, 10);
  const orders = await db.order.findMany({
    where: { status: "CONFIRMED", confirmedAt: { not: null } },
    orderBy: [{ orderedAt: "desc" }, { id: "desc" }],
    select: {
      id: true, channel: true, paymentDueAt: true, orderedAt: true,
      customer: { select: { name: true } },
      positions: { select: { quantity: true, unitPriceCents: true } },
      loyaltyExclusion: { select: { reason: true } },
      invoice: { include: { payments: { orderBy: [{ receivedOn: "desc" }, { id: "desc" }] } } },
    },
  });

  return (
    <>
      {orders.length === 0 && (
        <section className="panel empty">
          <Receipt size={29} aria-hidden="true" />
          <p>Es gibt noch keine bestätigten Bestellungen.</p>
          <p className="muted">Sobald eine Bestellung bestätigt ist, kannst du hier eine Rechnung erstellen.</p>
        </section>
      )}
      {orders.map((order) => {
        const { invoice } = order;
        const cancelled = order.loyaltyExclusion?.reason === "CANCELLED";
        const paid = invoice?.payments.reduce((sum, payment) => sum + payment.amountCents, BigInt(0)) ?? BigInt(0);
        const balance = invoice && invoiceBalance(invoice, paid, now);
        const due = invoice?.dueAt ?? order.paymentDueAt;
        const heading = invoice ? `Rechnung #${invoice.id}` : `Bestellung #${order.id}`;
        return (
          <article key={order.id} className="panel stock" aria-labelledby={`invoice-order-${order.id}`}>
            <div className="stock-heading">
              <div>
                <h2 id={`invoice-order-${order.id}`}>{heading} · {order.customer.name}</h2>
                <p className="muted tabular-nums">
                  {invoice ? `Bestellung #${order.id} · ` : ""}
                  {salesChannelLabel[order.channel]} · {timestamp.format(order.orderedAt)}
                </p>
              </div>
              {(balance || cancelled) && (
                <div className="flex flex-wrap gap-2 self-start">
                  {cancelled && <span className="badge overdue-badge">Bestellung storniert</span>}
                  {balance && <span className={balance.status === "bezahlt" ? "badge delivered-badge" : "badge"}>{balance.status}</span>}
                  {balance?.overdue && <span className="badge overdue-badge">überfällig</span>}
                </div>
              )}
            </div>
            {(!cancelled || invoice) && <dl className="mt-4 flex flex-wrap gap-x-8 gap-y-3 tabular-nums">
              {invoice && <div><dt className="muted">Erstellt am</dt><dd>{timestamp.format(invoice.issuedAt)}</dd></div>}
              <div><dt className="muted">Gesamtbetrag</dt><dd>{formatEuros(invoice?.totalCents ?? invoiceTotal(order.positions))}</dd></div>
              {due && <div><dt className="muted">Fällig am</dt><dd>{(invoice?.dueByDay ? date : timestamp).format(due)}</dd></div>}
              {balance && <div><dt className="muted">Offener Betrag</dt><dd className="font-semibold">{formatEuros(balance.remainingCents)}</dd></div>}
            </dl>}
            {invoice && balance ? (
              <>
                {invoice.payments.length > 0 && (
                  <section className="mt-5" aria-labelledby={`payments-${invoice.id}`}>
                    <h3 id={`payments-${invoice.id}`}>Zahlungseingänge</h3>
                    <div className="table-scroll">
                      <table className="payments">
                        <thead><tr><th>Eingangsdatum</th><th>Zahlungsart</th><th>Betrag</th></tr></thead>
                        <tbody>{invoice.payments.map((payment) => (
                          <tr key={payment.id}>
                            <td>{date.format(payment.receivedOn)}</td>
                            <td>{paymentMethods[payment.method]}</td>
                            <td>{formatEuros(payment.amountCents)}</td>
                          </tr>
                        ))}</tbody>
                      </table>
                    </div>
                  </section>
                )}
                {balance.remainingCents > BigInt(0) && (
                  <PaymentForm invoiceId={invoice.id} requestId={randomUUID()} today={today} methods={paymentMethods} cancelled={cancelled} />
                )}
              </>
            ) : cancelled ? <p className="muted mt-3">Für diese Bestellung ist die Rechnungserstellung gesperrt.</p>
              : <CreateInvoiceForm orderId={order.id} needsDueDate={!due} />}
          </article>
        );
      })}
    </>
  );
}
