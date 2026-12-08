import { describe, expect, it } from "vitest";
import { curriculumHref, curriculumName, moveItem, parseCurriculumKey, saveCurriculumSchema } from "./curriculum";

describe("curriculum helpers", () => {
  it("moves an item up and down", () => {
    expect(moveItem(["a", "b", "c"], 2, 0)).toEqual(["c", "a", "b"]);
    expect(moveItem(["a", "b", "c"], 0, 1)).toEqual(["b", "a", "c"]);
    expect(moveItem(["a", "b"], 0, 5)).toEqual(["a", "b"]);
  });
  it("reads the list from the URL and ignores unknown plans and grades", () => {
    expect(parseCurriculumKey("2", "Grade 1", [1, 2], ["Grade 1"])).toEqual({ planId: 2, grade: "Grade 1" });
    expect(parseCurriculumKey("9", "Grade 9", [1, 2], ["Grade 1"])).toEqual({ planId: null, grade: null });
    expect(parseCurriculumKey("any", undefined, [1], [])).toEqual({ planId: null, grade: null });
  });
  it("names and links lists", () => {
    expect(curriculumName({ planId: null, grade: null }, () => undefined)).toBe("Every plan · All grades");
    expect(curriculumName({ planId: 2, grade: "Debut" }, () => "Batch")).toBe("Batch · Debut");
    expect(curriculumHref({ planId: 2, grade: "Grade 1" })).toBe("/admin/curriculum?plan=2&grade=Grade+1");
  });
  it("refuses a list with the same lesson twice", () => {
    const id = "6f1c2c5e-4b7a-4c1e-9a7e-2b1f3c4d5e6f";
    expect(saveCurriculumSchema.safeParse({ planId: null, grade: null, lessonIds: [id, id] }).success).toBe(false);
    expect(saveCurriculumSchema.safeParse({ planId: 1, grade: "Debut", lessonIds: [id] }).success).toBe(true);
  });
});
