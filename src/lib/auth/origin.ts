import "server-only";
import { headers } from "next/headers";
import { env } from "@/lib/env";

/** The site's origin for auth email links: NEXT_PUBLIC_SITE_URL, else this request's host (Vercel previews). */
export async function getSiteOrigin(): Promise<string> {
  if (env.NEXT_PUBLIC_SITE_URL) return new URL(env.NEXT_PUBLIC_SITE_URL).origin;
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}
