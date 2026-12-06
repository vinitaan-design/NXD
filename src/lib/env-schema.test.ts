import { describe, expect, it } from "vitest";
import { parsePublicEnv } from "./env-schema";

describe("parsePublicEnv", () => {
  it("accepts a complete config", () => {
    const env = parsePublicEnv({
      NEXT_PUBLIC_SUPABASE_URL: "https://abc.supabase.co",
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_0123456789abcdef",
    });
    expect(env.NEXT_PUBLIC_SITE_URL).toBeUndefined();
  });
  it("names every missing variable", () => {
    expect(() => parsePublicEnv({})).toThrow(/NEXT_PUBLIC_SUPABASE_URL[\s\S]*NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY/);
  });
});
