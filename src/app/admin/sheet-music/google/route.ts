import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { requireAdmin } from "@/lib/auth/dal";
import { docsAuthUrl } from "@/lib/google/api";
import { readGoogleConfig } from "@/lib/google/config";
import { DOCS_RETURN_COOKIE, DOCS_STATE_COOKIE, safeReturnPath } from "@/lib/google/docs";
import { callbackUrl } from "@/lib/google/oauth";

/**
 * Starts a short Google sign-in that lets this admin read their Google Docs
 * for an hour, to copy a Doc's text into a lesson. Nothing is stored in the
 * database. Uses the calendar's registered callback URL.
 */
export async function GET(request: NextRequest) {
  await requireAdmin();
  const back = safeReturnPath(request.nextUrl.searchParams.get("back"));
  const cfg = readGoogleConfig();
  if (!cfg.ok) {
    const url = new URL(back, request.nextUrl.origin);
    url.searchParams.set("docs", "off");
    return NextResponse.redirect(url);
  }
  const state = randomBytes(24).toString("base64url");
  const res = NextResponse.redirect(docsAuthUrl(cfg.config, callbackUrl(request), state));
  const secure = request.nextUrl.protocol === "https:";
  res.cookies.set(DOCS_STATE_COOKIE, state, { httpOnly: true, secure, sameSite: "lax", path: "/admin/calendar", maxAge: 600 });
  res.cookies.set(DOCS_RETURN_COOKIE, back, { httpOnly: true, secure, sameSite: "lax", path: "/admin/calendar", maxAge: 600 });
  return res;
}
