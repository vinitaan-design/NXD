import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { resolveViewer, type Role, type SignedInViewer, type Viewer } from "./access";

const ROLES: readonly Role[] = ["client", "teacher", "admin"];

/**
 * The current viewer, read once per request. Identity comes from the
 * verified JWT (getClaims); role and tier come from public.my_access(),
 * which only returns the caller's own row.
 */
export const getViewer = cache(async (): Promise<Viewer> => {
  const supabase = await createClient();
  const { data: claimsData, error: claimsError } = await supabase.auth.getClaims();
  const claims = claimsData?.claims;
  if (claimsError || !claims?.sub) return resolveViewer(null, null);

  const metadata = claims.user_metadata;
  const name = metadata && typeof metadata.full_name === "string" ? metadata.full_name : null;
  const identity = { userId: claims.sub, email: typeof claims.email === "string" ? claims.email : null, name };

  const { data, error } = await supabase.rpc("my_access");
  if (error) {
    // Fail closed: treat as a free student rather than guessing higher access.
    console.error("my_access failed", error.message);
    return resolveViewer(identity, null);
  }
  const row = data?.[0];
  const role = row && ROLES.includes(row.role) ? row.role : "client";
  return resolveViewer(identity, row ? { role, tier: row.tier, student_count: row.student_count } : null);
});

export async function requireSignedIn(next: string): Promise<SignedInViewer> {
  const viewer = await getViewer();
  if (viewer.kind === "visitor") redirect(`/login?next=${encodeURIComponent(next)}`);
  return viewer;
}

export async function requireStudent(): Promise<Extract<Viewer, { kind: "student" }>> {
  const viewer = await requireSignedIn("/portal");
  if (viewer.kind === "admin") redirect("/admin");
  return viewer;
}

export async function requireAdmin(): Promise<Extract<Viewer, { kind: "admin" }>> {
  const viewer = await requireSignedIn("/admin");
  if (viewer.kind !== "admin") redirect("/portal?denied=admin");
  return viewer;
}
