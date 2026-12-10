"use client";

import { useActionState } from "react";
import { Feedback } from "../../forms";

import type { FormState } from "@/lib/inventory";

export function ConfirmForm({ confirm, allergens }: {
  confirm: (state: FormState, data: FormData) => Promise<FormState>;
  allergens: { id: number; name: string; text: string; version: string }[];
}) {
  const [state, action, pending] = useActionState(confirm, {});
  return (
    <form action={action} className="mt-4">
      <fieldset disabled={pending}>
        {allergens.map(({ id, name, text, version }) => {
          const key = `allergen-${id}`;
          const error = state.errors?.[key];
          return (
            <div className="allergens" key={key}>
              <p id={`${key}-info`}><strong>{name}</strong> · {text}</p>
              <label className="checkout-checkbox" key={version}>
                <input type="checkbox" name={key} value={version} required aria-invalid={Boolean(error)}
                  aria-describedby={`${key}-info${error ? ` ${key}-error` : ""}`} />
                Ich bestätige diesen Allergenhinweis. *
              </label>
              {error && <p id={`${key}-error`} className="error" role="alert">{error}</p>}
            </div>
          );
        })}
        <button className="mt-4">{pending ? "Wird bestätigt …" : "Bestellung verbindlich bestätigen"}</button>
      </fieldset>
      <Feedback state={state} />
    </form>
  );
}
