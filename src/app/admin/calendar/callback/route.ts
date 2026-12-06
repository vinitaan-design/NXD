import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { requireAdmin } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { CALENDAR_SCOPE, exchangeCode } from "@/lib/google/api";
import { readGoogleConfig } from "@/lib/google/config";
import { sealSecret } from "@/lib/google/crypto";
import { callbackUrl, STATE_COOKIE, type ConnectResult } from "@/lib/google/oauth";

function sameState(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a || !b || a.length !== b.length) return false;
  return timingSafeEqual(Buffer.from(a), Buffer.from(b));
}

/** Google sends the admin back here after they approve (or cancel) calendar access. */
export async function GET(request: NextRequest) {
  const viewer = await requireAdmin();
  const params = request.nextUrl.searchParams;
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
  if (!granted.scopes.includes(CALENDAR_SCOPE)) return done("scope");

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
