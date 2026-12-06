import { describe, expect, it } from "vitest";
import { addMonths, fmtClock, fromIstInput, istDate, monthGrid, monthRange, parseMonthParam, toIstInput } from "./time";

describe("IST time helpers", () => {
  it("round-trips a datetime-local value typed in IST", () => {
    const iso = fromIstInput("2026-12-10T18:30");
    expect(iso).toBe("2026-12-10T13:00:00.000Z");
    expect(toIstInput(iso ?? "")).toBe("2026-12-10T18:30");
    expect(fromIstInput("10/12/2026 6pm")).toBeNull();
  });
  it("uses the IST calendar day, not the server's", () => {
    expect(istDate(new Date("2026-12-31T19:00:00Z"))).toBe("2027-01-01");
  });
  it("moves across years and parses month params", () => {
    expect(addMonths("2026-12-01", 1)).toBe("2027-01-01");
    expect(addMonths("2027-01-01", -2)).toBe("2026-11-01");
    expect(parseMonthParam("2026-13", "2026-12-01")).toBe("2026-12-01");
    expect(parseMonthParam("2027-02", "2026-12-01")).toBe("2027-02-01");
  });
  it("gives month bounds in IST", () => {
    expect(monthRange("2026-12-01")).toEqual({ from: "2026-11-30T18:30:00.000Z", to: "2026-12-31T18:30:00.000Z" });
  });
  it("lays a month out Monday first", () => {
    const grid = monthGrid("2026-12-01"); // 1 Dec 2026 is a Tuesday
    expect(grid[0]).toBeNull();
    expect(grid[1]).toBe("2026-12-01");
    expect(grid.filter(Boolean)).toHaveLength(31);
  });
  it("formats clock times", () => {
    expect(fmtClock("18:05")).toBe("6:05 pm");
    expect(fmtClock("00:30:00")).toBe("12:30 am");
  });
});
