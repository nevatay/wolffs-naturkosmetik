"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import type { FormState } from "@/lib/inventory";
import { confirmInstagramOrder } from "@/lib/instagram";

export async function confirmAction(token: string, _state: FormState, data: FormData): Promise<FormState> {
  let result: FormState;
  try {
    result = await confirmInstagramOrder(db, token, data);
  } catch {
    return { errors: { form: "Die Bestellung konnte nicht bestätigt werden. Bitte versuche es erneut." } };
  }
  if (result.errors) {
    revalidatePath("/bestaetigen/[token]", "page");
    return result;
  }
  revalidatePath("/");
  revalidatePath("/instagram");
  redirect(`/bestaetigen/${token}`);
}
