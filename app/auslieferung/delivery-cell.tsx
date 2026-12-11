import type { ReactNode } from "react";

export function DeliveryCell({ label, children }: { label: string; children: ReactNode }) {
  return (
    <td role="cell">
      <span className="delivery-cell-label" aria-hidden="true">{label}</span>
      {children}
    </td>
  );
}
