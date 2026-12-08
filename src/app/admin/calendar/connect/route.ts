import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { requireAdmin } from "@/lib/auth/dal";
import { authUrl } from "@/lib/google/api";
import { readCalendarMode, readGoogleConfig } from "@/lib/google/config";
import { callbackUrl, STATE_COOKIE } from "@/lib/google/oauth";

/** Starts the one-time Google sign-in that lets NXD read (and, in sync mode, edit) the class calendar. */
export async function GET(request: NextRequest) {
  await requireAdmin();
  const cfg = readGoogleConfig();
  const back = new URL("/admin/schedule", request.nextUrl.origin);
  if (!cfg.ok) {
    back.searchParams.set("calendar", "off");
    return NextResponse.redirect(back);
  }
  const state = randomBytes(24).toString("base64url");
  const res = NextResponse.redirect(authUrl(cfg.config, callbackUrl(request), state, readCalendarMode()));
  res.cookies.set(STATE_COOKIE, state, {
    httpOnly: true,
    secure: request.nextUrl.protocol === "https:",
    sameSite: "lax",
    path: "/admin/calendar",
    maxAge: 600,
  });
  return res;
}
