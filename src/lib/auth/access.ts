/**
 * Who is looking at the app, and what they may open.
 * Pure functions only, so they are easy to test and safe on client or server.
 */

export type Role = "client" | "teacher" | "admin";
export type Tier = "free" | "paid";

export type Viewer =
  | { kind: "visitor" }
  | { kind: "student"; userId: string; email: string | null; name: string | null; tier: Tier; studentCount: number }
  | { kind: "admin"; userId: string; email: string | null; name: string | null };

export type SignedInViewer = Exclude<Viewer, { kind: "visitor" }>;

/** Row returned by the public.my_access() database function. */
export interface AccessRow {
  role: Role;
  tier: string;
  student_count: number;
}

export interface Identity {
  userId: string;
  email: string | null;
  name: string | null;
}

export function resolveViewer(identity: Identity | null, access: AccessRow | null): Viewer {
  if (!identity) return { kind: "visitor" };
  if (access?.role === "admin") return { kind: "admin", ...identity };
  return {
    kind: "student",
    ...identity,
    // Unknown or missing access data falls back to the most restrictive tier.
    tier: access?.tier === "paid" ? "paid" : "free",
    studentCount: Math.max(0, access?.student_count ?? 0),
  };
}

export type Area = "public" | "portal" | "admin";

export function canAccess(viewer: Viewer, area: Area): boolean {
  switch (area) {
    case "public":
      return true;
    case "portal":
      return viewer.kind === "student";
    case "admin":
      return viewer.kind === "admin";
  }
}

/** Where a signed-in user lands by default. */
export function homePathFor(viewer: Viewer): string {
  if (viewer.kind === "admin") return "/admin";
  if (viewer.kind === "student") return "/portal";
  return "/";
}

export function firstName(viewer: SignedInViewer): string {
  const source = viewer.name?.trim() || viewer.email?.split("@")[0] || "there";
  return source.split(/\s+/)[0] ?? source;
}
