import type { Metadata } from "next";
import { Suspense } from "react";
import { Section } from "@/components/site/section";
import { ShowcaseGrid, YouTubeChannel } from "@/components/site/showcase-grid";
import { ClientVideos, TestimonialGrid } from "@/components/site/testimonials";
import { SectionSkeleton } from "@/components/site/section-skeleton";
import { getPublicSettings } from "@/lib/public/content";

export const metadata: Metadata = {
  title: "Student showcase and reviews",
  description: "Performances by NXD students, video reviews from families, and the latest from our YouTube channel.",
  alternates: { canonical: "/showcase" },
};

export default async function ShowcasePage() {
  const settings = await getPublicSettings();
  return (
    <>
      <Section
        as="h1"
        eyebrow="Student showcase"
        title="Our students, on stage and on camera"
        intro={<p>Performances shared with permission from our students and their families.</p>}
      >
        <div className="stack" style={{ gap: 24 }}>
          <Suspense fallback={<SectionSkeleton cards={3} />}>
            <ShowcaseGrid />
          </Suspense>
          <YouTubeChannel channelId={settings.youtubeChannelId} />
        </div>
      </Section>
      <Section id="reviews" eyebrow="Client feedback" title="Reviews from students and parents">
        <Suspense fallback={<SectionSkeleton cards={3} />}>
          <div className="stack" style={{ gap: 24 }}>
            <ClientVideos />
            <TestimonialGrid />
          </div>
        </Suspense>
      </Section>
    </>
  );
}
