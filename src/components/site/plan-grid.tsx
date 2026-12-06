import Link from "next/link";
import { cacheLife, cacheTag } from "next/cache";
import { LinkButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { SESSION_MINUTES_DEFAULT } from "@/lib/public/copy";
import { getPlans, PUBLIC_TAGS } from "@/lib/public/content";
import { formatInr, periodLabel, planBlurb, planFeatures, priceView, sortPlans, type PublicPlan } from "@/lib/public/pricing";

function dateLabel(iso: string): string {
  return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
}

function PlanCard({ plan, now }: { plan: PublicPlan; now: Date }) {
  const price = priceView(plan, now);
  const isFree = plan.type === "free";
  const headingId = `plan-${plan.slug}`;
  return (
    <Card className={plan.isPopular ? "plan plan-featured" : "plan"} aria-labelledby={headingId}>
      <div className="row between">
        <h3 id={headingId}>{plan.name}</h3>
        {plan.isPopular ? <Chip tone="brand">Most popular</Chip> : null}
        {price.isBeta ? <Chip tone="accent">Beta price</Chip> : null}
      </div>
      <div>
        {price.amount === null ? (
          <p className="price-tbc">Price on request</p>
        ) : (
          <p className="price">
            {isFree ? "Free" : formatInr(price.amount)}
            {price.compareAt !== null ? (
              <s>
                <span className="sr-only">was </span>
                {formatInr(price.compareAt)}
              </s>
            ) : null}
            {!isFree ? <span className="price-period">{periodLabel(plan.billingPeriodMonths)}</span> : null}
          </p>
        )}
        <p className="muted small">
          {price.perClass !== null ? `${formatInr(price.perClass)} per class` : null}
          {price.perClass !== null && price.perMonth !== null ? " · " : null}
          {price.perMonth !== null ? `${formatInr(price.perMonth)} a month` : null}
          {price.isBeta && price.betaEndsAt ? ` · beta price until ${dateLabel(price.betaEndsAt)}` : null}
        </p>
      </div>
      <p className="muted small">{planBlurb(plan)}</p>
      <ul>
        {planFeatures(plan, SESSION_MINUTES_DEFAULT).map((f) => (
          <li key={f}>{f}</li>
        ))}
      </ul>
      {isFree ? (
        <LinkButton href="/signup" block>
          Create free account
        </LinkButton>
      ) : (
        <LinkButton href={`/signup?plan=${encodeURIComponent(plan.slug)}`} variant={plan.isPopular ? "primary" : "default"} block>
          Choose {plan.name}
        </LinkButton>
      )}
    </Card>
  );
}

/** Plans and prices from the database. Hidden plans (no price yet) are not returned by RLS. */
export async function PlanGrid() {
  "use cache";
  cacheLife("minutes");
  cacheTag(PUBLIC_TAGS.plans);
  const result = await getPlans();
  if (!result.ok) {
    return (
      <ErrorState title="Plans didn't load">
        Refresh the page, or message us on WhatsApp for current fees.
      </ErrorState>
    );
  }
  const plans = sortPlans(result.data);
  const now = new Date();
  const paid = plans.filter((p) => p.type !== "free");
  if (!plans.length) {
    return (
      <EmptyState title="Plans are being updated" action={<LinkButton href="/book-trial" variant="primary">Book a free trial class</LinkButton>}>
        <p>Book a free trial and we&apos;ll share current fees on WhatsApp.</p>
      </EmptyState>
    );
  }
  return (
    <div className="stack" style={{ gap: 16 }}>
      <div className="grid g4">
        {plans.map((plan) => (
          <PlanCard key={plan.slug} plan={plan} now={now} />
        ))}
        {paid.length === 0 ? (
          <Card className="plan">
            <h3>Batch and 1-on-1 plans</h3>
            <p className="price-tbc">Fees on request</p>
            <ul>
              <li>Small live batches every month</li>
              <li>1-on-1 classes, 4 or 8 a month</li>
              <li>A fixed weekly slot with your teacher</li>
            </ul>
            <LinkButton href="/book-trial" variant="primary" block>
              Start with a free trial
            </LinkButton>
          </Card>
        ) : null}
      </div>
      <p className="muted small">
        Switch or cancel any time from your portal. The first class is a free trial with no commitment. See the{" "}
        <Link href="/refunds">refund and cancellation policy</Link>.
      </p>
    </div>
  );
}
