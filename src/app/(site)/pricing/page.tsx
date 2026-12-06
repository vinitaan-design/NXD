import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { Section } from "@/components/site/section";
import { PlanGrid } from "@/components/site/plan-grid";
import { SectionSkeleton } from "@/components/site/section-skeleton";
import { Card } from "@/components/ui/card";

export const metadata: Metadata = {
  title: "Plans and pricing",
  description: "Free community access, small live batches, and 1-on-1 guitar, piano and vocal lessons with 4 or 8 classes a month.",
  alternates: { canonical: "/pricing" },
};

const FAQ = [
  {
    q: "Is the trial class really free?",
    a: "Yes. The first class is free and needs no payment details. Your teacher checks your level and suggests a plan.",
  },
  {
    q: "How long is each class?",
    a: "Most 1-on-1 classes are 30 minutes. Some students take 45 minutes; we agree this with you before you start.",
  },
  {
    q: "Can I reschedule a class?",
    a: "Yes, with at least 24 hours' notice, up to your plan's monthly limit. Classes cancelled later count as used. Batch classes follow the batch timetable.",
  },
  {
    q: "How do I pay?",
    a: "Plans are prepaid each month. You pay by UPI against the invoice in your student portal, and we confirm it. Online card payments are coming soon.",
  },
  {
    q: "What if NXD cancels a class?",
    a: "You get the class back, either as a credit or a rescheduled class.",
  },
] as const;

export default function PricingPage() {
  return (
    <>
      <Section
        as="h1"
        eyebrow="Plans and pricing"
        title="Plans for every pace"
        intro={<p>Start free, then choose small live batches or private 1-on-1 classes. Every paid plan starts with a free trial class.</p>}
      >
        <Suspense fallback={<SectionSkeleton cards={4} />}>
          <PlanGrid />
        </Suspense>
      </Section>
      <Section id="faq" eyebrow="Questions" title="Before you sign up">
        <div className="stack">
          {FAQ.map((item) => (
            <Card key={item.q} className="faq">
              <details>
                <summary>{item.q}</summary>
                <p className="muted">{item.a}</p>
              </details>
            </Card>
          ))}
        </div>
        <p className="muted small" style={{ marginTop: 16 }}>
          Full details are in the <Link href="/refunds">refund and cancellation policy</Link>.
        </p>
      </Section>
    </>
  );
}
