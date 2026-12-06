/** Paths that need a signed-in user. Roles are checked again on the server. */
const PROTECTED_PREFIXES = ["/portal", "/admin"] as const;

export function isProtectedPath(pathname: string): boolean {
  return PROTECTED_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

/**
 * Returns a same-site path to continue to after sign-in, or the fallback.
 * Rejects absolute URLs, protocol-relative URLs ("//evil.com") and
 * backslash tricks so the login page cannot be used as an open redirect.
 */
export function safeNextPath(next: string | null | undefined, fallback = "/portal"): string {
  if (!next || typeof next !== "string") return fallback;
  if (!next.startsWith("/") || next.startsWith("//") || next.includes("\\")) return fallback;
  if (/[\u0000-\u001f]/.test(next)) return fallback;
  try {
    const url = new URL(next, "https://nxd.invalid");
    if (url.origin !== "https://nxd.invalid") return fallback;
    return url.pathname + url.search + url.hash;
  } catch {
    return fallback;
  }
}
