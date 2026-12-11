"use client";

import { useActionState, useId, useState, type ReactNode } from "react";
import type { FormState } from "@/lib/inventory";
import { bookPaymentAction, createInvoiceAction } from "./actions";

function InvoiceField({ label, error, children }: {
  label: string;
  error?: string;
  children: (props: { id: string; "aria-invalid": boolean; "aria-describedby"?: string; required: true }) => ReactNode;
}) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label} *</label>
      {children({ id, "aria-invalid": Boolean(error), "aria-describedby": error ? id + "-error" : undefined, required: true })}
      {error && <p className="error" id={id + "-error"} role="alert">{error}</p>}
    </div>
  );
}

function Feedback({ state }: { state: FormState }) {
  return (
    <>
      {state.errors?.form && <p className="error" role="alert">{state.errors.form}</p>}
      {state.message && <p className="success" role="status">{state.message}</p>}
    </>
  );
}

export function CreateInvoiceForm({ orderId, needsDueDate }: { orderId: number; needsDueDate: boolean }) {
  const [state, action, pending] = useActionState(createInvoiceAction.bind(null, orderId), {});
  return (
    <form action={action} className="mt-4">
      {needsDueDate && (
        <InvoiceField key={state.submission} label="Fälligkeitsdatum" error={state.errors?.dueOn}>
          {(props) => <input {...props} name="dueOn" type="date" defaultValue={String(state.values?.dueOn ?? "")} disabled={pending} />}
        </InvoiceField>
      )}
      <Feedback state={state} />
      <button disabled={pending}>{pending ? "Wird erstellt …" : "Rechnung erstellen"}</button>
    </form>
  );
}

export function PaymentForm({ invoiceId, requestId, today, methods, cancelled }: {
  invoiceId: number; requestId: string; today: string; methods: Record<string, string>; cancelled: boolean;
}) {
  const [initialRequestId] = useState(requestId);
  const [state, action, pending] = useActionState(bookPaymentAction.bind(null, invoiceId), {});
  return (
    <form action={action} className="mt-5">
      <input type="hidden" name="requestId" value={state.nextRequestId ?? initialRequestId} />
      <fieldset key={state.submission} disabled={pending}>
        <legend className="mb-3 font-semibold">Zahlung erfassen</legend>
        {cancelled && <p className="muted mb-3">Bestellung storniert. Erfasse hier tatsächlich eingegangene Zahlungen zur bestehenden Rechnung.</p>}
        <div className="forms-grid">
          <InvoiceField label="Eingangsdatum" error={state.errors?.receivedOn}>
            {(props) => <input {...props} name="receivedOn" type="date" max={today} defaultValue={String(state.values?.receivedOn ?? today)} />}
          </InvoiceField>
          <InvoiceField label="Betrag in Euro" error={state.errors?.amount}>
            {(props) => <input {...props} name="amount" type="text" inputMode="decimal" placeholder="100,50" defaultValue={String(state.values?.amount ?? "")} />}
          </InvoiceField>
          <InvoiceField label="Zahlungsart" error={state.errors?.method}>
            {(props) => (
              <select {...props} name="method" defaultValue={String(state.values?.method ?? "")}>
                <option value="">Bitte auswählen</option>
                {Object.entries(methods).map(([code, label]) => <option key={code} value={code}>{label}</option>)}
              </select>
            )}
          </InvoiceField>
        </div>
        <Feedback state={state} />
        <button>{pending ? "Wird gebucht …" : "Zahlung buchen"}</button>
      </fieldset>
    </form>
  );
}
