import type { Metadata } from "next";
import { Suspense } from "react";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/states";
import { TrialForm } from "@/components/site/enquiry-forms";
import { getPublicSettings } from "@/lib/public/content";
import { TRIAL_INSTRUMENTS } from "@/lib/public/enquiry-schema";

export const metadata: Metadata = {
  title: "Book a free trial class",
  description: "Book a free live online trial class for guitar, piano, vocals, ukulele or drums. No payment needed.",
  alternates: { canonical: "/book-trial" },
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const INSTRUMENT_VALUES: readonly string[] = TRIAL_INSTRUMENTS.map((i) => i.value);

async function TrialFormWithDefaults({ searchParams, whatsappUrl }: { searchParams: SearchParams; whatsappUrl: string }) {
  const params = await searchParams;
  const requested = typeof params.instrument === "string" ? params.instrument : undefined;
  const instrument = requested && INSTRUMENT_VALUES.includes(requested) ? requested : undefined;
  return <TrialForm whatsappUrl={whatsappUrl} defaultInstrument={instrument} />;
}

function FormSkeleton() {
  return (
    <div className="stack" aria-busy="true">
      <span className="sr-only">Loading the form…</span>
      {Array.from({ length: 5 }, (_, i) => (
        <Skeleton key={i} height={44} />
      ))}
    </div>
  );
}

const NEXT_STEPS = [
  "We message you on WhatsApp within one working day to fix a time.",
  "You get a Google Meet link for a live class with your teacher.",
  "After the class, your teacher suggests a plan. No pressure to sign up.",
] as const;

export default async function BookTrialPage({ searchParams }: { searchParams: SearchParams }) {
  const settings = await getPublicSettings();
  return (
    <section className="wrap trial" aria-labelledby="trial-title">
      <div className="stack">
        <div className="eyebrow">Free trial class</div>
        <h1 id="trial-title" className="page-title">
          Book a free trial class
        </h1>
        <p className="lead muted">A live online class with one of our teachers. Free, with nothing to pay and nothing to cancel.</p>
        <h2 className="h3" style={{ marginTop: 16 }}>
          What happens next
        </h2>
        <ol className="next-steps">
          {NEXT_STEPS.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ol>
      </div>
      <Card>
        <Suspense fallback={<FormSkeleton />}>
          <TrialFormWithDefaults searchParams={searchParams} whatsappUrl={settings.whatsappUrl} />
        </Suspense>
      </Card>
    </section>
  );
}
