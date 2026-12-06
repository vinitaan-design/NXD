import type { Json } from "@/lib/supabase/database.types";

/** Choices for a student's exam grade and playing level. Admins edit them in Admin > Students. */
export interface StudentLevels {
  grades: string[];
  levels: string[];
}

export const STUDENT_LEVELS_KEY = "student_levels";
export const MAX_CHOICES = 30;
export const MAX_CHOICE_LENGTH = 40;

export const DEFAULT_STUDENT_LEVELS: StudentLevels = {
  grades: ["Premiere", "Debut", "Grade 1", "Grade 2", "Grade 3", "Grade 4", "Grade 5", "Grade 6", "Grade 7", "Grade 8", "NA"],
  levels: ["Beginner", "Intermediate", "Advanced"],
};

/** Trims, drops blanks, over-long entries and repeats (case-insensitive), and caps the list. */
export function cleanChoices(items: readonly unknown[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of items) {
    if (typeof item !== "string") continue;
    const value = item.trim().replace(/\s+/g, " ");
    const key = value.toLowerCase();
    if (!value || value.length > MAX_CHOICE_LENGTH || seen.has(key)) continue;
    seen.add(key);
    out.push(value);
    if (out.length === MAX_CHOICES) break;
  }
  return out;
}

/** Reads the stored setting, falling back to the defaults for a missing or empty list. */
export function parseStudentLevels(value: Json | null | undefined): StudentLevels {
  const obj = value && typeof value === "object" && !Array.isArray(value) ? value : {};
  const list = (key: keyof StudentLevels) => {
    const raw = obj[key];
    const cleaned = Array.isArray(raw) ? cleanChoices(raw) : [];
    return cleaned.length ? cleaned : DEFAULT_STUDENT_LEVELS[key];
  };
  return { grades: list("grades"), levels: list("levels") };
}

/** One choice per line, as typed into the admin form. */
export function choicesFromText(text: string): string[] {
  return cleanChoices(text.split(/\r?\n/));
}

/**
 * Accepts a value from a form only if it is one of the current choices, or
 * the value the student already has (so a renamed choice doesn't block saving).
 */
export function pickChoice(value: string | null, choices: readonly string[], current: string | null): string | null {
  if (!value) return null;
  if (choices.includes(value) || value === current) return value;
  return null;
}

export function toOptions(choices: readonly string[]): { value: string; label: string }[] {
  return choices.map((c) => ({ value: c, label: c }));
}
