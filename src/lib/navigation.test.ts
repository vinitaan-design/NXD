import { describe, expect, it } from "vitest";
import { ADMIN_NAV, isActive, placeholderSections, PORTAL_NAV } from "./navigation";

describe("navigation", () => {
  it("has unique keys and hrefs", () => {
    for (const items of [PORTAL_NAV, ADMIN_NAV]) {
      expect(new Set(items.map((i) => i.key)).size).toBe(items.length);
      expect(new Set(items.map((i) => i.href)).size).toBe(items.length);
    }
  });
  it("routes every unbuilt section through the placeholder page", () => {
    expect(placeholderSections(ADMIN_NAV)).not.toContain("access");
    expect(placeholderSections(ADMIN_NAV)).not.toContain("feedback");
    for (const key of ["students", "schedule", "payments", "pricing"]) expect(placeholderSections(ADMIN_NAV)).not.toContain(key);
    expect(placeholderSections(ADMIN_NAV)).not.toContain("curriculum");
    expect(placeholderSections(ADMIN_NAV)).toContain("blog");
    expect(placeholderSections(ADMIN_NAV)).not.toContain("website");
    expect(placeholderSections(PORTAL_NAV)).toEqual([]);
  });
  it("marks only the exact root as active for the overview", () => {
    const overview = PORTAL_NAV[0]!;
    expect(isActive(overview, "/portal")).toBe(true);
    expect(isActive(overview, "/portal/calendar")).toBe(false);
  });
});
