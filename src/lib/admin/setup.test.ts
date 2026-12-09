import { describe, expect, it } from "vitest";
import { setupGaps, setupSummary, type SetupStudent } from "./setup";

const base: SetupStudent = {
  id: "1",
  name: "Asha",
  planType: "one_on_one",
  hasSlot: true,
  grade: "Grade 1",
  hasLogin: true,
  needsReview: false,
};

describe("setupGaps", () => {
  it("is empty for a fully set up 1-on-1 student", () => {
    expect(setupGaps(base)).toEqual([]);
  });
  it("lists every gap in fixing order", () => {
    expect(setupGaps({ ...base, planType: null, hasSlot: false, grade: null, hasLogin: false, needsReview: true })).toEqual([
      "plan",
      "slot",
      "grade",
      "login",
      "review",
    ]);
  });
  it("doesn't ask batch or free students for a weekly slot", () => {
    expect(setupGaps({ ...base, planType: "batch", hasSlot: false })).toEqual([]);
    expect(setupGaps({ ...base, planType: "free", hasSlot: false })).toEqual([]);
  });
  it("asks 1-on-1 students for a weekly slot", () => {
    expect(setupGaps({ ...base, hasSlot: false })).toEqual(["slot"]);
  });
});

describe("setupSummary", () => {
  it("counts ready students and sorts the rest by most gaps, then name", () => {
    const summary = setupSummary([
      base,
      { ...base, id: "2", name: "Zoe", grade: null },
      { ...base, id: "3", name: "Bina", grade: null },
      { ...base, id: "4", name: "Ravi", planType: null, hasSlot: false },
    ]);
    expect(summary.total).toBe(4);
    expect(summary.ready).toBe(1);
    expect(summary.todo.map((r) => r.name)).toEqual(["Ravi", "Bina", "Zoe"]);
  });
  it("handles no students", () => {
    expect(setupSummary([])).toEqual({ total: 0, ready: 0, todo: [] });
  });
});
