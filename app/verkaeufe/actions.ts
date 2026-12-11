"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/admin-access";
import { bookFairSale, type FairState } from "@/lib/fair";
import { createConfirmationOrder, type InstagramState } from "@/lib/instagram";

export type SalesState = FairState & InstagramState;

export async function saveSale(_state: SalesState, data: FormData): Promise<SalesState> {
  await requireAdmin();
  const values = Object.fromEntries([...data].filter(([key]) =>
    key === "customerId" || /^(quantity|handed-over|allergen)-[0-9]+$/.test(key),
  ));
  try {
    const channel = data.get("channel");
    if (channel !== "EMAIL" && channel !== "FAIR" && channel !== "CLEARANCE") {
      return { errors: { form: "Bitte wähle einen Verkaufskanal." }, values };
    }
    const result = channel === "EMAIL"
      ? await createConfirmationOrder(db, data, channel)
      : await bookFairSale(db, data, undefined, channel === "CLEARANCE");
    if (result.errors) {
      revalidatePath("/verkaeufe");
      return { ...result, values };
    }
    for (const path of ["/", "/bestellen", "/instagram", "/auslieferung", "/rechnungen", "/verkaeufe", "/stammkundinnen"]) revalidatePath(path);
    return result;
  } catch {
    return { errors: { form: "Die Erfassung konnte nicht gespeichert werden. Bitte versuche es erneut." }, values };
  }
}
