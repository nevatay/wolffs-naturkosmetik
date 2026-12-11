"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/admin-access";
import type { FormState } from "@/lib/inventory";
import { excludeLoyaltyOrder, extendLoyalty } from "@/lib/loyalty";

async function save(operation: typeof extendLoyalty, data: FormData): Promise<FormState> {
  await requireAdmin();
  const result = await operation(db, data);
  if (result.errors) return { ...result, values: Object.fromEntries(data) };
  revalidatePath("/stammkundinnen");
  revalidatePath("/instagram");
  revalidatePath("/verkaeufe");
  return result;
}

export async function saveExtension(_state: FormState, data: FormData) {
  return save(extendLoyalty, data);
}

export async function saveExclusion(_state: FormState, data: FormData) {
  const result = await save(excludeLoyaltyOrder, data);
  if (!result.errors) {
    for (const path of ["/", "/auslieferung", "/rechnungen", "/kundenverhalten"]) revalidatePath(path);
    if (data.get("reason") === "CANCELLED") revalidatePath("/bestaetigen/[token]", "page");
  }
  return result;
}
