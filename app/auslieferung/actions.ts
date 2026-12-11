"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/admin-access";
import { bookDelivery } from "@/lib/deliveries";
import type { FormState } from "@/lib/inventory";

export type DeliveryState = FormState & { nextRequestId?: string };

export async function deliverAction(orderId: number, _: DeliveryState, data: FormData): Promise<DeliveryState> {
  await requireAdmin();
  const result = await bookDelivery(db, orderId, data);
  if (result.errors) {
    const values = Object.fromEntries([...data].filter(([key, value]) => /^quantity-\d+$/.test(key) && typeof value === "string"));
    return { ...result, values };
  }
  revalidatePath("/auslieferung");
  revalidatePath("/stammkundinnen");
  return { ...result, nextRequestId: randomUUID() };
}
