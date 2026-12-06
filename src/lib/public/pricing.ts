/**
 * Pure pricing helpers for the public plan cards. Prices and plan rules come
 * from the plans table (admin-editable); nothing here hardcodes an amount.
 */

export type PlanType = "free" | "batch" | "one_on_one";

export interface PublicPlan {
  slug: string;
  name: string;
  type: PlanType;
  sessionsPerMonth: number;
  reschedulesPerMonth: number;
  rescheduleNoticeHours: number;
  billingPeriodMonths: number;
  listPrice: number | null;
  wasPrice: number | null;
  betaPrice: number | null;
  betaStartsAt: string | null;
  betaEndsAt: string | null;
  isPopular: boolean;
}

export interface PriceView {
  /** What the visitor pays for one billing period, or null when no price is set. */
  amount: number | null;
  /** A higher reference price to show struck through, if any. */
  compareAt: number | null;
  /** Price per month when the plan bills for several months. */
  perMonth: number | null;
  /** Price per class, for plans with a fixed number of classes. */
  perClass: number | null;
  /** True when the beta price applies right now. */
  isBeta: boolean;
  betaEndsAt: string | null;
}

export function isBetaActive(plan: Pick<PublicPlan, "betaPrice" | "betaStartsAt" | "betaEndsAt">, now: Date): boolean {
  if (plan.betaPrice === null) return false;
  if (plan.betaStartsAt && new Date(plan.betaStartsAt) > now) return false;
  if (plan.betaEndsAt && new Date(plan.betaEndsAt) <= now) return false;
  return true;
}

export function priceView(plan: PublicPlan, now: Date): PriceView {
  const beta = isBetaActive(plan, now);
  const amount = beta ? plan.betaPrice : plan.listPrice;
  const reference = beta ? plan.listPrice : plan.wasPrice;
  const compareAt = amount !== null && reference !== null && reference > amount ? reference : null;
  const months = Math.max(1, plan.billingPeriodMonths);
  const perMonth = amount !== null && months > 1 ? amount / months : null;
  const classes = plan.sessionsPerMonth * months;
  const perClass = amount !== null && amount > 0 && classes > 0 ? amount / classes : null;
  return { amount, compareAt, perMonth, perClass, isBeta: beta, betaEndsAt: beta ? plan.betaEndsAt : null };
}

const INR = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });

export function formatInr(amount: number): string {
  return INR.format(Math.round(amount));
}

export function periodLabel(months: number): string {
  if (months <= 1) return "a month";
  if (months === 12) return "a year";
  return `for ${months} months`;
}

/** Plain-language features derived from the plan's own rules. */
export function planFeatures(plan: PublicPlan, sessionMinutes: number): string[] {
  switch (plan.type) {
    case "free":
      return [
        "Getting-started lessons for guitar, piano and vocals",
        "The school calendar, view only",
        "The NXD WhatsApp community",
      ];
    case "batch": {
      const classes = plan.sessionsPerMonth > 0 ? `${plan.sessionsPerMonth} live group classes a month` : "Live small-group classes every week";
      return [classes, "A fixed batch timetable", "Class notes from your teacher"];
    }
    case "one_on_one": {
      const features = [
        `${plan.sessionsPerMonth} private classes a month, ${sessionMinutes} min each`,
        plan.sessionsPerMonth > 4 ? "Fixed weekly slots with your teacher" : "A fixed weekly slot with your teacher",
      ];
      if (plan.reschedulesPerMonth > 0) {
        const n = plan.reschedulesPerMonth;
        features.push(`Reschedule ${n} ${n === 1 ? "class" : "classes"} a month with ${plan.rescheduleNoticeHours} h notice`);
      }
      return features;
    }
  }
}

/** Paid plans first by sort order is the database's job; this keeps the free plan first and packs after monthly plans. */
export function sortPlans(plans: readonly PublicPlan[]): PublicPlan[] {
  const rank = (p: PublicPlan) => (p.type === "free" ? 0 : 1) * 10 + (p.billingPeriodMonths > 1 ? 1 : 0);
  return [...plans].sort((a, b) => rank(a) - rank(b));
}
