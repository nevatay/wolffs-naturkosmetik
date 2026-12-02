"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { submitWebsiteOrder, type CheckoutState } from "@/lib/orders";

export async function saveOrder(_state: CheckoutState, data: FormData): Promise<CheckoutState> {
  const values = Object.fromEntries(data);
  try {
    const result = await submitWebsiteOrder(db, data);
    if (result.errors) {
      revalidatePath("/bestellen");
      return { ...result, values };
    }
    revalidatePath("/");
    return result;
  } catch {
    return { errors: { form: "Die Bestellung konnte nicht gespeichert werden. Bitte versuche es erneut." }, values };
  }
}
