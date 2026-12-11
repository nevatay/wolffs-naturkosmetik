"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/admin-access";
import type { FormState } from "@/lib/inventory";
import { bookPayment, createInvoice } from "@/lib/invoices";

export type InvoiceState = FormState & { submission?: number };
export type PaymentState = InvoiceState & { nextRequestId?: string };

export async function createInvoiceAction(orderId: number, state: InvoiceState, data: FormData): Promise<InvoiceState> {
  await requireAdmin();
  const result = await createInvoice(db, orderId, data);
  if (result.errors) {
    return { ...result, submission: (state.submission ?? 0) + 1, values: { dueOn: data.get("dueOn") ?? "" } };
  }
  revalidatePath("/rechnungen");
  revalidatePath("/stammkundinnen");
  return result;
}

export async function bookPaymentAction(invoiceId: number, state: PaymentState, data: FormData): Promise<PaymentState> {
  await requireAdmin();
  const result = await bookPayment(db, invoiceId, data);
  const submission = (state.submission ?? 0) + 1;
  if (result.errors) {
    return {
      ...result, submission, nextRequestId: state.nextRequestId,
      values: Object.fromEntries(["receivedOn", "amount", "method"].map((key) => [key, data.get(key) ?? ""])),
    };
  }
  revalidatePath("/rechnungen");
  revalidatePath("/stammkundinnen");
  return { ...result, submission, nextRequestId: randomUUID() };
}
