import { describe, expect, it } from "vitest";
import { choicesFromText, cleanChoices, DEFAULT_STUDENT_LEVELS, parseStudentLevels, pickChoice } from "./levels";

describe("parseStudentLevels", () => {
  it("falls back to the defaults when nothing is stored", () => {
    expect(parseStudentLevels(null)).toEqual(DEFAULT_STUDENT_LEVELS);
    expect(parseStudentLevels({ grades: [], levels: "x" })).toEqual(DEFAULT_STUDENT_LEVELS);
  });
  it("uses the stored lists", () => {
    expect(parseStudentLevels({ grades: ["Initial", "Grade 1"], levels: ["New"] })).toEqual({ grades: ["Initial", "Grade 1"], levels: ["New"] });
  });
  it("has the grades and levels Vini asked for", () => {
    expect(DEFAULT_STUDENT_LEVELS.grades[0]).toBe("Premiere");
    expect(DEFAULT_STUDENT_LEVELS.grades).toContain("Grade 8");
    expect(DEFAULT_STUDENT_LEVELS.grades.at(-1)).toBe("NA");
    expect(DEFAULT_STUDENT_LEVELS.levels).toEqual(["Beginner", "Intermediate", "Advanced"]);
  });
});

describe("cleanChoices and choicesFromText", () => {
  it("trims, drops blanks and repeats, keeps order", () => {
    expect(choicesFromText(" Debut \n\nGrade 1\ngrade 1\r\n  Grade   2 ")).toEqual(["Debut", "Grade 1", "Grade 2"]);
  });
  it("drops non-text and over-long entries and caps the list", () => {
    expect(cleanChoices([1, "x".repeat(41), "ok"])).toEqual(["ok"]);
    expect(cleanChoices(Array.from({ length: 40 }, (_, i) => `G${i}`))).toHaveLength(30);
  });
});

describe("pickChoice", () => {
  it("accepts listed values and the current value, rejects others", () => {
    expect(pickChoice("Debut", ["Debut"], null)).toBe("Debut");
    expect(pickChoice("Old name", ["Debut"], "Old name")).toBe("Old name");
    expect(pickChoice("Hacked", ["Debut"], null)).toBeNull();
    expect(pickChoice(null, ["Debut"], "Debut")).toBeNull();
  });
});
