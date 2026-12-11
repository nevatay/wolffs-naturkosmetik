"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/admin-access";
import type { FormState } from "@/lib/inventory";
import { createInstagramOrder, saveCustomer, type InstagramState } from "@/lib/instagram";
import { saveAgreement } from "@/lib/reseller";

export async function saveAgreementAction(_state: FormState, data: FormData): Promise<FormState> {
  await requireAdmin();
  const values = Object.fromEntries(data);
  try {
    const result = await saveAgreement(db, data);
    if (!result.errors) revalidatePath("/instagram");
    return result.errors ? { ...result, values } : result;
  } catch {
    return { errors: { form: "Die Vereinbarung konnte nicht gespeichert werden." }, values };
  }
}

export async function saveCustomerAction(_state: FormState, data: FormData): Promise<FormState> {
  await requireAdmin();
  const values = Object.fromEntries(data);
  try {
    const result = await saveCustomer(db, data);
    if (!result.errors) {
      revalidatePath("/instagram");
      revalidatePath("/verkaeufe");
      revalidatePath("/stammkundinnen");
    }
    return { ...result, values };
  } catch {
    return { errors: { form: "Die Kundendaten konnten nicht gespeichert werden." }, values };
  }
}

export async function createInstagramAction(_state: InstagramState, data: FormData): Promise<InstagramState> {
  await requireAdmin();
  const values = Object.fromEntries(data);
  try {
    const result = await createInstagramOrder(db, data);
    if (!result.errors) revalidatePath("/instagram");
    return result.errors ? { ...result, values } : result;
  } catch {
    return { errors: { form: "Die Anfrage konnte nicht gespeichert werden." }, values };
  }
}
