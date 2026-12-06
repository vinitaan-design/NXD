import "server-only";
import type { NextRequest } from "next/server";
import { env } from "@/lib/env";

export const STATE_COOKIE = "nxd_gcal_state";
export const CALLBACK_PATH = "/admin/calendar/callback";

/**
 * Google only accepts redirect URLs registered on the OAuth client, so the
 * production site URL is used when it is set (previews have changing URLs).
 */
export function callbackUrl(request: NextRequest): string {
  const base = env.NEXT_PUBLIC_SITE_URL ?? request.nextUrl.origin;
  return new URL(CALLBACK_PATH, base).toString();
}

export type ConnectResult = "connected" | "denied" | "state" | "scope" | "failed" | "off";

export const CONNECT_RESULT_MESSAGE: Record<ConnectResult, string> = {
  connected: "Google Calendar is connected. Upcoming classes are being added to it.",
  denied: "Google sign-in was cancelled, so nothing changed.",
  state: "That sign-in link had expired. Try connecting again.",
  scope: "Google Calendar access wasn't allowed. Connect again and tick the calendar box on Google's screen.",
  failed: "Google didn't finish the connection. Try again in a minute.",
  off: "Google Calendar isn't set up on the server yet.",
};

export function isConnectResult(v: string | undefined): v is ConnectResult {
  return v !== undefined && v in CONNECT_RESULT_MESSAGE;
}
