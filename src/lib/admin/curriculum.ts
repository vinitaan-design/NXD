import { z } from "zod";

/**
 * A curriculum list is picked by plan and grade. "any" means the list is for
 * every plan (Free included) or every grade.
 */
export const ANY = "any";

export interface CurriculumKey {
  planId: number | null;
  grade: string | null;
}

const MAX_LESSONS = 500;

/** Reads ?plan=…&grade=… from the URL. Unknown values fall back to "any". */
export function parseCurriculumKey(
  plan: string | undefined,
  grade: string | undefined,
  planIds: readonly number[],
  grades: readonly string[],
): CurriculumKey {
  const planId = plan && /^\d+$/.test(plan) ? Number(plan) : null;
  return {
    planId: planId !== null && planIds.includes(planId) ? planId : null,
    grade: grade && grades.includes(grade) ? grade : null,
  };
}

export function curriculumHref({ planId, grade }: CurriculumKey): string {
  const params = new URLSearchParams({ plan: planId === null ? ANY : String(planId), grade: grade ?? ANY });
  return `/admin/curriculum?${params.toString()}`;
}

/** "Everyone · All grades", "Batch (monthly) · Grade 1" … */
export function curriculumName(key: CurriculumKey, planName: (id: number) => string | undefined): string {
  const plan = key.planId === null ? "Every plan" : (planName(key.planId) ?? "A removed plan");
  return `${plan} · ${key.grade ?? "All grades"}`;
}

/** Moves one item from one index to another, returning a new array. */
export function moveItem<T>(items: readonly T[], from: number, to: number): T[] {
  if (from === to || from < 0 || from >= items.length || to < 0 || to >= items.length) return [...items];
  const next = [...items];
  const [moved] = next.splice(from, 1);
  if (moved === undefined) return [...items];
  next.splice(to, 0, moved);
  return next;
}

export const saveCurriculumSchema = z.object({
  planId: z.number().int().min(1).max(32767).nullable(),
  grade: z.string().trim().min(1).max(40).nullable(),
  lessonIds: z
    .array(z.uuid())
    .max(MAX_LESSONS, { message: `A list can hold up to ${MAX_LESSONS} lessons.` })
    .refine((ids) => new Set(ids).size === ids.length, { message: "A lesson is in the list twice. Refresh and try again." }),
});

export type SaveCurriculumInput = z.input<typeof saveCurriculumSchema>;

export type SaveCurriculumResult = { ok: true; count: number } | { ok: false; message: string };
