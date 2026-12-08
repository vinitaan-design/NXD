import "server-only";
import { cookies } from "next/headers";
import { call, GoogleError } from "./api";
import { readGoogleConfig } from "./config";
import { openSecret, sealSecret } from "./crypto";
import { docToText, googleDocSchema } from "./docs-text";

/** The admin's Google Docs access token, sealed, for up to an hour. */
export const DOCS_TOKEN_COOKIE = "nxd_gdocs";
/** One-time state for the Docs sign-in. Lives on the shared Google callback path. */
export const DOCS_STATE_COOKIE = "nxd_gdocs_state";
/** Where to go back to after the Docs sign-in. */
export const DOCS_RETURN_COOKIE = "nxd_gdocs_return";
export const DOCS_TOKEN_MAX_AGE = 55 * 60;

/** Only lesson pages may be returned to, so the cookie can't send admins elsewhere. */
export function safeReturnPath(raw: string | null | undefined): string {
  return raw && /^\/admin\/sheet-music(?:\/[A-Za-z0-9-]+)?$/.test(raw) ? raw : "/admin/sheet-music";
}

export function sealDocsToken(token: string): string | null {
  const cfg = readGoogleConfig();
  return cfg.ok ? sealSecret(token, cfg.config.tokenKey) : null;
}

/** The signed-in admin's Docs token, or null when they need to sign in with Google (again). */
export async function readDocsToken(): Promise<string | null> {
  const cfg = readGoogleConfig();
  if (!cfg.ok) return null;
  const sealed = (await cookies()).get(DOCS_TOKEN_COOKIE)?.value;
  return sealed ? openSecret(sealed, cfg.config.tokenKey) : null;
}

export type DocFetch =
  | { ok: true; title: string; text: string }
  | { ok: false; reason: "signin" | "no_access" | "not_found" | "empty" | "failed" };

/** Reads one Google Doc as plain text. Never throws. */
export async function fetchDocText(token: string, docId: string): Promise<DocFetch> {
  try {
    const res = await call(`https://docs.googleapis.com/v1/documents/${encodeURIComponent(docId)}?fields=title,body.content`, {
      headers: { authorization: `Bearer ${token}` },
    });
    const parsed = googleDocSchema.safeParse(await res.json());
    if (!parsed.success) return { ok: false, reason: "failed" };
    const text = docToText(parsed.data);
    if (!text) return { ok: false, reason: "empty" };
    return { ok: true, title: parsed.data.title, text };
  } catch (e) {
    if (e instanceof GoogleError) {
      if (e.kind === "revoked") return { ok: false, reason: "signin" };
      if (e.kind === "forbidden") return { ok: false, reason: e.message.includes("SCOPE") ? "signin" : "no_access" };
      if (e.kind === "not_found") return { ok: false, reason: "not_found" };
    }
    return { ok: false, reason: "failed" };
  }
}

export const DOC_FETCH_MESSAGE: Record<Exclude<DocFetch, { ok: true }>["reason"], string> = {
  signin: "Sign in with Google first, then try again.",
  no_access: "Your Google account can't open that Doc. Ask its owner to share it with you.",
  not_found: "That Google Doc wasn't found. Check the link.",
  empty: "That Google Doc has no text to copy.",
  failed: "Google didn't answer. Try again in a minute.",
};
