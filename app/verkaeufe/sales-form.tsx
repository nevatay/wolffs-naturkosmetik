"use client";

import { useActionState, useState } from "react";
import { saveSale } from "./actions";

const date = new Intl.DateTimeFormat("de-DE", { dateStyle: "long", timeStyle: "short", timeZone: "Europe/Berlin" });
const currency = new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" });

type Product = {
  id: number; name: string; availableStock: number; previewStock: number; loyaltyPrice: number; allergenInfo: string;
  allergenStatus: string; offer: string; allergenVersion: string;
};

export function SalesForm({ customers, products, requestId, emailToken, publicOrigin }: {
  customers: { id: number; name: string; email: string; type: string; loyalty: boolean }[];
  products: Product[];
  requestId: string;
  emailToken: string;
  publicOrigin?: string;
}) {
  const [state, action, pending] = useActionState(saveSale, {});
  const [channel, setChannel] = useState("EMAIL");
  const [selectedId, setSelectedId] = useState("");
  const loyalty = customers.some((customer) => String(customer.id) === selectedId && customer.loyalty);
  const [copyStatus, setCopyStatus] = useState("");
  // Keep the original keys through server refreshes and repeated submissions.
  const [keys] = useState({ requestId, emailToken });
  const errors = state.errors ?? {};
  const value = (name: string) => String(state.values?.[name] ?? "");
  const error = (name: string) => errors[name] && <p className="error" role="alert">{errors[name]}</p>;

  if (state.token && state.expiresAt) {
    const path = `/bestaetigen/${state.token}`;
    const link = `${publicOrigin?.replace(/\/$/, "") || (typeof window !== "undefined" ? window.location.origin : "")}${path}`;
    return <section className="panel">
      <h2>E-Mail-Anfrage erfasst</h2>
      <p>Kopiere den Link in deine E-Mail. Er gilt bis {date.format(new Date(state.expiresAt))} Uhr.</p>
      <div className="field">
        <label htmlFor="email-confirmation-link">Bestätigungslink</label>
        <input id="email-confirmation-link" readOnly value={link} onFocus={(event) => event.currentTarget.select()} />
      </div>
      <button type="button" onClick={async () => {
        try {
          await navigator.clipboard.writeText(link);
          setCopyStatus("Link kopiert.");
        } catch {
          setCopyStatus("Markiere den Link im Feld und kopiere ihn manuell.");
        }
      }}>Link kopieren</button>
      <p className="muted" role="status">{copyStatus}</p>
      <a className="checkout-link" href="/verkaeufe">Weitere Bestellung erfassen</a>
    </section>;
  }

  if (state.orderId && state.lines) return <section className="panel">
    <h2>Messeverkauf #{state.orderId} gebucht</h2>
    <ul className="space-y-3">
      {state.lines.map((line) => <li key={line.productId}>
        <strong>{line.name}</strong> · {currency.format(line.unitPriceCents / 100)} pro Stück
        <p className="muted tabular-nums">{line.delivered} übergeben · {line.reserved} reserviert · {line.open} offen</p>
      </li>)}
    </ul>
    <div className="mt-4 flex flex-wrap gap-4">
      <a className="checkout-link" href="/rechnungen">Zu den Rechnungen</a>
      <a className="checkout-link" href="/verkaeufe">Weiteren Verkauf erfassen</a>
    </div>
  </section>;

  const fair = channel === "FAIR";
  return <form className="panel" action={action} key={state.values ? JSON.stringify(state.values) : "initial"}>
    <h2>Bestellung erfassen</h2>
    <input type="hidden" name="requestId" value={keys.requestId} />
    <input type="hidden" name="emailToken" value={keys.emailToken} />
    <div className="fields-row">
      <div className="field">
        <label htmlFor="sales-channel">Verkaufskanal *</label>
        <select id="sales-channel" name="channel" value={channel} onChange={(event) => setChannel(event.target.value)} disabled={pending}>
          <option value="EMAIL">E-Mail</option><option value="FAIR">Messe</option>
        </select>
      </div>
      <div className="field">
        <label htmlFor="sales-customer">Kundeneintrag *</label>
        <select id="sales-customer" name="customerId" required value={selectedId} onChange={(event) => setSelectedId(event.target.value)}>
          <option value="">Bitte auswählen</option>
          {customers.map((customer) => <option key={customer.id} value={customer.id}>
            {customer.name} · {customer.email}{customer.type === "RESELLER" ? " · Wiederverkäufer" : customer.loyalty ? " · Stammkundin" : ""}
          </option>)}
        </select>
        {error("customerId")}
      </div>
    </div>
    {fair && <input type="hidden" name="loyaltyOffer" value={loyalty ? "yes" : "no"} />}
    <p className="muted">{fair
      ? "Trage unter „Bestellt“ die übergebene Stückzahl und alle verbindlich nachbestellten Stücke ein. Buche die Übergabe direkt am Stand."
      : "Die Kundin erhält einen Link, den du per E-Mail verschickst."}</p>
    {!customers.length && <p className="muted">Lege zuerst einen Kundeneintrag an.</p>}
    {!products.length && <p className="muted">Lege zuerst ein Produkt unter „Produktion &amp; Bestand“ an.</p>}
    {error("form")}
    {error("products")}
    {products.map((product) => {
      const quantity = `quantity-${product.id}`;
      const handedOver = `handed-over-${product.id}`;
      const allergen = `allergen-${product.id}`;
      return <fieldset key={product.id} className="checkout-product">
        <legend>{product.name}</legend>
        {loyalty && <p className="muted tabular-nums">
          {currency.format(product.loyaltyPrice / 100)} pro Stück mit 10 % Treuerabatt
        </p>}
        {(fair || loyalty) && <p className="muted tabular-nums">
          {product.availableStock + (loyalty ? product.previewStock : 0)} Stück frei verfügbar
          {loyalty && product.previewStock > 0 && ` · davon ${product.previewStock} im Vorabzugang`}
        </p>}
        <div className="fields-row">
          <div className="field">
            <label htmlFor={quantity}>Bestellt</label>
            <input id={quantity} name={quantity} type="number" min="0" step="1" defaultValue={value(quantity)} />
            {error(quantity)}
          </div>
          {fair && <div className="field">
            <label htmlFor={handedOver}>Übergeben</label>
            <input id={handedOver} name={handedOver} type="number" min="0" step="1" defaultValue={value(handedOver)} />
            {error(handedOver)}
          </div>}
        </div>
        {fair && <>
          <input type="hidden" name={`offer-${product.id}`} value={product.offer} />
          {product.allergenStatus === "UNREVIEWED" && <p className="muted">Allergenangaben noch ungeprüft.</p>}
          {product.allergenStatus === "NOTICE" && <label className="flex items-start gap-2">
            <input type="checkbox" name={allergen} value={product.allergenVersion}
              defaultChecked={value(allergen) === product.allergenVersion} />
            <span>Die Kundin hat diesen Hinweis bestätigt. <span className="block whitespace-pre-wrap">{product.allergenInfo}</span></span>
          </label>}
          {error(allergen)}
        </>}
      </fieldset>;
    })}
    <button disabled={pending || !products.length || !customers.length}>
      {pending ? "Wird gespeichert …" : fair ? "Messeverkauf buchen" : "Bestätigungslink erstellen"}
    </button>
  </form>;
}
