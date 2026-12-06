import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Inter, JetBrains_Mono } from "next/font/google";
import { SITE } from "@/lib/site";
import { siteUrl } from "@/lib/public/site-url";
import "./globals.css";

const bricolage = Bricolage_Grotesque({ subsets: ["latin"], weight: ["500", "700", "800"], variable: "--font-bricolage" });
const inter = Inter({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--font-inter" });
const jetbrains = JetBrains_Mono({ subsets: ["latin"], weight: ["400", "600"], variable: "--font-jetbrains" });

const DESCRIPTION =
  "Live online guitar, piano, vocal, ukulele and drum lessons with certified teachers. 1-on-1 or small batches, for kids from age 4 and adults. Book a free trial class.";

export const metadata: Metadata = {
  metadataBase: siteUrl(),
  title: { default: `${SITE.name} · ${SITE.tagline}`, template: `%s · ${SITE.shortName}` },
  description: DESCRIPTION,
  applicationName: SITE.name,
  alternates: { canonical: "/" },
  openGraph: { type: "website", siteName: SITE.name, locale: "en_IN", title: SITE.name, description: DESCRIPTION, url: "/" },
  twitter: { card: "summary_large_image", title: SITE.name, description: DESCRIPTION },
  robots: process.env.VERCEL_ENV && process.env.VERCEL_ENV !== "production" ? { index: false, follow: false } : undefined,
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#161a2d" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN" className={`${bricolage.variable} ${inter.variable} ${jetbrains.variable}`}>
      <body>
        <a href="#main" className="skip-link">
          Skip to content
        </a>
        {children}
      </body>
    </html>
  );
}
