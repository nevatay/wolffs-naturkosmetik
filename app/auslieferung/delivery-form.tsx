"use client";

import { useActionState } from "react";
import { deliverAction } from "./actions";
import { saveExclusion } from "../stammkundinnen/actions";
import { DeliveryCell } from "./delivery-cell";

const quantityLabels = ["Bestellt", "Geliefert", "Reserviert", "Noch zu liefern", "Davon unreserviert"];

export function CancelOrderForm({ orderId }: { orderId: number }) {
  const [state, action, pending] = useActionState(saveExclusion, {});
  return (
    <details className="checkout-product mt-4">
      <summary className="cursor-pointer">Stornierung</summary>
      <form action={action} className="mt-3">
        <input type="hidden" name="orderId" value={orderId} />
        <input type="hidden" name="reason" value="CANCELLED" />
        <p className="muted">Die restliche Ware wird freigegeben. Weitere Lieferungen und neue Rechnungen werden gesperrt.</p>
        <button disabled={pending}>{pending ? "Wird storniert …" : "Restmenge stornieren"}</button>
        {state.errors?.form && <p className="error" role="alert">{state.errors.form}</p>}
      </form>
    </details>
  );
}

type Line = {
  id: number;
  name: string;
  ordered: number;
  delivered: number;
  reserved: number;
  shortage: number;
  deliverable: number;
};

export function DeliveryForm({ orderId, requestId, lines }: { orderId: number; requestId: string; lines: Line[] }) {
  const [state, action, pending] = useActionState(deliverAction.bind(null, orderId), {});
  const canDeliver = lines.some((line) => line.deliverable > 0);

  return (
    <form action={action} aria-label="Lieferung buchen">
      <input type="hidden" name="requestId" value={state.nextRequestId ?? requestId} />
      <div className="table-scroll delivery-table-wrap">
        <table className="delivery-table delivery-positions" role="table" aria-label="Bestellpositionen">
          <thead role="rowgroup"><tr role="row">
            {["Produkt", ...quantityLabels, "Jetzt liefern"].map((label) => <th key={label} scope="col" role="columnheader">{label}</th>)}
          </tr></thead>
          <tbody role="rowgroup">{lines.map((line) => {
            const key = `quantity-${line.id}`;
            const error = state.errors?.[key];
            const quantities = [line.ordered, line.delivered, line.reserved, line.ordered - line.delivered, line.shortage];
            return (
              <tr key={line.id} role="row">
                <th scope="row" role="rowheader" className="delivery-row-title">{line.name}</th>
                {quantityLabels.map((label, index) => <DeliveryCell key={label} label={label}>{quantities[index]}</DeliveryCell>)}
                <td role="cell" className="delivery-quantity">
                  {line.deliverable > 0 ? <>
                    <label htmlFor={key}>
                      <span className="delivery-cell-label" aria-hidden="true">Liefermenge</span>
                      <span className="sr-only">Liefermenge für {line.name}</span>
                    </label>
                    <input key={state.nextRequestId} id={key} name={key} type="number" min="0" max={line.deliverable}
                      step="1" defaultValue={String(state.values?.[key] ?? "")} disabled={pending}
                      aria-invalid={Boolean(error)} aria-describedby={`${key}-hint`} />
                    <p id={`${key}-hint`} className={error ? "error" : "muted"} role={error ? "alert" : undefined}>{error ?? `Bis zu ${line.deliverable} Stück`}</p>
                  </> : <>
                    <span className="delivery-cell-label" aria-hidden="true">Jetzt liefern</span>
                    {error ? <p className="error" role="alert">{error}</p> : "–"}
                  </>}
                </td>
              </tr>
            );
          })}</tbody>
        </table>
      </div>
      {(state.errors?.form || state.errors?.products) &&
        <p className="error" role="alert">{state.errors.form ?? state.errors.products}</p>}
      {state.message && <p className="success" role="status">{state.message}</p>}
      {canDeliver && <button type="submit" disabled={pending}>{pending ? "Wird gebucht …" : "Lieferung buchen"}</button>}
      {!canDeliver && lines.some((line) => line.shortage > 0) &&
        <p className="muted mt-3">Für die offenen Mengen ist derzeit kein Bestand verfügbar.</p>}
    </form>
  );
}
