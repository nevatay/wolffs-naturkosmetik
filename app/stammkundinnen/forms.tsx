"use client";

import { useActionState } from "react";
import { Feedback, Field, value } from "../forms";
import { saveExclusion, saveExtension } from "./actions";

export function ExtensionForm({ customerId }: { customerId: number }) {
  const [state, action, pending] = useActionState(saveExtension, {});
  return <form className="checkout-product" action={action}>
    <input type="hidden" name="customerId" value={customerId} />
    <Field name="through" label="Verlängern bis einschließlich" error={state.errors?.through}>
      {(props) => <input {...props} type="date" defaultValue={value(state, "through")} />}
    </Field>
    <Field name="reason" id="extension-reason" label="Begründung" error={state.errors?.reason}>
      {(props) => <textarea {...props} rows={2} maxLength={500} defaultValue={value(state, "reason")} />}
    </Field>
    <button disabled={pending}>{pending ? "Wird gespeichert …" : "Verlängerung speichern"}</button>
    <Feedback state={state} />
  </form>;
}

export function ExclusionForm({ orders }: { orders: { id: number; label: string }[] }) {
  const [state, action, pending] = useActionState(saveExclusion, {});
  return <form className="checkout-product" action={action}>
    <Field name="orderId" label="Bestellung">
      {(props) => <select {...props} defaultValue={value(state, "orderId")}>
        <option value="">Bitte auswählen</option>
        {orders.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
      </select>}
    </Field>
    <Field name="reason" id="exclusion-reason" label="Grund">
      {(props) => <select {...props} defaultValue={value(state, "reason")}>
        <option value="">Bitte auswählen</option>
        <option value="CANCELLED">Storniert</option>
        <option value="RETURNED">Zurückgesendet</option>
      </select>}
    </Field>
    <p className="muted">Ein Storno gibt reservierte Ware frei und sperrt weitere Lieferungen sowie neue Rechnungen. Eine Rücksendung wird hier für die Treuezählung gekennzeichnet.</p>
    <button disabled={pending || !orders.length}>{pending ? "Wird gespeichert …" : "Ausschluss speichern"}</button>
    <Feedback state={state} />
  </form>;
}
