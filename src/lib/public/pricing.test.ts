import { describe, expect, it } from "vitest";
import { formatInr, isBetaActive, periodLabel, planBlurb, planFeatures, priceView, sortPlans, type PublicPlan } from "./pricing";

const base: PublicPlan = {
  slug: "one-on-one-4",
  name: "1-on-1 · 4 sessions",
  type: "one_on_one",
  sessionsPerMonth: 4,
  reschedulesPerMonth: 1,
  rescheduleNoticeHours: 24,
  billingPeriodMonths: 1,
  listPrice: 3200,
  wasPrice: null,
  betaPrice: null,
  betaStartsAt: null,
  betaEndsAt: null,
  isPopular: false,
};
const NOW = new Date("2026-12-06T10:00:00Z");

describe("priceView", () => {
  it("uses the list price and shows the per-class price", () => {
    const v = priceView(base, NOW);
    expect(v).toMatchObject({ amount: 3200, compareAt: null, perClass: 800, perMonth: null, isBeta: false });
  });

  it("applies the beta price inside its window and strikes through the list price", () => {
    const plan = { ...base, betaPrice: 2600, betaStartsAt: "2026-12-01T00:00:00Z", betaEndsAt: "2026-12-31T18:30:00Z" };
    expect(priceView(plan, NOW)).toMatchObject({ amount: 2600, compareAt: 3200, isBeta: true, betaEndsAt: plan.betaEndsAt });
  });

  it("ignores the beta price before it starts and after it ends", () => {
    expect(isBetaActive({ betaPrice: 1, betaStartsAt: "2027-01-01T00:00:00Z", betaEndsAt: null }, NOW)).toBe(false);
    expect(isBetaActive({ betaPrice: 1, betaStartsAt: null, betaEndsAt: "2026-12-06T10:00:00Z" }, NOW)).toBe(false);
    expect(isBetaActive({ betaPrice: 1, betaStartsAt: null, betaEndsAt: null }, NOW)).toBe(true);
  });

  it("shows a was price only when it is higher", () => {
    expect(priceView({ ...base, wasPrice: 4000 }, NOW).compareAt).toBe(4000);
    expect(priceView({ ...base, wasPrice: 3000 }, NOW).compareAt).toBeNull();
  });

  it("works out monthly and per-class prices for a 3-month pack", () => {
    const v = priceView({ ...base, billingPeriodMonths: 3, listPrice: 8640 }, NOW);
    expect(v.perMonth).toBe(2880);
    expect(v.perClass).toBe(720);
  });

  it("returns no amount when no price is set, and no per-class price for free plans", () => {
    expect(priceView({ ...base, listPrice: null }, NOW).amount).toBeNull();
    expect(priceView({ ...base, type: "free", sessionsPerMonth: 0, listPrice: 0 }, NOW).perClass).toBeNull();
  });
});

describe("labels and features", () => {
  it("formats rupees in the Indian style", () => {
    expect(formatInr(108000)).toBe("₹1,08,000");
  });
  it("names the billing period", () => {
    expect(periodLabel(1)).toBe("a month");
    expect(periodLabel(3)).toBe("for 3 months");
    expect(periodLabel(12)).toBe("a year");
  });
  it("derives features from the plan's rules", () => {
    expect(planFeatures(base, 30)).toEqual([
      "4 private classes a month, 30 min (45 min on request)",
      "A fixed weekly slot with your teacher",
      "Reschedule 1 class a month with 24 h notice",
    ]);
    const eight = { ...base, sessionsPerMonth: 8, reschedulesPerMonth: 2 };
    expect(planFeatures(eight, 30).slice(1)).toEqual(["Two fixed weekly slots", "Reschedule 2 classes a month with 24 h notice"]);
    expect(planBlurb(base)).toBe("One private class a week.");
    expect(planBlurb(eight)).toBe("Twice a week, for faster progress.");
  });
  it("puts the free plan first and packs after monthly plans", () => {
    const plans = [
      { ...base, slug: "pack", billingPeriodMonths: 3 },
      { ...base, slug: "monthly" },
      { ...base, slug: "free", type: "free" as const },
    ];
    expect(sortPlans(plans).map((p) => p.slug)).toEqual(["free", "monthly", "pack"]);
  });
});
