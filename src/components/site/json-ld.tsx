import { SITE } from "@/lib/site";
import type { PublicSettings } from "@/lib/public/content";
import { channelUrl } from "@/lib/public/youtube";

/** Structured data so search engines understand the school. Only public, non-personal facts. */
export function SchoolJsonLd({ settings, url }: { settings: PublicSettings; url: string }) {
  const sameAs = [channelUrl(settings.youtubeChannelId), SITE.linkedinUrl, settings.instagramUrl].filter((v): v is string => Boolean(v));
  const data = {
    "@context": "https://schema.org",
    "@type": "EducationalOrganization",
    name: SITE.name,
    url,
    description: "Live online guitar, piano, vocal, ukulele and drum lessons for kids and adults.",
    sameAs,
    ...(settings.contact.email ? { email: settings.contact.email } : {}),
    areaServed: "Worldwide",
  };
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />;
}
