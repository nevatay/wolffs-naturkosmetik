"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/admin-access";
import { bookBatch, createProduct, updateProduct, type FormState } from "@/lib/inventory";

async function save(operation: typeof createProduct, data: FormData): Promise<FormState> {
  await requireAdmin();
  try {
    const result = await operation(db, data);
    if (result.errors) return { ...result, values: Object.fromEntries(data) };
    revalidatePath("/");
    revalidatePath("/stammkundinnen");
    return result;
  } catch (error) {
    console.error("Bestand konnte nicht gespeichert werden", error);
    return {
      errors: { form: "Speichern fehlgeschlagen. Bitte versuche es erneut." },
      values: Object.fromEntries(data),
    };
  }
}

export async function saveProduct(_state: FormState, data: FormData) {
  return save(createProduct, data);
}

export async function saveProductChanges(_state: FormState, data: FormData) {
  return save(updateProduct, data);
}

export async function saveBatch(_state: FormState, data: FormData) {
  return save(bookBatch, data);
}
