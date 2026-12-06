/**
 * Pure billing rules for manual (UPI) invoicing. Amounts come from the
 * database; this decides which one applies.
 *
 * Price order for one student's month:
 *   1. a custom family price (or a grandfathered fee until its end date)
 *   2. a price locked when they joined (e.g. the beta price they signed up at)
 *   3. the plan's beta price while beta pricing runs, else its list price
 * Then one coupon may take money off.
 */

import { isBetaActive } from "@/lib/public/pricing";

export interface PlanPricing {
  listPrice: number | null;
  betaPrice: number | null;
  betaStartsAt: string | null;
  betaEndsAt: string | null;
}

export interface SubscriptionPricing {
  customPrice: number | null;
  /** Last day (YYYY-MM-DD) the custom price applies; null = no end. */
  priceLockedUntil: string | null;
  lockedPrice: number | null;
}

export type PriceSource = "custom" | "grandfathered" | "locked" | "beta" | "list" | "none";

export const PRICE_SOURCE_LABEL: Record<PriceSource, string> = {
  custom: "Custom family price",
  grandfathered: "Current fee kept",
  locked: "Price locked at joining",
  beta: "Beta price",
  list: "Plan price",
  none: "No price set",
};

export interface MonthlyPrice {
  amount: number | null;
  source: PriceSource;
}

/** The fee for the month that starts on `month` (YYYY-MM-01). */
export function monthlyPrice(sub: SubscriptionPricing, plan: PlanPricing, month: string): MonthlyPrice {
  if (sub.customPrice !== null) {
    if (sub.priceLockedUntil === null) return { amount: sub.customPrice, source: "custom" };
    if (month <= sub.priceLockedUntil) return { amount: sub.customPrice, source: "grandfathered" };
  }
  if (sub.lockedPrice !== null) return { amount: sub.lockedPrice, source: "locked" };
  const on = new Date(`${month}T12:00:00+05:30`);
  if (isBetaActive(plan, on)) return { amount: plan.betaPrice, source: "beta" };
  if (plan.listPrice !== null) return { amount: plan.listPrice, source: "list" };
  return { amount: null, source: "none" };
}

export type DiscountKind = "percent" | "flat";

export interface CouponRule {
  kind: DiscountKind;
  value: number;
  isActive: boolean;
  expiresAt: string | null;
  maxUses: number | null;
  usedCount: number;
  /** Months it applies to on one subscription; null = the first invoice only. */
  durationMonths: number | null;
}

export type CouponProblem = "paused" | "expired" | "used_up";

export const COUPON_PROBLEM_LABEL: Record<CouponProblem, string> = {
  paused: "Paused",
  expired: "Expired",
  used_up: "All uses taken",
};

export function couponProblem(coupon: CouponRule, now: Date): CouponProblem | null {
  if (!coupon.isActive) return "paused";
  if (coupon.expiresAt && new Date(coupon.expiresAt) <= now) return "expired";
  if (coupon.maxUses !== null && coupon.usedCount >= coupon.maxUses) return "used_up";
  return null;
}

/** Whether a coupon still covers this subscription, given invoices that already used it. */
export function couponCoversMonth(coupon: Pick<CouponRule, "durationMonths">, invoicesWithCoupon: number): boolean {
  return invoicesWithCoupon < (coupon.durationMonths ?? 1);
}

/** Rupees off an amount: percent is rounded to the rupee; flat never exceeds the amount. */
export function discountFor(amount: number, coupon: Pick<CouponRule, "kind" | "value">): number {
  if (amount <= 0) return 0;
  const off = coupon.kind === "percent" ? Math.round((amount * Math.min(coupon.value, 100)) / 100) : coupon.value;
  return Math.min(Math.max(off, 0), amount);
}

export function describeCoupon(coupon: Pick<CouponRule, "kind" | "value" | "durationMonths">, inr: (n: number) => string): string {
  const off = coupon.kind === "percent" ? `${coupon.value}% off` : `${inr(coupon.value)} off`;
  const months = coupon.durationMonths;
  return months === null ? `${off} the first month` : months === 1 ? `${off} one month` : `${off} for ${months} months`;
}

/** What is still owed on an invoice. */
export function invoiceBalance(amount: number, discount: number, paid: number): number {
  return Math.max(0, Math.round((amount - discount - paid) * 100) / 100);
}
