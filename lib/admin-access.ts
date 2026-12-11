import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { db } from "./db";
import { verifyAdminSession } from "./admin-auth";

const secure = process.env.NODE_ENV === "production";

export const adminCookie = secure ? "__Host-wolff-admin" : "wolff-admin";
export const adminCookieOptions = { httpOnly: true, secure, sameSite: "lax", path: "/" } as const;

export async function requireAdmin() {
  await connection();
  const token = (await cookies()).get(adminCookie)?.value;
  if (!(await verifyAdminSession(db, token))) redirect("/anmelden");
}
