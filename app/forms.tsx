"use client";

import { useActionState, useRef } from "react";
import type { ReactNode } from "react";
import { ChevronDown, PackagePlus, Plus } from "lucide-react";
import { saveBatch, saveProduct, saveProductChanges } from "./actions";
import { integer, type FormState } from "@/lib/inventory";

export function Field({ name, id = name, label, error, required = true, children }: {
  name: string;
  id?: string;
  label: string;
  error?: string;
  required?: boolean;
  children: (props: { id: string; name: string; required: boolean; "aria-invalid": boolean; "aria-describedby"?: string }) => ReactNode;
}) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}{required && <span aria-hidden="true"> *</span>}</label>
      {children({ id, name, required, "aria-invalid": Boolean(error), "aria-describedby": error ? id + "-error" : undefined })}
      {error && <p className="error" id={id + "-error"} role="alert">{error}</p>}
    </div>
  );
}

export function value(state: FormState, key: string) {
  const entry = state.values?.[key];
  return typeof entry === "string" ? entry : "";
}

export function Feedback({ state }: { state: FormState }) {
  return (
    <>
      {state.errors?.form && <p className="error" role="alert">{state.errors.form}</p>}
      {state.message && <p className="success" role="status">{state.message}</p>}
    </>
  );
}

const quantity = new Intl.NumberFormat("de-DE");

export function ProductForm({ product, minimumStockHistory }: {
  product?: {
    id: number; name: string; priceCents: number; minimumStock: number; allergenInfo: string; allergenStatus: string;
  };
  minimumStockHistory?: {
    period: string; historyDays: number; coverageDays: number; suggestion?: { ordered: number; suggested: number };
  };
}) {
  const [state, action, pending] = useActionState(product ? saveProductChanges : saveProduct, {});
  const minimumStockInput = useRef<HTMLInputElement>(null);
  const suggestion = minimumStockHistory?.suggestion;
  const prefix = product ? `edit-product-${product.id}` : "new-product";
  const current = (name: string, initial = "") => state.values ? value(state, name) : initial;
  return (
    <form className={product ? "mt-4" : "panel"} action={action} aria-label={product ? `${product.name} bearbeiten` : undefined}
      aria-labelledby={product ? undefined : "product-heading"}>
      {product ? <input type="hidden" name="productId" value={product.id} />
        : <h2 id="product-heading"><Plus size={21} aria-hidden="true" /> Produkt anlegen</h2>}
      <Field name="name" id={`${prefix}-name`} label="Produktname" error={state.errors?.name}>
        {(props) => <input {...props} defaultValue={current("name", product?.name)} />}
      </Field>
      <div className="fields-row">
        <Field name="price" id={`${prefix}-price`} label="Verkaufspreis (€)" error={state.errors?.price}>
          {(props) => <input {...props} inputMode="decimal" defaultValue={current("price", product ? (product.priceCents / 100).toFixed(2).replace(".", ",") : "")} />}
        </Field>
        <Field name="minimumStock" id={`${prefix}-minimum`} label="Mindestbestand" error={state.errors?.minimumStock}>
          {(props) => <input {...props} type="number" ref={minimumStockInput} min="0" step="1" defaultValue={current("minimumStock", product?.minimumStock.toString())} />}
        </Field>
      </div>
      {minimumStockHistory && <div className="checkout-product">
        {suggestion ? <>
          <p><strong>Vorschlag für den Mindestbestand: {quantity.format(suggestion.suggested)} Stück</strong></p>
          <p className="muted tabular-nums">
            {quantity.format(suggestion.ordered)} verbindlich bestellte Stück in {minimumStockHistory.historyDays} Tagen
            ({minimumStockHistory.period}). Der Vorschlag deckt {minimumStockHistory.coverageDays} Tage
            durchschnittlichen Bedarf ab und ist auf ganze Stück aufgerundet.
          </p>
          {integer(String(suggestion.suggested)) !== undefined ? (
            <button type="button" className="mt-2" disabled={pending} onClick={() => {
              const input = minimumStockInput.current;
              if (!input) return;
              input.value = String(suggestion.suggested);
              input.focus();
            }}>Vorschlag übernehmen</button>
          ) : <p className="muted">Der Vorschlag liegt über dem speicherbaren Höchstwert. Trage einen kleineren Mindestbestand ein.</p>}
        </> : <p className="muted">
          Keine anrechenbaren Bestellungen in den letzten {minimumStockHistory.historyDays} Tagen
          ({minimumStockHistory.period}). Du kannst den Mindestbestand manuell festlegen.
        </p>}
      </div>}
      <Field name="allergenStatus" id={`${prefix}-status`} label="Prüfstatus der Allergenangaben" error={state.errors?.allergenStatus}>
        {(props) => <select {...props} defaultValue={current("allergenStatus", product?.allergenStatus ?? "UNREVIEWED")}>
          <option value="UNREVIEWED">Ungeprüft</option>
          <option value="NONE">Geprüft – keine relevanten Allergene</option>
          <option value="NOTICE">Geprüft – mit Allergenhinweis</option>
        </select>}
      </Field>
      <Field name="allergenInfo" id={`${prefix}-info`} label="Allergen-Information" required={false} error={state.errors?.allergenInfo}>
        {(props) => <textarea {...props} rows={2} defaultValue={current("allergenInfo", product?.allergenInfo)} />}
      </Field>
      {product && <>
        <label className="checkout-checkbox">
          <input type="checkbox" name="confirmAllergenRemoval" value="yes"
            aria-invalid={Boolean(state.errors?.confirmAllergenRemoval)}
            aria-describedby={state.errors?.confirmAllergenRemoval ? `${prefix}-removal-error` : undefined} />
          Ich bestätige das vollständige Entfernen des bisherigen Allergenhinweises.
        </label>
        {state.errors?.confirmAllergenRemoval && <p id={`${prefix}-removal-error`} className="error" role="alert">{state.errors.confirmAllergenRemoval}</p>}
      </>}
      <button disabled={pending}>{pending ? "Wird gespeichert …" : product ? "Änderungen speichern" : "Produkt speichern"}</button>
      <Feedback state={state} />
    </form>
  );
}

export function BatchForm({ products }: { products: { id: number; name: string }[] }) {
  const [state, action, pending] = useActionState(saveBatch, {});
  return (
    <form className="panel" action={action} aria-labelledby="batch-heading">
      <h2 id="batch-heading"><PackagePlus size={21} aria-hidden="true" /> Charge einbuchen</h2>
      {!products.length && <p className="muted">Lege zuerst ein Produkt an, um eine Charge einzubuchen.</p>}
      <fieldset disabled={pending || !products.length}>
        <Field name="productId" label="Produkt" error={state.errors?.productId}>
          {(props) => (
            <div className="select-wrap">
              <select {...props} defaultValue={value(state, "productId")}>
                <option value="">Produkt wählen</option>
                {products.map((product) => <option key={product.id} value={product.id}>{product.name}</option>)}
              </select>
              <ChevronDown size={16} aria-hidden="true" />
            </div>
          )}
        </Field>
        <Field name="producedQuantity" label="Produzierte Menge (Stück)" error={state.errors?.producedQuantity}>
          {(props) => <input {...props} type="number" min="1" step="1" defaultValue={value(state, "producedQuantity")} />}
        </Field>
        <div className="fields-row dates">
          <Field name="manufacturedOn" label="Herstellungsdatum" error={state.errors?.manufacturedOn}>
            {(props) => <input {...props} type="date" defaultValue={value(state, "manufacturedOn")} />}
          </Field>
          <Field name="bestBefore" label="Mindesthaltbarkeit" error={state.errors?.bestBefore}>
            {(props) => <input {...props} type="date" defaultValue={value(state, "bestBefore")} />}
          </Field>
        </div>
        <Field name="previewStartsAt" label="Beginn des Vorabzugangs (Berliner Ortszeit)" required={false} error={state.errors?.previewStartsAt}>
          {(props) => <input {...props} type="datetime-local" defaultValue={value(state, "previewStartsAt")} />}
        </Field>
        <p className="muted">Leer lassen für sofortigen Verkauf an alle. Mit Vorabzugang erfolgt die allgemeine Freigabe 24 Stunden später.</p>
        <button>{pending ? "Wird eingebucht …" : "Charge einbuchen"}</button>
      </fieldset>
      <Feedback state={state} />
    </form>
  );
}
