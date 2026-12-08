import { describe, expect, it } from "vitest";
import { classNoteSchema, monthReportText, noteErrorMessage, ratingLabel, reviewSchema } from "./teaching";

const ids = { classId: "6f1c2b8e-1d2a-4c3b-8e9f-0a1b2c3d4e5f", studentId: "7f1c2b8e-1d2a-4c3b-8e9f-0a1b2c3d4e5f" };
const empty = { covered: "", feedback: "", lessonId: "", practiceTitle: "", practiceDetails: "", practiceDue: "" };

describe("class notes", () => {
  it("needs something written", () => {
    expect(classNoteSchema.safeParse({ ...ids, ...empty }).success).toBe(false);
    const r = classNoteSchema.safeParse({ ...ids, ...empty, feedback: "  Lovely!  " });
    expect(r.success && r.data.feedback).toBe("Lovely!");
    expect(r.success && r.data.covered).toBeNull();
  });
  it("needs a task name when practice details or a date are given", () => {
    const r = classNoteSchema.safeParse({ ...ids, ...empty, covered: "Scales", practiceDue: "2026-12-20" });
    expect(r.success).toBe(false);
    expect(r.success ? null : r.error.issues[0]?.path).toEqual(["practiceTitle"]);
  });
  it("refuses a bad date", () => {
    expect(classNoteSchema.safeParse({ ...ids, ...empty, practiceTitle: "Scales", practiceDue: "20/12/2026" }).success).toBe(false);
  });
  it("explains database errors in plain words", () => {
    expect(noteErrorMessage("not_in_class")).toMatch(/isn't booked/);
    expect(noteErrorMessage("whatever")).toMatch(/Couldn't save/);
  });
});

describe("practice review", () => {
  it("needs a rating or a comment", () => {
    const id = ids.classId;
    expect(reviewSchema.safeParse({ id, rating: "", feedback: "" }).success).toBe(false);
    const r = reviewSchema.safeParse({ id, rating: "4", feedback: "" });
    expect(r.success && r.data.rating).toBe(4);
    expect(ratingLabel(4)).toBe("Very good");
    expect(ratingLabel(null)).toBeNull();
  });
});

describe("monthly report text", () => {
  it("lists classes, notes, practice and payment", () => {
    const text = monthReportText({
      studentName: "Asha Menon",
      month: "2026-12-01",
      classes: [
        { startsAt: "2026-12-03T12:30:00Z", attendance: "Attended", covered: "G and D chords", feedback: "Great changes", lessonTitle: "Chord basics" },
        { startsAt: "2026-12-10T12:30:00Z", attendance: "No-show", covered: null, feedback: null, lessonTitle: null },
      ],
      practice: [
        { title: "Switch chords", done: true },
        { title: "Strum", done: false },
      ],
      paidInr: 2500,
    });
    expect(text).toContain("Asha's music report for December 2026");
    expect(text).toContain("Classes attended: 1 of 2");
    expect(text).toContain("Chord basics: G and D chords");
    expect(text).toContain("Teacher: Great changes");
    expect(text).toContain("Practice tasks handed in: 1 of 2");
    expect(text).toContain("Paid this month:");
  });
  it("leaves out empty sections", () => {
    const text = monthReportText({ studentName: "Ravi", month: "2026-11-01", classes: [], practice: [], paidInr: 0 });
    expect(text).not.toContain("What we worked on");
    expect(text).not.toContain("Paid");
  });
});
