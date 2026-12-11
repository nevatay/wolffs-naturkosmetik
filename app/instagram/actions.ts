"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/admin-access";
import { field, integer, type FormState } from "@/lib/inventory";
import { createInstagramOrder, saveCustomer, type InstagramState } from "@/lib/instagram";
import { saveAgreement } from "@/lib/reseller";
import { issueWebsiteLink, revokeWebsiteLink } from "@/lib/website-access";

type WebsiteLinkState = FormState & { token?: string; expiresAt?: string };

export async function manageWebsiteLink(customerId: number, _state: WebsiteLinkState, data: FormData): Promise<WebsiteLinkState> {
  await requireAdmin();
  if (!integer(String(customerId))) return { errors: { form: "Bitte wähle einen Kundeneintrag." } };
  if (field(data, "operation") === "revoke") {
    await revokeWebsiteLink(db, customerId);
    return { message: "Offener Bestellzugang widerrufen." };
  }
  const link = await issueWebsiteLink(db, customerId);
  return link ? { token: link.token, expiresAt: link.expiresAt.toISOString() }
    : { errors: { form: "Für diesen Kundeneintrag kann kein Bestellzugang erstellt werden." } };
}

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
  const values = Object.fromEntries([...data].filter(([key]) => /^quantity-\d+$/.test(key)));
  try {
    const result = await createInstagramOrder(db, data);
    if (!result.errors) revalidatePath("/instagram");
    return result.errors ? { ...result, values } : result;
  } catch {
    return { errors: { form: "Die Anfrage konnte nicht gespeichert werden." }, values };
  }
}
