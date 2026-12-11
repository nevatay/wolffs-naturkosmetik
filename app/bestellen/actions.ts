"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { previewWebsiteOrder, submitWebsiteOrder, type CheckoutState } from "@/lib/orders";
import { endWebsiteSession } from "@/lib/website-access";
import { websiteCookie, websiteCookieOptions } from "@/lib/website-cookie";

export async function saveOrder(_state: CheckoutState, data: FormData): Promise<CheckoutState> {
  const values = Object.fromEntries([...data].filter(([key, value]) => typeof value === "string" &&
    /^(name|email|requestId|identified|(?:quantity|offer|allergen)-\d+)$/.test(key)));
  const submit = data.get("step") === "submit";
  try {
    const token = (await cookies()).get(websiteCookie)?.value;
    const operation = submit ? submitWebsiteOrder : previewWebsiteOrder;
    const result = await operation(db, data, undefined, token);
    if (result.errors) revalidatePath("/bestellen");
    if (result.order) {
      for (const path of ["/", "/auslieferung", "/rechnungen", "/instagram", "/stammkundinnen", "/verkaeufe"]) revalidatePath(path);
    }
    return result.order ? result : { ...result, values };
  } catch {
    return { errors: { form: "Die Bestellung konnte nicht geprüft oder gespeichert werden. Bitte versuche es erneut." }, values };
  }
}

export async function logoutWebsite() {
  const jar = await cookies();
  await endWebsiteSession(db, jar.get(websiteCookie)?.value);
  jar.set(websiteCookie, "", { ...websiteCookieOptions, maxAge: 0 });
  redirect("/bestellen");
}
