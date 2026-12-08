/** Lessons in course order, with the first one not yet done marked as next. */
export function courseSteps<T extends { id: string; done: boolean }>(order: readonly string[], lessons: readonly T[]): { lesson: T; step: number; next: boolean }[] {
  const byId = new Map(lessons.map((l) => [l.id, l]));
  const ordered = order.flatMap((id) => {
    const lesson = byId.get(id);
    return lesson ? [lesson] : [];
  });
  const nextIndex = ordered.findIndex((l) => !l.done);
  return ordered.map((lesson, i) => ({ lesson, step: i + 1, next: i === nextIndex }));
}
