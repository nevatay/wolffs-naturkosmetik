"use client";

import { useActionState, useState } from "react";
import { saveOrder } from "./actions";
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

export function CheckoutForm({ products, requestId }: { products: Product[]; requestId: string }) {
  const [state, action, pending] = useActionState(saveOrder, {});
  const [quantities, setQuantities] = useState<Record<number, string>>({});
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
          <table>
            <thead><tr><th>Produkt</th><th>Stückpreis</th><th>Bestellt</th><th>Reserviert</th>{hasDeliveries && <th>Geliefert</th>}<th>Offen</th></tr></thead>
            <tbody>
              {order.positions.map((line, index) => (
                <tr key={index}>
                  <th scope="row">{line.name}{line.confirmedAllergenInfo && <p className="muted whitespace-normal">{line.confirmedAllergenInfo}</p>}</th>
                  <td>{currency.format(line.unitPriceCents / 100)}</td>
                  <td>{line.quantity}</td>
                  <td>{line.quantity - line.openQuantity - line.deliveredQuantity}</td>
                  {hasDeliveries && <td>{line.deliveredQuantity}</td>}
                  <td>{line.openQuantity}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <a className="checkout-link" href="/bestellen">Neue Bestellung</a>
      </section>
    );
  }

  return (
    <form className="panel" action={action}>
      <input type="hidden" name="requestId" value={value(state, "requestId") || requestId} />
      <fieldset disabled={pending}>
        <h2>Kontaktdaten</h2>
        <div className="fields-row">
          <Field name="name" label="Name" error={state.errors?.name}>
            {(props) => <input {...props} autoComplete="name" maxLength={200} defaultValue={value(state, "name")} />}
          </Field>
          <Field name="email" label="E-Mail-Adresse" error={state.errors?.email}>
            {(props) => <input {...props} type="email" autoComplete="email" maxLength={254} defaultValue={value(state, "email")} />}
          </Field>
        </div>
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
        <button>{pending ? "Bestellung wird gespeichert …" : "Bestellung abschicken"}</button>
      </fieldset>
      <Feedback state={state} />
    </form>
  );
}
