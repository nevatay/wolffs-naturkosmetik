"use client";

import { useActionState, useState } from "react";
import { saveOrder } from "./actions";
import { formatEuros } from "@/lib/invoices";
import { Feedback, Field, value } from "../forms";

type Product = {
  id: number;
  name: string;
  priceCents: number;
  allergenInfo: string;
  allergenStatus: string;
  allergenVersion: string;
  offerRevision: string;
};

const currency = new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" });
const date = new Intl.DateTimeFormat("de-DE", {
  dateStyle: "long", timeStyle: "short", timeZone: "Europe/Berlin",
});

export function CheckoutForm({ products, requestId, identified }: { products: Product[]; requestId: string; identified: boolean }) {
  const [state, action, pending] = useActionState(saveOrder, {});
  const [quantities, setQuantities] = useState<Record<number, string>>({});
  const [editingQuote, setEditingQuote] = useState<string>();
  const order = state.order;

  if (order) {
    const hasDeliveries = order.positions.some((line) => line.deliveredQuantity > 0);
    return (
      <section className="panel" aria-labelledby="order-confirmed">
        <div role="status">
          <h2 id="order-confirmed">Bestellung #{order.id} bestätigt</h2>
          {order.paymentDueAt && (
            <p>Bitte bezahle bis zum <time dateTime={order.paymentDueAt}>{date.format(new Date(order.paymentDueAt))} Uhr</time>.</p>
          )}
        </div>
        <div className="table-scroll">
          <table className="record-table">
            <thead><tr><th>Produkt</th><th>Stückpreis</th><th>Bestellt</th><th>Reserviert</th>{hasDeliveries && <th>Geliefert</th>}<th>Offen</th></tr></thead>
            <tbody>
              {order.positions.map((line, index) => (
                <tr key={index}>
                  <th scope="row">{line.name}{line.confirmedAllergenInfo && <p className="muted whitespace-normal">{line.confirmedAllergenInfo}</p>}</th>
                  <td data-label="Stückpreis">{currency.format(line.unitPriceCents / 100)}</td>
                  <td data-label="Bestellt">{line.quantity}</td>
                  <td data-label="Reserviert">{line.quantity - line.openQuantity - line.deliveredQuantity}</td>
                  {hasDeliveries && <td data-label="Geliefert">{line.deliveredQuantity}</td>}
                  <td data-label="Offen">{line.openQuantity}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <a className="checkout-link" href="/bestellen">Neue Bestellung</a>
      </section>
    );
  }

  const preview = state.preview;
  if (preview && preview.id !== editingQuote) {
    const format = (cents: number) => currency.format(cents / 100);
    const percent = new Intl.NumberFormat("de-DE", { style: "percent", maximumFractionDigits: 2 });
    const payment = preview.paymentHours === 48 ? "48 Stunden"
      : `${preview.paymentHours / 24} ${preview.paymentHours === 24 ? "Tag" : "Tage"}`;
    return (
      <form className="panel" action={action} aria-labelledby="checkout-preview">
        <h2 id="checkout-preview">Bestellübersicht</h2>
        <Feedback state={state} />
        <input type="hidden" name="step" value="submit" />
        <input type="hidden" name="quoteId" value={preview.id} />
        {Object.entries(state.values ?? {}).map(([key, entry]) =>
          typeof entry === "string" && <input key={key} type="hidden" name={key} value={entry} />)}
        <ul className="mt-4">
          {preview.lines.map((line) => <li className="checkout-product tabular-nums" key={line.productId}>
            <h3>{line.name} · {line.quantity} Stück</h3>
            <p><strong>{format(line.unitPriceCents)} pro Stück</strong> · regulär {format(line.regularCents)}</p>
            <p className="muted">{line.priceType === "LOYALTY" ? "Treuerabatt" : "Rabatt"} {percent.format(line.discountBps / 10_000)}</p>
            <p>Voraussichtlich reservierbar: {line.quantity - line.openQuantity} · Offen: {line.openQuantity}</p>
            {line.previewQuantity > 0 && <p className="muted">Davon {line.previewQuantity} Stück im Vorabzugang</p>}
            {line.allergenInfo && <p className="allergens">Bestätigter Allergenhinweis: {line.allergenInfo}</p>}
          </li>)}
        </ul>
        <p className="mt-3 tabular-nums"><strong>Gesamt {formatEuros(BigInt(preview.totalCents))}</strong></p>
        <p className="mt-2">{preview.paymentHours === 0 ? "Zahlung sofort bei verbindlicher Bestellung."
          : `Zahlungsfrist: ${payment} ab verbindlicher Bestellung.`}</p>
        <div className="mt-4 flex flex-wrap gap-3">
          <button type="button" className="secondary-button" disabled={pending} onClick={() => setEditingQuote(preview.id)}>Bestellung bearbeiten</button>
          <button disabled={pending}>{pending ? "Bestellung wird gespeichert …" : "Bestellung abschicken"}</button>
        </div>
      </form>
    );
  }

  return (
    <form className="panel" action={action}>
      <input type="hidden" name="requestId" value={value(state, "requestId") || requestId} />
      {identified && <input type="hidden" name="identified" value="yes" />}
      <fieldset disabled={pending}>
        {!identified && <><h2>Kontaktdaten</h2>
        <div className="fields-row">
          <Field name="name" label="Name" error={state.errors?.name}>
            {(props) => <input {...props} autoComplete="name" maxLength={200} defaultValue={value(state, "name")} />}
          </Field>
          <Field name="email" label="E-Mail-Adresse" error={state.errors?.email}>
            {(props) => <input {...props} type="email" autoComplete="email" maxLength={254} defaultValue={value(state, "email")} />}
          </Field>
        </div></>}
        <h2>Produkte</h2>
        {state.errors?.products && <p className="error" role="alert">{state.errors.products}</p>}
        {products.map((product) => {
          const quantityKey = `quantity-${product.id}`;
          const allergenKey = `allergen-${product.id}`;
          const selectedQuantity = quantities[product.id] ?? value(state, quantityKey);
          const needsConfirmation = Number(selectedQuantity) > 0;
          return (
            <div className="checkout-product" key={product.id}>
              <input type="hidden" name={`offer-${product.id}`} value={product.offerRevision} />
              <div className="stock-heading">
                <div>
                  <h3>{product.name}</h3>
                  <p className="muted">Regulär {currency.format(product.priceCents / 100)} pro Stück</p>
                </div>
                <Field name={quantityKey} label="Stückzahl" required={false} error={state.errors?.[quantityKey]}>
                  {(props) => (
                    <input {...props} type="number" min="0" max={2_147_483_647} step="1" placeholder="0"
                      value={selectedQuantity}
                      onChange={(event) => setQuantities({ ...quantities, [product.id]: event.target.value })} />
                  )}
                </Field>
              </div>
              {product.allergenStatus === "NOTICE" ? (
                <div className="allergens">
                  <p id={`${allergenKey}-info`}><strong>Allergen-Information</strong> {product.allergenInfo}</p>
                  <label className="checkout-checkbox" key={product.allergenVersion}>
                    <input type="checkbox" name={allergenKey} value={product.allergenVersion} required={needsConfirmation}
                      defaultChecked={value(state, allergenKey) === product.allergenVersion}
                      aria-invalid={Boolean(state.errors?.[allergenKey])}
                      aria-describedby={`${allergenKey}-info${state.errors?.[allergenKey] ? ` ${allergenKey}-error` : ""}`} />
                    Ich bestätige diesen Allergenhinweis.{needsConfirmation && " *"}
                  </label>
                </div>
              ) : <p className="muted">
                {product.allergenStatus === "NONE" ? "Geprüft – keine relevanten Allergene" : "Allergenangaben ungeprüft. Derzeit nicht bestellbar."}
              </p>}
              {state.errors?.[allergenKey] && <p className="error" id={`${allergenKey}-error`} role="alert">{state.errors[allergenKey]}</p>}
            </div>
          );
        })}
        <button>{pending ? "Bestellung wird geprüft …" : "Bestellung prüfen"}</button>
      </fieldset>
      <Feedback state={state} />
    </form>
  );
}
