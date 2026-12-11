"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { endWebsiteSession, redeemWebsiteLink } from "@/lib/website-access";
import { websiteCookie, websiteCookieOptions } from "@/lib/website-cookie";

export async function openWebsiteCheckout(token: string): Promise<{ error?: string }> {
  const session = await redeemWebsiteLink(db, token);
  if (!session) return { error: "Dieser Zugangslink ist abgelaufen, ungültig oder wurde bereits benutzt. Bitte fordere bei Nina einen neuen Link an." };

  const jar = await cookies();
  await endWebsiteSession(db, jar.get(websiteCookie)?.value);
  jar.set(websiteCookie, session.token, { ...websiteCookieOptions, expires: session.expiresAt });
  redirect("/bestellen");
}
