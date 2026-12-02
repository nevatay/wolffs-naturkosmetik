"use client";

import { useActionState } from "react";
import type { ReactNode } from "react";
import { ChevronDown, PackagePlus, Plus } from "lucide-react";
import { saveBatch, saveProduct } from "./actions";
import type { FormState } from "@/lib/inventory";

export function Field({ name, label, error, required = true, children }: {
  name: string;
  label: string;
  error?: string;
  required?: boolean;
  children: (props: { id: string; name: string; required: boolean; "aria-invalid": boolean; "aria-describedby"?: string }) => ReactNode;
}) {
  return (
    <div className="field">
      <label htmlFor={name}>{label}{required && <span aria-hidden="true"> *</span>}</label>
      {children({ id: name, name, required, "aria-invalid": Boolean(error), "aria-describedby": error ? name + "-error" : undefined })}
      {error && <p className="error" id={name + "-error"} role="alert">{error}</p>}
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

export function ProductForm() {
  const [state, action, pending] = useActionState(saveProduct, {});
  return (
    <form className="panel" action={action} aria-labelledby="product-heading">
      <h2 id="product-heading"><Plus size={21} aria-hidden="true" /> Produkt anlegen</h2>
      <Field name="name" label="Produktname" error={state.errors?.name}>
        {(props) => <input {...props} defaultValue={value(state, "name")} />}
      </Field>
      <div className="fields-row">
        <Field name="price" label="Verkaufspreis (€)" error={state.errors?.price}>
          {(props) => <input {...props} inputMode="decimal" defaultValue={value(state, "price")} />}
        </Field>
        <Field name="minimumStock" label="Mindestbestand" error={state.errors?.minimumStock}>
          {(props) => <input {...props} type="number" min="0" step="1" defaultValue={value(state, "minimumStock")} />}
        </Field>
      </div>
      <Field name="allergenInfo" label="Allergen-Information" required={false} error={state.errors?.allergenInfo}>
        {(props) => <textarea {...props} rows={2} defaultValue={value(state, "allergenInfo")} />}
      </Field>
      <button disabled={pending}>{pending ? "Wird gespeichert …" : "Produkt speichern"}</button>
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
        <button>{pending ? "Wird eingebucht …" : "Charge einbuchen"}</button>
      </fieldset>
      <Feedback state={state} />
    </form>
  );
}
