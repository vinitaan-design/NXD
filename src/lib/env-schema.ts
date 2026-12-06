import { z } from "zod";

/**
 * Public runtime configuration, validated once at startup.
 * NEXT_PUBLIC_* values are inlined into the browser bundle, so each one is
 * read by its literal name below. Never put a secret in a NEXT_PUBLIC_ var.
 */
export const publicEnvSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url({ message: "NEXT_PUBLIC_SUPABASE_URL must be the project URL, e.g. https://<ref>.supabase.co" }),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z
    .string()
    .min(20, { message: "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY must be the project's publishable (or legacy anon) key" }),
  NEXT_PUBLIC_SITE_URL: z.url({ message: "NEXT_PUBLIC_SITE_URL must be the site's public URL, e.g. https://nxdtribe.com" }).optional(),
});

export type PublicEnv = z.infer<typeof publicEnvSchema>;

export function parsePublicEnv(input: Record<string, string | undefined>): PublicEnv {
  const result = publicEnvSchema.safeParse(input);
  if (!result.success) {
    const details = result.error.issues.map((issue) => `- ${issue.path.join(".")}: ${issue.message}`).join("\n");
    throw new Error(`Invalid environment configuration. Copy .env.example to .env.local and fill it in.\n${details}`);
  }
  return result.data;
}
