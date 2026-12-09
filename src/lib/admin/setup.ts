/**
 * Student setup checks for the admin overview. A student is ready when the
 * portal can show them real classes and bills: a plan, a weekly slot (1-on-1
 * only), an exam grade, a family portal login, and no import flag left open.
 */

export type PlanType = "free" | "batch" | "one_on_one";

export interface SetupStudent {
  id: string;
  name: string;
  /** Type of the student's current plan, or null when they have none. */
  planType: PlanType | null;
  hasSlot: boolean;
  grade: string | null;
  hasLogin: boolean;
  needsReview: boolean;
}

export type SetupGap = "plan" | "slot" | "grade" | "login" | "review";

export const SETUP_GAP_LABEL: Record<SetupGap, string> = {
  plan: "Plan",
  slot: "Weekly slot",
  grade: "Grade",
  login: "Portal login",
  review: "Check import",
};

export const SETUP_GAPS: readonly SetupGap[] = ["plan", "slot", "grade", "login", "review"];

/** What is still missing for one student, in the order an admin should fix it. */
export function setupGaps(s: SetupStudent): SetupGap[] {
  const gaps: SetupGap[] = [];
  if (!s.planType) gaps.push("plan");
  // Batch and free students follow the batch timetable; only 1-on-1 (or no plan yet) needs a fixed slot.
  if (!s.hasSlot && (s.planType === null || s.planType === "one_on_one")) gaps.push("slot");
  if (!s.grade) gaps.push("grade");
  if (!s.hasLogin) gaps.push("login");
  if (s.needsReview) gaps.push("review");
  return gaps;
}

export interface SetupRow extends SetupStudent {
  gaps: SetupGap[];
}

export interface SetupSummary {
  total: number;
  ready: number;
  /** Students with gaps, most gaps first, then by name. */
  todo: SetupRow[];
}

export function setupSummary(students: readonly SetupStudent[]): SetupSummary {
  const rows = students.map((s) => ({ ...s, gaps: setupGaps(s) }));
  const todo = rows
    .filter((r) => r.gaps.length > 0)
    .sort((a, b) => b.gaps.length - a.gaps.length || a.name.localeCompare(b.name));
  return { total: rows.length, ready: rows.length - todo.length, todo };
}
