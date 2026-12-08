import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { requireAdmin } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { exchangeCode, exchangeDocsCode, hasCalendarAccess } from "@/lib/google/api";
import { readCalendarMode, readGoogleConfig } from "@/lib/google/config";
import { sealSecret } from "@/lib/google/crypto";
import {
  DOCS_RETURN_COOKIE,
  DOCS_STATE_COOKIE,
  DOCS_TOKEN_COOKIE,
  DOCS_TOKEN_MAX_AGE,
  safeReturnPath,
} from "@/lib/google/docs";
import { DOCS_SCOPE } from "@/lib/google/docs-text";
import { callbackUrl, STATE_COOKIE, type ConnectResult } from "@/lib/google/oauth";

function sameState(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a || !b || a.length !== b.length) return false;
  return timingSafeEqual(Buffer.from(a), Buffer.from(b));
}

/** The Docs sign-in (lessons) shares this registered callback URL with the calendar. */
async function finishDocsSignIn(request: NextRequest): Promise<NextResponse> {
  const params = request.nextUrl.searchParams;
  const back = safeReturnPath(request.cookies.get(DOCS_RETURN_COOKIE)?.value);
  const done = (result: "connected" | "denied" | "scope" | "failed" | "off", token?: string) => {
    const url = new URL(back, request.nextUrl.origin);
    url.searchParams.set("docs", result);
    url.hash = "import";
    const res = NextResponse.redirect(url);
    res.cookies.delete({ name: DOCS_STATE_COOKIE, path: "/admin/calendar" });
    res.cookies.delete({ name: DOCS_RETURN_COOKIE, path: "/admin/calendar" });
    if (token) {
      res.cookies.set(DOCS_TOKEN_COOKIE, token, {
        httpOnly: true,
        secure: request.nextUrl.protocol === "https:",
        sameSite: "lax",
        path: "/admin",
        maxAge: DOCS_TOKEN_MAX_AGE,
      });
    }
    return res;
  };
  const cfg = readGoogleConfig();
  if (!cfg.ok) return done("off");
  if (params.get("error")) return done("denied");
  const code = params.get("code");
  if (!code) return done("failed");
  try {
    const granted = await exchangeDocsCode(cfg.config, code, callbackUrl(request));
    if (!granted.scopes.includes(DOCS_SCOPE)) return done("scope");
    return done("connected", sealSecret(granted.accessToken, cfg.config.tokenKey));
  } catch {
    return done("failed");
  }
}

/** Google sends the admin back here after they approve (or cancel) calendar access. */
export async function GET(request: NextRequest) {
  const viewer = await requireAdmin();
  const params = request.nextUrl.searchParams;
  if (sameState(params.get("state"), request.cookies.get(DOCS_STATE_COOKIE)?.value)) return finishDocsSignIn(request);
  const done = (result: ConnectResult) => {
    const url = new URL("/admin/schedule", request.nextUrl.origin);
    url.searchParams.set("calendar", result);
    url.hash = "calendar";
    const res = NextResponse.redirect(url);
    res.cookies.delete({ name: STATE_COOKIE, path: "/admin/calendar" });
    return res;
  };

  const cfg = readGoogleConfig();
  if (!cfg.ok) return done("off");
  if (!sameState(params.get("state"), request.cookies.get(STATE_COOKIE)?.value)) return done("state");
  if (params.get("error")) return done("denied");
  const code = params.get("code");
  if (!code) return done("failed");

  let granted: Awaited<ReturnType<typeof exchangeCode>>;
  try {
    granted = await exchangeCode(cfg.config, code, callbackUrl(request));
  } catch {
    return done("failed");
  }
  if (!hasCalendarAccess(granted.scopes, readCalendarMode())) return done("scope");

  const supabase = await createClient();
  const { error } = await supabase.from("calendar_connection").upsert(
    {
      id: 1,
      google_email: granted.email,
      calendar_id: "primary",
      refresh_token_enc: sealSecret(granted.refreshToken, cfg.config.tokenKey),
      connected_by: viewer.userId,
      connected_at: new Date().toISOString(),
    },
    { onConflict: "id" },
  );
  if (error) return done("failed");
  await supabase
    .from("audit_log")
    .insert({ actor_id: viewer.userId, action: "calendar_connect", entity: "calendar_connection", entity_id: granted.email });
  return done("connected");
}
