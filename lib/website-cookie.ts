import "server-only";

const secure = process.env.NODE_ENV === "production";
export const websiteCookie = secure ? "__Host-wolff-website" : "wolff-website";
export const websiteCookieOptions = { httpOnly: true, secure, sameSite: "lax", path: "/" } as const;
