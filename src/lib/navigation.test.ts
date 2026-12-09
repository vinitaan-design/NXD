import { describe, expect, it } from "vitest";
import { ADMIN_NAV, isActive, menuItems, placeholderSections, PORTAL_NAV } from "./navigation";

describe("navigation", () => {
  it("has unique keys and hrefs", () => {
    for (const items of [PORTAL_NAV, ADMIN_NAV]) {
      expect(new Set(items.map((i) => i.key)).size).toBe(items.length);
      expect(new Set(items.map((i) => i.href)).size).toBe(items.length);
    }
  });
  it("has every admin and portal section built", () => {
    expect(placeholderSections(ADMIN_NAV)).not.toContain("access");
    expect(placeholderSections(ADMIN_NAV)).not.toContain("feedback");
    for (const key of ["students", "schedule", "payments", "pricing"]) expect(placeholderSections(ADMIN_NAV)).not.toContain(key);
    expect(placeholderSections(ADMIN_NAV)).not.toContain("curriculum");
    expect(placeholderSections(ADMIN_NAV)).toEqual([]);
    expect(placeholderSections(PORTAL_NAV)).toEqual([]);
  });
  it("marks only the exact root as active for the overview", () => {
    const overview = PORTAL_NAV[0]!;
    expect(isActive(overview, "/portal")).toBe(true);
    expect(isActive(overview, "/portal/calendar")).toBe(false);
  });
  it("keeps each menu inside its own area", () => {
    for (const item of PORTAL_NAV) expect(item.href.startsWith("/portal")).toBe(true);
    for (const item of ADMIN_NAV) expect(item.href.startsWith("/admin")).toBe(true);
    expect(ADMIN_NAV.map((i) => i.key)).toContain("teaching");
  });
  it("leaves hidden items out of the menu but keeps them findable", () => {
    expect(menuItems(PORTAL_NAV).map((i) => i.key)).not.toContain("videos");
    expect(PORTAL_NAV.map((i) => i.key)).toContain("videos");
  });
});
