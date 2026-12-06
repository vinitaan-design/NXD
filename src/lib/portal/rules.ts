/**
 * Pure rules for the student portal: when the Meet link opens, UPI payment
 * links, invite tokens, instrument tracks and friendly messages for errors
 * raised by the portal database functions.
 */

/** Students can join a class from this many minutes before it starts. */
export const JOIN_OPENS_MINUTES = 10;

export type JoinState =
  | { kind: "early"; opensAt: Date }
  | { kind: "open" }
  | { kind: "ended" };

/** Whether the Join button is live: from 10 minutes before start until the class ends. */
export function joinState(startsAt: string, durationMin: number, now: Date): JoinState {
  const start = new Date(startsAt).getTime();
  const opens = start - JOIN_OPENS_MINUTES * 60_000;
  const ends = start + durationMin * 60_000;
  const t = now.getTime();
  if (t < opens) return { kind: "early", opensAt: new Date(opens) };
  if (t <= ends) return { kind: "open" };
  return { kind: "ended" };
}

export interface UpiPayment {
  upiId: string;
  payeeName: string | null;
  amount: number;
  note: string;
}

/** A upi://pay link that opens any UPI app on a phone with the amount filled in. */
export function upiLink(p: UpiPayment): string | null {
  if (!/^[\w.\-]{2,256}@[a-zA-Z][\w.\-]{1,64}$/.test(p.upiId)) return null;
  if (!(p.amount > 0)) return null;
  const params = new URLSearchParams({ pa: p.upiId, am: p.amount.toFixed(2), cu: "INR", tn: p.note.slice(0, 50) });
  if (p.payeeName) params.set("pn", p.payeeName.slice(0, 50));
  return `upi://pay?${params.toString()}`;
}

/** Invite tokens are 64 hex characters made by the database. */
export function isInviteToken(value: string | null | undefined): value is string {
  return typeof value === "string" && /^[0-9a-f]{64}$/.test(value);
}

export const INVITE_COOKIE = "nxd_invite";

/** Getting-started tracks: which program instruments map to which track. */
export const TRACKS = ["guitar", "keyboard", "vocals"] as const;
export type Track = (typeof TRACKS)[number];
export const TRACK_LABEL: Record<Track, string> = { guitar: "Guitar", keyboard: "Piano / keyboard", vocals: "Vocals" };

export function isTrack(value: string | null | undefined): value is Track {
  return (TRACKS as readonly string[]).includes(value ?? "");
}

/** The track for a student's instrument, falling back to guitar. */
export function trackFor(instrument: string | null | undefined): Track {
  return isTrack(instrument) ? instrument : "guitar";
}

/** Errors raised by the portal database functions, in plain language. */
const PORTAL_MESSAGES: Record<string, string> = {
  forbidden: "You can only do this for students in your family. Refresh and try again.",
  forbidden_column: "That detail can only be changed by NXD. Message us on WhatsApp.",
  admin_account: "Admin accounts can't do this. Use a family account.",
  not_found: "That class is no longer on your calendar. Refresh the page.",
  not_reschedulable: "Group classes run at fixed times, so they can't be moved.",
  class_not_scheduled: "That class has already happened or was cancelled.",
  too_late: "It's too close to class to move it. Message us on WhatsApp if something came up.",
  invalid_slot: "Pick a new time at least 24 hours away and within the next six weeks.",
  same_slot: "Pick a different time from the current one.",
  already_requested: "You've already asked for this. We'll reply on WhatsApp soon.",
  limit_reached: "You've used this month's reschedules. Message us on WhatsApp if you need more help.",
  slot_taken: "Your teacher already has a class then. Pick another time.",
  request_not_pending: "That request was already answered. Refresh the page.",
  invalid_note: "Write a short note for your teacher (up to 2,000 characters).",
  homework_closed: "Your teacher has already reviewed this, so it can't be changed.",
  invoice_not_open: "That invoice is already paid or closed. Refresh the page.",
  invalid_plan: "That plan isn't available right now. Refresh the page.",
  invalid_name: "Enter the student's name (up to 120 characters).",
  invalid_program: "Choose an instrument from the list.",
  instrument_locked: "To change the instrument of an enrolled student, message us on WhatsApp.",
  family_full: "A family can have up to 10 students. Message us to add more.",
  invite_invalid: "That invite link isn't valid. Ask NXD to send a new one.",
  invite_revoked: "That invite link was replaced by a newer one. Use the latest link NXD sent.",
  invite_used: "That invite link was already used by another account. Ask NXD for help.",
  invite_expired: "That invite link has expired. Ask NXD to send a new one.",
  family_taken: "This family is already connected to another login. Ask NXD for help.",
  already_has_family: "Your account already has students and history. Ask NXD to merge the two.",
  invalid_field: "One of the answers is too long. Shorten it and try again.",
};

export function portalErrorMessage(message: string | undefined, fallback: string): string {
  return (message && PORTAL_MESSAGES[message]) ?? fallback;
}

/** "2 of 4" style usage, capped to the plan's sessions. */
export function usageRatio(used: number, included: number): number {
  if (included <= 0) return 0;
  return Math.min(1, Math.max(0, used / included));
}
