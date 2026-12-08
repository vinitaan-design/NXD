import "server-only";
import { z } from "zod";

/**
 * Server-only settings for the Google Calendar link. All three are needed;
 * when any is missing the calendar features stay off and admin says how to
 * turn them on. Never prefix these with NEXT_PUBLIC_.
 */
const googleEnvSchema = z.object({
  GOOGLE_CLIENT_ID: z.string().trim().min(10).endsWith(".apps.googleusercontent.com"),
  GOOGLE_CLIENT_SECRET: z.string().trim().min(10),
  // 32 random bytes, base64. Generate with: openssl rand -base64 32
  GOOGLE_TOKEN_KEY: z
    .string()
    .trim()
    .refine((v) => Buffer.from(v, "base64").length === 32, { message: "GOOGLE_TOKEN_KEY must be 32 bytes, base64" }),
});

export type GoogleConfig = { clientId: string; clientSecret: string; tokenKey: Buffer };

export type GoogleConfigResult = { ok: true; config: GoogleConfig } | { ok: false; reason: "missing" | "invalid"; detail: string };

export function readGoogleConfig(source: Record<string, string | undefined> = process.env): GoogleConfigResult {
  const raw = {
    GOOGLE_CLIENT_ID: source.GOOGLE_CLIENT_ID || undefined,
    GOOGLE_CLIENT_SECRET: source.GOOGLE_CLIENT_SECRET || undefined,
    GOOGLE_TOKEN_KEY: source.GOOGLE_TOKEN_KEY || undefined,
  };
  const missing = Object.entries(raw)
    .filter(([, v]) => v === undefined)
    .map(([k]) => k);
  if (missing.length) return { ok: false, reason: "missing", detail: missing.join(", ") };
  const parsed = googleEnvSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, reason: "invalid", detail: parsed.error.issues.map((i) => String(i.path[0])).join(", ") };
  }
  return {
    ok: true,
    config: {
      clientId: parsed.data.GOOGLE_CLIENT_ID,
      clientSecret: parsed.data.GOOGLE_CLIENT_SECRET,
      tokenKey: Buffer.from(parsed.data.GOOGLE_TOKEN_KEY, "base64"),
    },
  };
}

/**
 * read_only (the default): NXD only reads the class calendar, to check for
 * personal events and spot classes moved there. It never adds, changes or
 * deletes events or sends invites, and asks Google for read-only access.
 * sync: NXD also puts classes on the calendar with Meet links and invites.
 */
export type CalendarMode = "read_only" | "sync";

export function readCalendarMode(source: Record<string, string | undefined> = process.env): CalendarMode {
  return source.GOOGLE_CALENDAR_MODE?.trim().toLowerCase() === "sync" ? "sync" : "read_only";
}
