"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { clearancePrice, discountBasisPoints } from "@/lib/reseller";
import { OfferDraft } from "./offer-draft";
import { saveSale } from "./actions";

const currency = new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" });
const date = new Intl.DateTimeFormat("de-DE", { dateStyle: "medium", timeZone: "UTC" });

const purchaseDate = new Intl.DateTimeFormat("de-DE", { dateStyle: "medium", timeZone: "Europe/Berlin" });

export function ClearanceForm({
  requestId, customers, batchId, bestBefore, available, product, suggestedDiscount, recommendations, canOffer,
}: {
  requestId: string;
  customers: { id: number; name: string; email: string }[];
  batchId: number;
  bestBefore: string;
  available: number;
  suggestedDiscount?: number;
  recommendations: { id: number; name: string; recent: string; loyal: boolean }[];
  canOffer: boolean;
  product: { id: number; name: string; priceCents: number; allergenInfo: string;
    allergenStatus: string; offer: string; allergenVersion: string };
}) {
  const [state, action, pending] = useActionState(saveSale, {});
  const [bookingKey] = useState(requestId);
  const [discount, setDiscount] = useState(suggestedDiscount?.toString() ?? "");
  const [customerId, setCustomerId] = useState("");
  const recommendation = recommendations.find(({ id }) => String(id) === customerId);
  const quantity = `quantity-${product.id}`;
  const allergen = `allergen-${product.id}`;
  const basisPoints = discountBasisPoints(discount.trim());
  const specialPrice = basisPoints === undefined ? undefined : clearancePrice(product.priceCents, basisPoints);
  const formattedDate = date.format(new Date(bestBefore));
  const error = (name: string) => state.errors?.[name] && <p className="error" role="alert">{state.errors[name]}</p>;

  const line = state.lines?.[0];
  if (state.orderId && line) return <section className="panel">
    <h2>Restpostenverkauf #{state.orderId} gebucht</h2>
    <p>{line.delivered} Stück {line.name} aus Charge #{batchId} · {currency.format(line.unitPriceCents / 100)} pro Stück</p>
    <div className="mt-4 flex flex-wrap gap-4">
      <a className="checkout-link" href={`/auslieferung#order-${state.orderId}`}>Zur Auslieferung</a>
      <a className="checkout-link" href={`/rechnungen#invoice-order-${state.orderId}`}>Zu den Rechnungen</a>
    </div>
  </section>;

  return <div className="grid gap-5">
    {canOffer && <section className="panel" aria-labelledby="offer-heading">
      <h2 id="offer-heading">Individuelles Angebot vorbereiten</h2>
      {recommendations.length ? <>
        <div className="field">
          <label htmlFor="offer-customer">Empfohlene Kundin</label>
          <select id="offer-customer" value={recommendation ? customerId : ""} onChange={(event) => setCustomerId(event.target.value)}>
            <option value="">Bitte auswählen</option>
            {recommendations.map((entry) => <option key={entry.id} value={entry.id}>
              {entry.name}{entry.loyal ? " · Stammkundin" : ""} · Kauf am {purchaseDate.format(new Date(entry.recent))}
            </option>)}
          </select>
        </div>
        {recommendation && <>
          <p>Letzter abgeschlossener Kauf von {product.name} am {purchaseDate.format(new Date(recommendation.recent))}.
            {" "}{recommendation.loyal && <span className="badge">Aktive Stammkundin</span>}</p>
          <Link prefetch={false} className="checkout-link" href={`/instagram?customer=${recommendation.id}#order-history-heading`}>Bestellhistorie öffnen</Link>
          <div className="field">
            <label htmlFor="offer-discount">Angebotsrabatt in Prozent</label>
            <input id="offer-discount" inputMode="decimal" value={discount} onChange={(event) => setDiscount(event.target.value)} />
          </div>
          {specialPrice === undefined
            ? <p className="muted">Der Sonderpreis muss mindestens einen Cent betragen und unter dem regulären Preis liegen.</p>
            : <OfferDraft key={`${recommendation.id}-${specialPrice}`} message={
              `Hallo ${recommendation.name}, ich habe noch ${product.name} mit Mindesthaltbarkeitsdatum ${formattedDate} und kann es dir für ${currency.format(specialPrice / 100)} pro Stück anbieten, solange der Vorrat reicht. Wenn du Interesse hast, melde dich gern bei mir. Viele Grüße, Nina`
            } />}
          <p className="mt-4"><a className="checkout-link" href="#clearance-booking">Zum vorausgefüllten Restpostenverkauf</a></p>
        </>}
      </> : <p className="muted">In den letzten 365 Tagen hat keine Privatkundin dieses Produkt in einer vollständig bezahlten und gelieferten Bestellung gekauft.</p>}
    </section>}
    <form className="panel" id="clearance-booking" action={action} key={JSON.stringify(state.values)}>
      <h2>{product.name} · Charge #{batchId}</h2>
      <p className="muted tabular-nums">MHD {formattedDate} · {available} Stück frei · Regulär {currency.format(product.priceCents / 100)} pro Stück</p>
      {error("form")}
      {error("products")}
      {available === 0 && <p className="muted">Aus dieser Charge sind aktuell keine Restposten verkäuflich.</p>}
      {!customers.length && <p className="muted">Lege für den Verkauf einen privaten Kundeneintrag an.</p>}
      <input type="hidden" name="channel" value="CLEARANCE" />
      <input type="hidden" name="requestId" value={bookingKey} />
      <input type="hidden" name="batchId" value={batchId} />
      <input type="hidden" name={`offer-${product.id}`} value={product.offer} />
      <div className="field">
        <label htmlFor="clearance-customer">Privater Kundeneintrag *</label>
        <select id="clearance-customer" name="customerId" required value={customerId} onChange={(event) => setCustomerId(event.target.value)}>
          <option value="">Bitte auswählen</option>
          {customers.map((customer) => <option key={customer.id} value={customer.id}>{customer.name} · {customer.email}</option>)}
        </select>
        {error("customerId")}
      </div>
      <div className="fields-row">
        <div className="field">
          <label htmlFor="clearance-quantity">Übergebene Stückzahl *</label>
          <input id="clearance-quantity" name={quantity} type="number" min="1" step="1" required
            defaultValue={String(state.values?.[quantity] ?? "")} />
          {error(quantity)}
        </div>
        <div className="field">
          <label htmlFor="clearance-discount">Rabatt in Prozent *</label>
          <input id="clearance-discount" name="discount" inputMode="decimal" required
            value={discount} onChange={(event) => setDiscount(event.target.value)} />
          {error("discount")}
        </div>
      </div>
      <p className="tabular-nums" aria-live="polite">
        Sonderpreis pro Stück {specialPrice === undefined ? "–" : currency.format(specialPrice / 100)}
      </p>
      <label className="flex items-start gap-2 my-3">
        <input type="checkbox" name="confirmMhd" value={bestBefore} required />
        <span>Die Kundin kennt das Mindesthaltbarkeitsdatum {formattedDate}.</span>
      </label>
      {error("confirmMhd")}
      {product.allergenStatus === "UNREVIEWED" && <p className="muted">Allergenangaben noch ungeprüft.</p>}
      {product.allergenStatus === "NOTICE" && <label className="flex items-start gap-2 my-3">
        <input type="checkbox" name={allergen} value={product.allergenVersion} required
          defaultChecked={state.values?.[allergen] === product.allergenVersion} />
        <span>Die Kundin hat diesen Hinweis bestätigt. <span className="block whitespace-pre-wrap">{product.allergenInfo}</span></span>
      </label>}
      {error(allergen)}
      <button disabled={pending || available === 0 || !customers.length || product.allergenStatus === "UNREVIEWED"}>
        {pending ? "Wird gespeichert …" : "Restpostenverkauf buchen"}
      </button>
    </form>
  </div>;
}
