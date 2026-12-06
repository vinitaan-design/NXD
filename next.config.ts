import type { NextConfig } from "next";

/** Supabase Storage host, so admin-uploaded teacher photos can use next/image. */
function supabaseImagePattern(): { protocol: "https"; hostname: string; pathname: string }[] {
  const raw = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!raw) return [];
  try {
    return [{ protocol: "https", hostname: new URL(raw).hostname, pathname: "/storage/v1/object/public/**" }];
  } catch {
    return [];
  }
}

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "i.ytimg.com", pathname: "/vi/**" },
      // Teacher and founder photos already published on the school's current website.
      { protocol: "https", hostname: "musiclessonsbynxd.com", pathname: "/assets/images/**" },
      ...supabaseImagePattern(),
    ],
  },
};

export default nextConfig;
