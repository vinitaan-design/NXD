import { describe, expect, it } from "vitest";
import { couponCoversMonth, couponProblem, discountFor, invoiceBalance, monthlyPrice, type CouponRule } from "./billing";

const plan = { listPrice: 3000, betaPrice: 2400, betaStartsAt: "2026-12-01T00:00:00+05:30", betaEndsAt: "2027-01-01T00:00:00+05:30" };
const noSub = { customPrice: null, priceLockedUntil: null, lockedPrice: null };

describe("monthlyPrice", () => {
  it("uses the beta price inside the beta window, then the list price", () => {
    expect(monthlyPrice(noSub, plan, "2026-12-01")).toEqual({ amount: 2400, source: "beta" });
    expect(monthlyPrice(noSub, plan, "2027-01-01")).toEqual({ amount: 3000, source: "list" });
  });
  it("lets a custom family price win, and keeps a grandfathered fee only until its date", () => {
    expect(monthlyPrice({ ...noSub, customPrice: 2000 }, plan, "2027-05-01")).toEqual({ amount: 2000, source: "custom" });
    const kept = { ...noSub, customPrice: 1800, priceLockedUntil: "2027-02-28" };
    expect(monthlyPrice(kept, plan, "2027-02-01")).toEqual({ amount: 1800, source: "grandfathered" });
    expect(monthlyPrice(kept, plan, "2027-03-01")).toEqual({ amount: 3000, source: "list" });
  });
  it("keeps a price locked at joining after the beta ends", () => {
    expect(monthlyPrice({ ...noSub, lockedPrice: 2400 }, plan, "2027-04-01")).toEqual({ amount: 2400, source: "locked" });
  });
  it("reports a plan with no price", () => {
    expect(monthlyPrice(noSub, { listPrice: null, betaPrice: null, betaStartsAt: null, betaEndsAt: null }, "2026-12-01")).toEqual({
      amount: null,
      source: "none",
    });
  });
});

describe("coupons", () => {
  const base: CouponRule = { kind: "percent", value: 10, isActive: true, expiresAt: null, maxUses: null, usedCount: 0, durationMonths: null };
  const now = new Date("2026-12-06T10:00:00Z");
  it("finds why a coupon can't be used", () => {
    expect(couponProblem(base, now)).toBeNull();
    expect(couponProblem({ ...base, isActive: false }, now)).toBe("paused");
    expect(couponProblem({ ...base, expiresAt: "2026-12-01T00:00:00Z" }, now)).toBe("expired");
    expect(couponProblem({ ...base, maxUses: 5, usedCount: 5 }, now)).toBe("used_up");
  });
  it("applies for the first month only unless it has a duration", () => {
    expect(couponCoversMonth({ durationMonths: null }, 0)).toBe(true);
    expect(couponCoversMonth({ durationMonths: null }, 1)).toBe(false);
    expect(couponCoversMonth({ durationMonths: 3 }, 2)).toBe(true);
    expect(couponCoversMonth({ durationMonths: 3 }, 3)).toBe(false);
  });
  it("rounds percent discounts and caps flat ones", () => {
    expect(discountFor(2499, { kind: "percent", value: 10 })).toBe(250);
    expect(discountFor(500, { kind: "flat", value: 800 })).toBe(500);
    expect(discountFor(0, { kind: "flat", value: 100 })).toBe(0);
  });
  it("computes what is left on an invoice", () => {
    expect(invoiceBalance(3000, 300, 1000)).toBe(1700);
    expect(invoiceBalance(3000, 0, 3500)).toBe(0);
  });
});
