"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import type { FormState } from "@/lib/inventory";
import { excludeLoyaltyOrder, extendLoyalty } from "@/lib/loyalty";

async function save(operation: typeof extendLoyalty, data: FormData): Promise<FormState> {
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
  return save(excludeLoyaltyOrder, data);
}
