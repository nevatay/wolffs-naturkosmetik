"use client";

import { useActionState, useState, useSyncExternalStore } from "react";
import { Feedback, Field, value } from "../forms";
import { createInstagramAction, manageWebsiteLink, saveAgreementAction, saveCustomerAction } from "./actions";

type Customer = { id: number; name: string; email: string; type: string; contactHandle: string | null; websiteGuest: boolean };
type Product = { id: number; name: string };
const subscribe = () => () => {};
const browserOrigin = () => window.location.origin;
const serverOrigin = () => "";

export function WebsiteLinkForm({ customerId, publicOrigin }: { customerId: number; publicOrigin?: string }) {
  const [state, action, pending] = useActionState(manageWebsiteLink.bind(null, customerId), {});
  const origin = useSyncExternalStore(subscribe, browserOrigin, serverOrigin);
  const link = state.token && `${(publicOrigin || origin).replace(/\/$/, "")}/bestellen/zugang/${state.token}`;
  return (
    <form className="panel mt-5" action={action}>
      <h2>Persönlicher Bestellzugang</h2>
      <p className="muted">Sende den Link über einen bereits verifizierten Kontaktweg. Er gilt 24 Stunden und kann einmal verwendet werden.</p>
      {link && <div className="field mt-3">
        <label htmlFor="website-access-link">Bestellzugang zum Kopieren</label>
        <input id="website-access-link" readOnly value={link} onFocus={(event) => event.currentTarget.select()} />
      </div>}
      <div className="mt-3 flex flex-wrap gap-3">
        <button name="operation" value="issue" disabled={pending}>Bestellzugang erstellen</button>
        <button name="operation" value="revoke" className="secondary-button" disabled={pending}>Offenen Link widerrufen</button>
      </div>
      <Feedback state={state} />
    </form>
  );
}

export function AgreementForm({ customerId }: { customerId: number }) {
  const [state, action, pending] = useActionState(saveAgreementAction, {});
  return (
    <form className="panel" action={action}>
      <h2>Neue Vereinbarung</h2>
      <input type="hidden" name="customerId" value={customerId} />
      <fieldset disabled={pending}>
        <div className="fields-row">
          <Field name="minimumQuantity" label="Mindestbestellmenge (Stück)" error={state.errors?.minimumQuantity}>
            {(props) => <input {...props} type="number" min="1" defaultValue={value(state, "minimumQuantity")} />}
          </Field>
          <Field name="discount" label="Rabatt (%)" error={state.errors?.discount}>
            {(props) => <input {...props} inputMode="decimal" defaultValue={value(state, "discount")} />}
          </Field>
        </div>
        <Field name="paymentDays" label="Zahlungsziel (Tage)" error={state.errors?.paymentDays}>
          {(props) => <input {...props} type="number" min="0" defaultValue={value(state, "paymentDays")} />}
        </Field>
        <div className="fields-row">
          <Field name="validFrom" label="Gültig ab" error={state.errors?.validFrom}>
            {(props) => <input {...props} type="date" defaultValue={value(state, "validFrom")} />}
          </Field>
          <Field name="validThrough" label="Gültig bis einschließlich" required={false} error={state.errors?.validThrough}>
            {(props) => <input {...props} type="date" defaultValue={value(state, "validThrough")} />}
          </Field>
        </div>
        <p className="muted">Ab dem Startdatum ersetzt die neue Vereinbarung die bisherige.</p>
        <button>{pending ? "Wird gespeichert …" : "Vereinbarung speichern"}</button>
      </fieldset>
      <Feedback state={state} />
    </form>
  );
}

export function CustomerForm({ customer }: { customer?: Customer }) {
  const [state, action, pending] = useActionState(saveCustomerAction, {});
  const current = (name: keyof Customer, fallback = "") =>
    state.values ? value(state, name) : String(customer?.[name] ?? fallback);

  return (
    <form className="panel" action={action}>
      <h2>{customer ? "Kundendaten bearbeiten" : "Kundeneintrag anlegen"}</h2>
      <input type="hidden" name="customerId" value={customer?.id ?? ""} />
      <fieldset disabled={pending}>
        <Field name="name" label="Name" error={state.errors?.name}>
          {(props) => <input {...props} maxLength={200} defaultValue={current("name")} />}
        </Field>
        <Field name="email" label="E-Mail-Adresse" error={state.errors?.email}>
          {(props) => <input {...props} type="email" maxLength={254} defaultValue={current("email")} />}
        </Field>
        <Field name="type" label="Kundentyp" error={state.errors?.type}>
          {(props) => <select {...props} defaultValue={current("type", "PRIVATE")}>
            <option value="PRIVATE">Privatkunde</option>
            {!customer?.websiteGuest && <option value="RESELLER">Wiederverkäufer</option>}
          </select>}
        </Field>
        <Field name="contactHandle" label="Instagram-Handle" required={false} error={state.errors?.contactHandle}>
          {(props) => <input {...props} maxLength={31} defaultValue={current("contactHandle")} />}
        </Field>
        <button>{pending ? "Wird gespeichert …" : "Kundendaten speichern"}</button>
      </fieldset>
      <Feedback state={state} />
    </form>
  );
}

export function InstagramForm({ customer, products, loyalty, publicOrigin, requestToken }: {
  customer?: Customer;
  products: (Product & { previewStock: number })[];
  loyalty: boolean;
  publicOrigin?: string;
  requestToken: string;
}) {
  const [state, action, pending] = useActionState(createInstagramAction, {});
  const [instagramToken] = useState(requestToken);
  const [copyStatus, setCopyStatus] = useState("");
  const origin = useSyncExternalStore(subscribe, browserOrigin, serverOrigin);
  if (state.token) {
    const path = `/bestaetigen/${state.token}`;
    const link = `${publicOrigin?.replace(/\/$/, "") || origin}${path}`;
    return (
      <section className="panel">
        <h2>Bestätigungslink erstellt</h2>
        <p>Schicke den Link per Instagram-DM. Er gilt bis {new Intl.DateTimeFormat("de-DE", {
          dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Berlin",
        }).format(new Date(state.expiresAt!))} Uhr.</p>
        <Field name="confirmation-link" label="Bestätigungslink" required={false}>
          {(props) => <input {...props} value={link} readOnly onFocus={(event) => event.target.select()} />}
        </Field>
        <button type="button" onClick={async () => {
          try {
            await navigator.clipboard.writeText(link);
            setCopyStatus("Link kopiert.");
          } catch {
            setCopyStatus("Markiere den Link im Feld und kopiere ihn manuell.");
          }
        }}>Link kopieren</button>
        <p className="muted" role="status">{copyStatus}</p>
        <button type="button" className="mt-2 secondary-button" onClick={() => window.location.reload()}>Weitere Anfrage erfassen</button>
        <a className="checkout-link block" href={path} target="_blank" rel="noreferrer">Bestätigungsseite öffnen</a>
      </section>
    );
  }
  return (
    <form className="panel" action={action}>
      <h2>Instagram-Anfrage erfassen</h2>
      {!customer && <p className="muted">Wähle einen Kundeneintrag aus der Suche.</p>}
      {!products.length && <p className="muted">Lege zuerst ein Produkt unter „Produktion &amp; Bestand“ an.</p>}
      <fieldset disabled={pending || !customer || !products.length}>
        <input type="hidden" name="customerId" value={customer?.id ?? ""} />
        <input type="hidden" name="instagramToken" value={instagramToken} />
        {customer && <p>{customer.name}{loyalty && <span className="badge ml-2">Stammkundin · 10 % Treuerabatt</span>}</p>}
        {state.errors?.customerId && <p className="error" role="alert">{state.errors.customerId}</p>}
        {state.errors?.products && <p className="error" role="alert">{state.errors.products}</p>}
        {products.map(({ id, name, previewStock }) => (
          <div key={id}>
          <Field name={`quantity-${id}`} label={`${name} (Stück)`} required={false} error={state.errors?.[`quantity-${id}`]}>
            {(props) => <input {...props} type="number" min="0" max={2_147_483_647} step="1" defaultValue={value(state, `quantity-${id}`)} />}
          </Field>
          {loyalty && previewStock > 0 && <p className="muted">{previewStock} Stück im Vorabzugang frei</p>}
          </div>
        ))}
        <button>{pending ? "Link wird erstellt …" : "Bestätigungslink erstellen"}</button>
      </fieldset>
      <Feedback state={state} />
    </form>
  );
}
