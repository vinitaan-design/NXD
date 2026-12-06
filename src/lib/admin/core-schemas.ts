/**
 * Input rules for the admin core screens (students, pricing, payments,
 * scheduling). Every Server Action parses its FormData with one of these
 * before touching the database.
 */

import { z } from "zod";
import type { Tone } from "@/components/ui/chip";
import { Constants } from "@/lib/supabase/database.types";
import { fromIstInput, isDateString } from "./time";
import { choicesFromText } from "@/lib/students/levels";

const E = Constants.public.Enums;
export const STUDENT_STATUSES = E.student_status;
export type StudentStatus = (typeof STUDENT_STATUSES)[number];
export const PAYMENT_METHODS = ["upi", "bank_transfer", "cash", "card", "other"] as const;
export type ManualPaymentMethod = (typeof PAYMENT_METHODS)[number];

export const STUDENT_STATUS_LABEL: Record<StudentStatus, string> = {
  lead: "Lead",
  trial: "Trial",
  active: "Active",
  paused: "Paused",
  payment_pending: "Payment pending",
  recheck: "Check in later",
  inactive: "Inactive",
};

export const STUDENT_STATUS_TONE: Record<StudentStatus, Tone> = {
  lead: "neutral",
  trial: "accent",
  active: "good",
  paused: "warn",
  payment_pending: "warn",
  recheck: "neutral",
  inactive: "neutral",
};

export const PAYMENT_METHOD_LABEL: Record<ManualPaymentMethod, string> = {
  upi: "UPI",
  bank_transfer: "Bank transfer",
  cash: "Cash",
  card: "Card",
  other: "Other",
};

export const SESSION_LENGTHS = [30, 45, 60] as const;

const trimmed = (max: number, message = `Use ${max} characters or fewer.`) => z.string().trim().max(max, { message });
const optionalText = (max: number) => trimmed(max).transform((v) => (v === "" ? null : v));
const uuid = z.uuid({ message: "Something went wrong. Refresh and try again." });
const optionalUuid = z.union([z.literal("").transform(() => null), uuid]);

const rupees = (label: string) =>
  z
    .string()
    .trim()
    .transform((v) => v.replace(/[,₹\s]/g, ""))
    .refine((v) => /^\d+(\.\d{1,2})?$/.test(v), { message: `Enter ${label} in rupees, like 2500.` })
    .transform(Number);
const optionalRupees = (label: string) => z.union([z.literal("").transform(() => null), rupees(label)]);

const dateField = (message = "Pick a date.") => z.string().trim().refine(isDateString, { message });
const optionalDate = z.union([z.literal("").transform(() => null), dateField()]);
const istDateTime = z
  .string()
  .trim()
  .transform((v, ctx) => {
    const iso = fromIstInput(v);
    if (!iso) {
      ctx.addIssue({ code: "custom", message: "Pick a date and time." });
      return z.NEVER;
    }
    return iso;
  });
const intIn = (min: number, max: number, message: string) => z.coerce.number().int({ message }).min(min, { message }).max(max, { message });
const optionalInt = (min: number, max: number, message: string) =>
  z.union([z.literal("").transform(() => null), intIn(min, max, message)]);
const checkbox = z
  .enum(["on"])
  .optional()
  .transform((v) => v === "on");

const phone = z
  .string()
  .trim()
  .refine((v) => v === "" || /^\+?[0-9 ()-]{8,20}$/.test(v), { message: "Enter a WhatsApp number with country code, like +91 98765 43210." })
  .transform((v) => (v === "" ? null : v));
const email = z
  .string()
  .trim()
  .toLowerCase()
  .refine((v) => v === "" || z.email().safeParse(v).success, { message: "Enter a valid email address." })
  .transform((v) => (v === "" ? null : v));
export const meetUrl = z
  .string()
  .trim()
  .refine((v) => v === "" || /^https:\/\/meet\.google\.com\/[a-z0-9-]+(\?.*)?$/i.test(v), {
    message: "Paste a Google Meet link, like https://meet.google.com/abc-defg-hij.",
  })
  .transform((v) => (v === "" ? null : v));

// ---------------------------------------------------------------------------
// Students and families
// ---------------------------------------------------------------------------
const studentFields = {
  fullName: z.string().trim().min(2, { message: "Enter the student's name." }).max(120, { message: "Use 120 characters or fewer." }),
  guardianName: optionalText(120),
  contactPhone: phone,
  contactEmail: email,
  programId: optionalInt(1, 32767, "Choose an instrument."),
  grade: optionalText(40),
  level: optionalText(40),
  status: z.enum(STUDENT_STATUSES, { message: "Choose a status." }),
};

export const studentUpdateSchema = z.object({
  id: uuid,
  ...studentFields,
  sessionDuration: optionalInt(15, 180, "Choose a class length."),
  goals: optionalText(1000),
  householdId: optionalUuid,
});

export const studentCreateSchema = z
  .object({
    ...studentFields,
    householdId: z.union([z.literal("new"), uuid]),
    familyName: optionalText(120),
  })
  .refine((v) => v.householdId !== "new" || v.familyName !== null, {
    message: "Name the new family, like \"Sharma family\".",
    path: ["familyName"],
  });

export const householdUpdateSchema = z.object({
  id: uuid,
  name: z.string().trim().min(2, { message: "Name the family." }).max(120, { message: "Use 120 characters or fewer." }),
  notes: optionalText(2000),
});

export const noteCreateSchema = z.object({
  studentId: uuid,
  body: z.string().trim().min(2, { message: "Write the note." }).max(2000, { message: "Use 2,000 characters or fewer." }),
});

// ---------------------------------------------------------------------------
// Plans, pricing and coupons
// ---------------------------------------------------------------------------
export const planUpdateSchema = z
  .object({
    id: intIn(1, 32767, "Something went wrong. Refresh and try again."),
    type: z.enum(E.plan_type),
    name: z.string().trim().min(2, { message: "Name the plan." }).max(80, { message: "Use 80 characters or fewer." }),
    listPrice: optionalRupees("the price"),
    wasPrice: optionalRupees("the old price"),
    betaPrice: optionalRupees("the beta price"),
    betaStartsOn: optionalDate,
    betaEndsOn: optionalDate,
    sessionsPerMonth: intIn(0, 31, "Use 0 to 31 classes."),
    reschedulesPerMonth: intIn(0, 10, "Use 0 to 10 reschedules."),
    rescheduleNoticeHours: intIn(0, 168, "Use 0 to 168 hours."),
    sessionDuration: intIn(15, 180, "Choose a class length."),
    isActive: checkbox,
    isPopular: checkbox,
  })
  .superRefine((v, ctx) => {
    if (v.isActive && v.type !== "free" && v.listPrice === null) {
      ctx.addIssue({ code: "custom", path: ["listPrice"], message: "Set a price before showing this plan on the website." });
    }
    if (v.betaPrice !== null && v.listPrice !== null && v.betaPrice >= v.listPrice) {
      ctx.addIssue({ code: "custom", path: ["betaPrice"], message: "Make the beta price lower than the list price." });
    }
    if (v.betaStartsOn && v.betaEndsOn && v.betaEndsOn < v.betaStartsOn) {
      ctx.addIssue({ code: "custom", path: ["betaEndsOn"], message: "End the beta after it starts." });
    }
  });

export const couponCreateSchema = z
  .object({
    code: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9_-]{3,24}$/, { message: "Use 3 to 24 letters, numbers, - or _." }),
    kind: z.enum(E.discount_kind, { message: "Choose percent or rupees off." }),
    value: rupees("the discount"),
    durationMonths: optionalInt(1, 24, "Use 1 to 24 months, or leave empty for the first month only."),
    maxUses: optionalInt(1, 100000, "Use a whole number, or leave empty for no limit."),
    expiresOn: optionalDate,
  })
  .superRefine((v, ctx) => {
    if (v.value <= 0) ctx.addIssue({ code: "custom", path: ["value"], message: "Enter a discount above 0." });
    if (v.kind === "percent" && v.value > 100) ctx.addIssue({ code: "custom", path: ["value"], message: "Use 100% or less." });
  });

export const couponToggleSchema = z.object({ id: uuid, active: z.enum(["true", "false"]).transform((v) => v === "true") });

export const subscriptionSaveSchema = z.object({
  studentId: uuid,
  planId: intIn(1, 32767, "Choose a plan."),
  customPrice: optionalRupees("the family price"),
  priceLockedUntil: optionalDate,
  couponCode: trimmed(24)
    .toUpperCase()
    .transform((v) => (v === "" ? null : v)),
  startsOn: dateField("Pick the start date."),
});

export const subscriptionEndSchema = z.object({ id: uuid, studentId: uuid });

// ---------------------------------------------------------------------------
// Scheduling
// ---------------------------------------------------------------------------
export const slotCreateSchema = z.object({
  studentId: uuid,
  weekday: intIn(0, 6, "Choose a day."),
  startTime: z
    .string()
    .trim()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, { message: "Pick a start time." }),
  duration: intIn(15, 180, "Choose a class length."),
  teacherId: optionalUuid,
  meetUrl,
  validFrom: dateField("Pick the first week."),
  allowClash: checkbox,
});

export const slotEndSchema = z.object({ id: uuid, studentId: uuid, validTo: dateField("Pick the last day.") });

export const generateClassesSchema = z
  .object({ from: dateField("Pick the first day."), to: dateField("Pick the last day.") })
  .refine((v) => v.to >= v.from, { message: "End after the start.", path: ["to"] });

export const createClassSchema = z.object({
  studentId: uuid,
  kind: z.enum(["one_on_one", "trial"], { message: "Choose the class type." }),
  startsAt: istDateTime,
  duration: intIn(15, 180, "Choose a class length."),
  teacherId: optionalUuid,
  meetUrl,
  allowClash: checkbox,
});

export const rescheduleSchema = z.object({
  classId: uuid,
  startsAt: istDateTime,
  duration: optionalInt(15, 180, "Choose a class length."),
  meetUrl,
  requestId: optionalUuid,
  allowClash: checkbox,
});

export const outcomeSchema = z.object({
  classId: uuid,
  outcome: z.enum(E.attendance_status, { message: "Choose what happened." }),
  reason: optionalText(300),
});

export const requestDeclineSchema = z.object({ requestId: uuid });

export const classReminderSchema = z.object({ classId: uuid, studentId: uuid });

// ---------------------------------------------------------------------------
// Payments and invoices
// ---------------------------------------------------------------------------
export const allocationSchema = z.object({
  studentId: uuid,
  programId: z.number().int().positive().nullable(),
  amount: z.number().positive({ message: "Each split needs an amount above ₹0." }),
  invoiceId: uuid.nullable(),
});

export const recordPaymentSchema = z.object({
  householdId: uuid,
  paidOn: dateField("Pick the payment date."),
  amount: rupees("the amount").refine((v) => v > 0, { message: "Enter an amount above ₹0." }),
  method: z.enum(PAYMENT_METHODS, { message: "Choose how they paid." }),
  reference: optionalText(80),
  note: optionalText(300),
  allocations: z
    .string()
    .transform((v, ctx) => {
      try {
        return JSON.parse(v) as unknown;
      } catch {
        ctx.addIssue({ code: "custom", message: "Split the payment across the family's students." });
        return z.NEVER;
      }
    })
    .pipe(z.array(allocationSchema).min(1, { message: "Split the payment across at least one student." })),
});

export const markInvoicePaidSchema = z.object({
  invoiceId: uuid,
  paidOn: dateField("Pick the payment date."),
  amount: rupees("the amount").refine((v) => v > 0, { message: "Enter an amount above ₹0." }),
  method: z.enum(PAYMENT_METHODS, { message: "Choose how they paid." }),
  reference: optionalText(80),
});

export const invoiceCreateSchema = z.object({
  studentId: uuid,
  month: z.string().regex(/^\d{4}-\d{2}$/, { message: "Pick the month." }),
  amount: rupees("the amount"),
  couponCode: trimmed(24)
    .toUpperCase()
    .transform((v) => (v === "" ? null : v)),
  dueOn: dateField("Pick a due date."),
  notes: optionalText(300),
});

export const monthInvoicesSchema = z.object({
  month: z.string().regex(/^\d{4}-\d{2}$/, { message: "Pick the month." }),
  dueDay: intIn(1, 28, "Use a day from 1 to 28."),
});

export const invoiceIdSchema = z.object({ invoiceId: uuid });

export const paymentInstructionsSchema = z.object({
  upiId: z
    .string()
    .trim()
    .refine((v) => v === "" || /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z][a-zA-Z0-9.-]{1,63}$/.test(v), { message: "Enter a UPI ID, like nxd@okhdfcbank." })
    .transform((v) => (v === "" ? null : v)),
  payeeName: optionalText(80),
  note: optionalText(200),
});

/** First error message per field, plus a summary for forms that only show one line. */
export function firstIssue(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Check the form and try again.";
}

export const calendarDriftSchema = z.object({
  classId: uuid,
  choice: z.enum(["use_google", "put_back", "cancel"], { message: "Choose what to do." }),
});

export const calendarTeacherSchema = z.object({ teacherId: optionalUuid });

// ---------------------------------------------------------------------------
// Grade and level choices (one per line in the admin form)
// ---------------------------------------------------------------------------
const choiceList = (what: string) =>
  z
    .string()
    .max(2000, { message: "That list is too long." })
    .transform(choicesFromText)
    .refine((list) => list.length > 0, { message: `Add at least one ${what}.` });

export const studentLevelsSchema = z.object({
  grades: choiceList("grade"),
  levels: choiceList("level"),
});
