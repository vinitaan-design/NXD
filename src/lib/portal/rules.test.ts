import { describe, expect, it } from "vitest";
import { isInviteToken, joinState, portalErrorMessage, trackFor, upiLink, usageRatio } from "./rules";

describe("joinState", () => {
  const start = "2026-12-10T12:00:00.000Z";
  it("opens 10 minutes before the class", () => {
    expect(joinState(start, 30, new Date("2026-12-10T11:49:00Z")).kind).toBe("early");
    expect(joinState(start, 30, new Date("2026-12-10T11:50:00Z")).kind).toBe("open");
  });
  it("stays open until the class ends", () => {
    expect(joinState(start, 30, new Date("2026-12-10T12:30:00Z")).kind).toBe("open");
    expect(joinState(start, 30, new Date("2026-12-10T12:31:00Z")).kind).toBe("ended");
  });
  it("says when it opens", () => {
    const s = joinState(start, 30, new Date("2026-12-09T00:00:00Z"));
    expect(s.kind === "early" && s.opensAt.toISOString()).toBe("2026-12-10T11:50:00.000Z");
  });
});

describe("upiLink", () => {
  it("builds a upi:// link with amount and note", () => {
    const link = upiLink({ upiId: "nxd@okhdfc", payeeName: "NXD", amount: 3999, note: "NXD-2612-0001" });
    expect(link).toBe("upi://pay?pa=nxd%40okhdfc&am=3999.00&cu=INR&tn=NXD-2612-0001&pn=NXD");
  });
  it("refuses bad ids and amounts", () => {
    expect(upiLink({ upiId: "not a upi", payeeName: null, amount: 10, note: "x" })).toBeNull();
    expect(upiLink({ upiId: "a@b", payeeName: null, amount: 0, note: "x" })).toBeNull();
  });
});

describe("helpers", () => {
  it("checks invite tokens", () => {
    expect(isInviteToken("a".repeat(64))).toBe(true);
    expect(isInviteToken("A".repeat(64))).toBe(false);
    expect(isInviteToken("../x")).toBe(false);
    expect(isInviteToken(null)).toBe(false);
  });
  it("maps instruments to tracks", () => {
    expect(trackFor("keyboard")).toBe("keyboard");
    expect(trackFor("drums")).toBe("guitar");
    expect(trackFor(null)).toBe("guitar");
  });
  it("explains database errors", () => {
    expect(portalErrorMessage("limit_reached", "x")).toMatch(/reschedules/);
    expect(portalErrorMessage("something_else", "fallback")).toBe("fallback");
    expect(portalErrorMessage(undefined, "fallback")).toBe("fallback");
  });
  it("caps usage", () => {
    expect(usageRatio(5, 4)).toBe(1);
    expect(usageRatio(1, 0)).toBe(0);
    expect(usageRatio(2, 4)).toBe(0.5);
  });
});
