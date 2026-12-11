"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { adminCookie, adminCookieOptions } from "@/lib/admin-access";
import { revokeAdminSession, signInAdmin } from "@/lib/admin-auth";
import { db } from "@/lib/db";

type LoginState = { error?: string };

export async function login(_state: LoginState, data: FormData): Promise<LoginState> {
  const password = data.get("password");
  const session = typeof password === "string" ? await signInAdmin(db, password) : null;
  if (!session) return { error: "Anmeldung fehlgeschlagen. Prüfe deine Passphrase oder versuche es später erneut." };

  const jar = await cookies();
  await revokeAdminSession(db, jar.get(adminCookie)?.value);
  jar.set(adminCookie, session.token, { ...adminCookieOptions, expires: session.expiresAt });
  redirect("/");
}

export async function logout() {
  const jar = await cookies();
  await revokeAdminSession(db, jar.get(adminCookie)?.value);
  jar.set(adminCookie, "", { ...adminCookieOptions, maxAge: 0 });
  redirect("/anmelden");
}
