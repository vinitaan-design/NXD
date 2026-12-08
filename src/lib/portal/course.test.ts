import { describe, expect, it } from "vitest";
import { courseSteps } from "./course";

describe("courseSteps", () => {
  const lessons = [
    { id: "a", done: true },
    { id: "b", done: false },
    { id: "c", done: false },
  ];
  it("follows the course order and marks the first unfinished lesson as next", () => {
    const steps = courseSteps(["c", "a", "b"], lessons);
    expect(steps.map((s) => [s.lesson.id, s.step, s.next])).toEqual([
      ["c", 1, true],
      ["a", 2, false],
      ["b", 3, false],
    ]);
  });
  it("skips lessons the student can't open and has no next step when all are done", () => {
    const steps = courseSteps(["x", "a"], lessons);
    expect(steps.map((s) => [s.lesson.id, s.step, s.next])).toEqual([["a", 1, false]]);
  });
});
