import { z } from "zod";

/** The parts of a Google Calendar event the app uses. */
export type CalEvent = {
  id: string;
  status: "confirmed" | "tentative" | "cancelled";
  summary: string | null;
  /** ISO times for timed events; null for all-day events. */
  start: string | null;
  end: string | null;
  allDay: boolean;
  /** "Show as: Free" in Google Calendar. */
  transparent: boolean;
  /** The calendar owner declined it. */
  declined: boolean;
  /** Set on events the app created. */
  nxdClassId: string | null;
  meetUrl: string | null;
};

const when = z.object({ dateTime: z.string().optional(), date: z.string().optional() }).optional();

export const googleEventSchema = z.object({
  id: z.string(),
  status: z.enum(["confirmed", "tentative", "cancelled"]).catch("confirmed"),
  summary: z.string().optional(),
  start: when,
  end: when,
  transparency: z.string().optional(),
  hangoutLink: z.string().optional(),
  attendees: z.array(z.object({ self: z.boolean().optional(), responseStatus: z.string().optional() })).optional(),
  extendedProperties: z.object({ private: z.record(z.string(), z.string()).optional() }).optional(),
});
export type GoogleEvent = z.infer<typeof googleEventSchema>;

export const NXD_CLASS_KEY = "nxd_class_id";

export function toCalEvent(e: GoogleEvent): CalEvent {
  const start = e.start?.dateTime ? new Date(e.start.dateTime).toISOString() : null;
  const end = e.end?.dateTime ? new Date(e.end.dateTime).toISOString() : null;
  return {
    id: e.id,
    status: e.status,
    summary: e.summary ?? null,
    start,
    end,
    allDay: !start,
    transparent: e.transparency === "transparent",
    declined: (e.attendees ?? []).some((a) => a.self && a.responseStatus === "declined"),
    nxdClassId: e.extendedProperties?.private?.[NXD_CLASS_KEY] ?? null,
    meetUrl: e.hangoutLink ?? null,
  };
}

export function overlaps(aStart: Date, aEnd: Date, bStart: Date, bEnd: Date): boolean {
  return aStart < bEnd && bStart < aEnd;
}

/** True when the event blocks the teacher's time (timed, not free, not declined, not deleted). */
export function isBusy(e: CalEvent): e is CalEvent & { start: string; end: string } {
  return e.status !== "cancelled" && !e.allDay && !e.transparent && !e.declined && e.start !== null && e.end !== null;
}

const normalise = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "");

/**
 * True when an event title names the student, the way Nikhil titles classes
 * ("Ishan - Guitar"): the first name as a whole word, 3+ letters.
 */
export function titleNamesStudent(summary: string | null, studentName: string): boolean {
  if (!summary) return false;
  const first = normalise(studentName).trim().split(/\s+/)[0] ?? "";
  if (first.length < 3) return false;
  const escaped = first.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^a-z])${escaped}([^a-z]|$)`).test(normalise(summary));
}

export type Window = { start: Date; end: Date };

export type ClashResult = {
  /** Personal (non-class) events in the way. Titles are left out on purpose. */
  clashes: { start: string; end: string }[];
  /** A class event Nikhil already made for this student at this time, to link instead of adding a second one. */
  existing: CalEvent | null;
};

/**
 * Checks a class time against the calendar. Events that are NXD classes
 * (made by the app, or already linked to a class) are skipped: the database
 * checks class-against-class clashes itself.
 */
export function checkWindow(
  events: readonly CalEvent[],
  w: Window,
  opts: { linkedEventIds: ReadonlySet<string>; studentName?: string; ignoreEventId?: string | null },
): ClashResult {
  const clashes: ClashResult["clashes"] = [];
  let existing: CalEvent | null = null;
  for (const e of events) {
    if (!isBusy(e) || e.id === opts.ignoreEventId) continue;
    if (!overlaps(new Date(e.start), new Date(e.end), w.start, w.end)) continue;
    if (e.nxdClassId || opts.linkedEventIds.has(e.id)) continue;
    if (!existing && opts.studentName && e.start === w.start.toISOString() && titleNamesStudent(e.summary, opts.studentName)) {
      existing = e;
      continue;
    }
    clashes.push({ start: e.start, end: e.end });
  }
  return { clashes, existing };
}

/** What changed in Google Calendar for a linked class, if anything. */
export type Drift =
  | { kind: "none" }
  | { kind: "deleted" }
  | { kind: "moved"; start: string; durationMin: number };

export function classDrift(event: CalEvent | undefined, cls: { starts_at: string; duration_min: number }): Drift {
  if (!event || event.status === "cancelled") return { kind: "deleted" };
  if (!event.start || !event.end) return { kind: "none" };
  const durationMin = Math.round((new Date(event.end).getTime() - new Date(event.start).getTime()) / 60000);
  const sameStart = new Date(event.start).getTime() === new Date(cls.starts_at).getTime();
  if (sameStart && durationMin === cls.duration_min) return { kind: "none" };
  return { kind: "moved", start: event.start, durationMin };
}

/** Start times of the next `count` classes for a weekly slot (IST), from validFrom on. */
export function slotStarts(validFrom: string, weekday: number, startTime: string, count: number): Date[] {
  const first = new Date(`${validFrom}T00:00:00Z`);
  first.setUTCDate(first.getUTCDate() + ((weekday - first.getUTCDay() + 7) % 7));
  const out: Date[] = [];
  for (let i = 0; i < count; i++) {
    const d = new Date(first);
    d.setUTCDate(first.getUTCDate() + i * 7);
    out.push(new Date(`${d.toISOString().slice(0, 10)}T${startTime.slice(0, 5)}:00+05:30`));
  }
  return out;
}
