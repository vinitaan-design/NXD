import { describe, expect, it } from "vitest";
import { isProtectedPath, safeNextPath } from "./routes";

describe("isProtectedPath", () => {
  it.each(["/portal", "/portal/calendar", "/admin", "/admin/access"])("protects %s", (p) => {
    expect(isProtectedPath(p)).toBe(true);
  });
  it.each(["/", "/login", "/portals", "/administrator", "/blog"])("leaves %s public", (p) => {
    expect(isProtectedPath(p)).toBe(false);
  });
});

describe("safeNextPath", () => {
  it("keeps same-site paths with query and hash", () => {
    expect(safeNextPath("/portal/calendar?m=2#today")).toBe("/portal/calendar?m=2#today");
  });
  it.each([
    "https://evil.example/phish",
    "//evil.example",
    "/\\evil.example",
    "javascript:alert(1)",
    "portal",
    "/portal\n",
    "",
  ])("rejects %j", (value) => {
    expect(safeNextPath(value, "/fallback")).toBe("/fallback");
  });
  it("uses the fallback when missing", () => {
    expect(safeNextPath(null)).toBe("/portal");
    expect(safeNextPath(undefined, "/admin")).toBe("/admin");
  });
});
