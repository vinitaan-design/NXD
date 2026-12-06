import type { Metadata } from "next";
import { Suspense } from "react";
import { Section } from "@/components/site/section";
import { TeamGrid } from "@/components/site/team-grid";
import { SectionSkeleton } from "@/components/site/section-skeleton";
import { LinkButton } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "Meet the team",
  description: "Certified music teachers with 10 to 35 years of experience teaching guitar, piano, vocals, ukulele and drums online.",
  alternates: { canonical: "/team" },
};

export default function TeamPage() {
  return (
    <Section
      as="h1"
      eyebrow="Meet the team"
      title="Your teachers"
      intro={<p>Internationally certified musicians who have taught for 10 to 35 years each. Small classes mean your teacher knows you by name.</p>}
      action={
        <LinkButton href="/book-trial" variant="primary">
          Book a free trial class
        </LinkButton>
      }
    >
      <Suspense fallback={<SectionSkeleton cards={4} />}>
        <TeamGrid detailed />
      </Suspense>
    </Section>
  );
}
