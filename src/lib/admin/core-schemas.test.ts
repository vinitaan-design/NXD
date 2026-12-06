import { describe, expect, it } from "vitest";
import { couponCreateSchema, planUpdateSchema, recordPaymentSchema, rescheduleSchema, slotCreateSchema } from "./core-schemas";

const id = "00000000-0000-4000-8000-000000000001";

describe("admin core schemas", () => {
  it("won't show a paid plan without a price, or a beta above list", () => {
    const base = {
      id: "2", type: "one_on_one", name: "1-on-1", listPrice: "", wasPrice: "", betaPrice: "", betaStartsOn: "", betaEndsOn: "",
      sessionsPerMonth: "4", reschedulesPerMonth: "1", rescheduleNoticeHours: "24", sessionDuration: "30", isActive: "on",
    };
    expect(planUpdateSchema.safeParse(base).success).toBe(false);
    expect(planUpdateSchema.safeParse({ ...base, listPrice: "3,000", betaPrice: "3500" }).success).toBe(false);
    const ok = planUpdateSchema.safeParse({ ...base, listPrice: "₹3,000", betaPrice: "2400" });
    expect(ok.success && ok.data.listPrice).toBe(3000);
  });
  it("normalises coupon codes and caps percent", () => {
    const r = couponCreateSchema.safeParse({ code: " nxdbeta ", kind: "percent", value: "10", durationMonths: "", maxUses: "", expiresOn: "" });
    expect(r.success && r.data.code).toBe("NXDBETA");
    expect(couponCreateSchema.safeParse({ code: "BIG", kind: "percent", value: "150", durationMonths: "", maxUses: "", expiresOn: "" }).success).toBe(false);
  });
  it("parses a payment split sent as JSON", () => {
    const r = recordPaymentSchema.safeParse({
      householdId: id, paidOn: "2026-12-03", amount: "4000", method: "upi", reference: "", note: "",
      allocations: JSON.stringify([{ studentId: id, programId: 4, amount: 4000, invoiceId: null }]),
    });
    expect(r.success).toBe(true);
    expect(recordPaymentSchema.safeParse({ householdId: id, paidOn: "2026-12-03", amount: "4000", method: "upi", allocations: "[]" }).success).toBe(false);
  });
  it("reads IST times and Meet links", () => {
    const r = rescheduleSchema.safeParse({ classId: id, startsAt: "2026-12-10T18:30", duration: "", meetUrl: "", requestId: "" });
    expect(r.success && r.data.startsAt).toBe("2026-12-10T13:00:00.000Z");
    const bad = slotCreateSchema.safeParse({ studentId: id, weekday: "6", startTime: "18:00", duration: "30", teacherId: "", meetUrl: "https://zoom.us/j/1", validFrom: "2026-12-06" });
    expect(bad.success).toBe(false);
  });
});
