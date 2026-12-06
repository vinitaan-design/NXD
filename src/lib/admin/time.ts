/**
 * Date helpers for the admin screens. NXD runs on India time (IST, UTC+5:30,
 * no daylight saving), so admins type and read every time in IST whatever
 * timezone the server runs in.
 */

export const SCHOOL_TZ = "Asia/Kolkata";
const IST_OFFSET = "+05:30";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const LOCAL_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
const MONTH_RE = /^\d{4}-\d{2}$/;

export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;

function parts(date: Date): Record<"year" | "month" | "day" | "hour" | "minute" | "weekday", string> {
  const out = { year: "", month: "", day: "", hour: "", minute: "", weekday: "" };
  const fmt = new Intl.DateTimeFormat("en-GB", {
    timeZone: SCHOOL_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    weekday: "short",
    hourCycle: "h23",
  });
  for (const p of fmt.formatToParts(date)) {
    if (p.type in out) out[p.type as keyof typeof out] = p.value;
  }
  return out;
}

/** "2026-12-06" for the IST calendar day of a moment. */
export function istDate(date: Date): string {
  const p = parts(date);
  return `${p.year}-${p.month}-${p.day}`;
}

/** "2026-12-06T18:30", for a datetime-local input showing IST. */
export function toIstInput(iso: string | Date): string {
  const p = parts(typeof iso === "string" ? new Date(iso) : iso);
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

/** A datetime-local value typed in IST, as an ISO instant; null if malformed. */
export function fromIstInput(value: string): string | null {
  if (!LOCAL_RE.test(value)) return null;
  const date = new Date(`${value}:00${IST_OFFSET}`);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export function isDateString(value: string): boolean {
  if (!DATE_RE.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(value);
}

/** Adds days to a "YYYY-MM-DD" date. */
export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** First day of the IST month containing the date, as "YYYY-MM-01". */
export function monthStart(date: Date | string): string {
  const day = typeof date === "string" ? date : istDate(date);
  return `${day.slice(0, 7)}-01`;
}

/** Shifts a "YYYY-MM-01" month by n months. */
export function addMonths(month: string, n: number): string {
  const y = Number(month.slice(0, 4));
  const m = Number(month.slice(5, 7)) - 1 + n;
  const yy = y + Math.floor(m / 12);
  const mm = ((m % 12) + 12) % 12;
  return `${yy}-${String(mm + 1).padStart(2, "0")}-01`;
}

/** Parses a "YYYY-MM" search param into "YYYY-MM-01", falling back to the given month. */
export function parseMonthParam(value: string | undefined, fallback: string): string {
  if (value && MONTH_RE.test(value)) {
    const m = Number(value.slice(5, 7));
    if (m >= 1 && m <= 12) return `${value}-01`;
  }
  return fallback;
}

/** The IST month as UTC instants [from, to). */
export function monthRange(month: string): { from: string; to: string } {
  return {
    from: new Date(`${month}T00:00:00${IST_OFFSET}`).toISOString(),
    to: new Date(`${addMonths(month, 1)}T00:00:00${IST_OFFSET}`).toISOString(),
  };
}

/** The IST day as UTC instants [from, to). */
export function dayRange(day: string): { from: string; to: string } {
  return {
    from: new Date(`${day}T00:00:00${IST_OFFSET}`).toISOString(),
    to: new Date(`${addDays(day, 1)}T00:00:00${IST_OFFSET}`).toISOString(),
  };
}

/** Last day of a "YYYY-MM-01" month. */
export function monthEnd(month: string): string {
  return addDays(addMonths(month, 1), -1);
}

/**
 * Days to draw for a month calendar, Monday first. Leading blanks are null.
 */
export function monthGrid(month: string): (string | null)[] {
  const first = new Date(`${month}T00:00:00Z`);
  const lead = (first.getUTCDay() + 6) % 7;
  const days = Number(monthEnd(month).slice(8, 10));
  const cells: (string | null)[] = Array.from({ length: lead }, () => null);
  for (let d = 1; d <= days; d++) cells.push(`${month.slice(0, 8)}${String(d).padStart(2, "0")}`);
  return cells;
}

const dateFmt = new Intl.DateTimeFormat("en-IN", { timeZone: SCHOOL_TZ, day: "numeric", month: "short", year: "numeric" });
const shortFmt = new Intl.DateTimeFormat("en-IN", { timeZone: SCHOOL_TZ, weekday: "short", day: "numeric", month: "short" });
const timeFmt = new Intl.DateTimeFormat("en-IN", { timeZone: SCHOOL_TZ, hour: "numeric", minute: "2-digit" });
const monthFmt = new Intl.DateTimeFormat("en-IN", { timeZone: "UTC", month: "long", year: "numeric" });
const longDayFmt = new Intl.DateTimeFormat("en-IN", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" });

/** "6 Dec 2026". Accepts an ISO instant or a "YYYY-MM-DD" date. */
export function fmtDate(value: string): string {
  return DATE_RE.test(value) ? dateFmt.format(new Date(`${value}T12:00:00${IST_OFFSET}`)) : dateFmt.format(new Date(value));
}

/** "Sat, 6 Dec" */
export function fmtShortDay(iso: string): string {
  return shortFmt.format(new Date(iso));
}

/** "6:30 pm" in IST. */
export function fmtTime(iso: string): string {
  return timeFmt.format(new Date(iso));
}

/** "December 2026" for a "YYYY-MM-01" month. */
export function fmtMonth(month: string): string {
  return monthFmt.format(new Date(`${month}T00:00:00Z`));
}

/** "Saturday, 6 December" for a "YYYY-MM-DD" day. */
export function fmtLongDay(day: string): string {
  return longDayFmt.format(new Date(`${day}T00:00:00Z`));
}

/** "18:30" to "6:30 pm". */
export function fmtClock(time: string): string {
  const [h = 0, m = 0] = time.split(":").map(Number);
  const suffix = h >= 12 ? "pm" : "am";
  const hour = h % 12 === 0 ? 12 : h % 12;
  return `${hour}:${String(m).padStart(2, "0")} ${suffix}`;
}
