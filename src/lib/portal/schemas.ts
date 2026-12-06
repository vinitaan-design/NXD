import { z } from "zod";
import { fromIstInput } from "@/lib/admin/time";

const uuid = z.uuid({ message: "Refresh the page and try again." });
const optional = (max: number, label = "this") =>
  z
    .string()
    .trim()
    .max(max, { message: `Keep ${label} under ${max} characters.` })
    .optional()
    .transform((v) => (v ? v : null));

export const AGE_BANDS = ["4-7", "8-12", "13-17", "18+"] as const;
export const LEVELS = ["Beginner", "Grade 1", "Grade 2", "Grade 3", "Grade 4", "Grade 5", "Grade 6+", "Intermediate", "Advanced"] as const;

const programId = z
  .string()
  .optional()
  .transform((v, ctx) => {
    if (!v) return null;
    const n = Number(v);
    if (!Number.isInteger(n) || n <= 0) {
      ctx.addIssue({ code: "custom", message: "Choose an instrument from the list." });
      return z.NEVER;
    }
    return n;
  });

export const studentEditSchema = z.object({
  studentId: uuid,
  fullName: z.string().trim().min(2, { message: "Enter the student's name." }).max(120, { message: "Use 120 characters or fewer." }),
  guardianName: optional(120, "the parent's name"),
  contactPhone: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v ? v : null))
    .refine((v) => v === null || /^\+?[0-9 ]{8,18}$/.test(v), { message: "Enter a WhatsApp number with country code, like +91 98765 43210." }),
  ageBand: z.enum([...AGE_BANDS, ""]).optional().transform((v) => (v ? v : null)),
  level: z.enum([...LEVELS, ""]).optional().transform((v) => (v ? v : null)),
  goals: optional(1000, "goals"),
  programId,
  consentShowcase: z.literal("on").optional().transform(Boolean),
  consentRecording: z.literal("on").optional().transform(Boolean),
});

export const studentAddSchema = z.object({
  fullName: z.string().trim().min(2, { message: "Enter the student's name." }).max(120, { message: "Use 120 characters or fewer." }),
  ageBand: z.enum([...AGE_BANDS, ""]).optional().transform((v) => (v ? v : null)),
  programId,
  goals: optional(1000, "goals"),
});

export const accountSchema = z.object({
  fullName: z.string().trim().min(2, { message: "Enter your name." }).max(120, { message: "Use 120 characters or fewer." }),
  phone: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v ? v : null))
    .refine((v) => v === null || /^\+?[0-9 ]{8,18}$/.test(v), { message: "Enter a WhatsApp number with country code, like +91 98765 43210." }),
});

export const rescheduleSchema = z
  .object({
    classId: uuid,
    studentId: uuid,
    slot: z.string().optional(),
    custom: z.string().optional(),
    reason: optional(500, "the reason"),
  })
  .transform((v, ctx) => {
    const fromList = v.slot && !Number.isNaN(Date.parse(v.slot)) ? new Date(v.slot).toISOString() : null;
    const typed = v.custom ? fromIstInput(v.custom) : null;
    const requestedSlot = v.slot === "custom" ? typed : (fromList ?? typed);
    if (!requestedSlot) {
      ctx.addIssue({ code: "custom", path: ["custom"], message: "Pick one of the open times, or type a date and time." });
      return z.NEVER;
    }
    return { classId: v.classId, studentId: v.studentId, requestedSlot, reason: v.reason };
  });

export const idSchema = z.object({ id: uuid });

export const homeworkSchema = z.object({
  id: uuid,
  note: z.string().trim().min(2, { message: "Tell your teacher how it went." }).max(2000, { message: "Use 2,000 characters or fewer." }),
});

export const reportPaidSchema = z.object({
  invoiceId: uuid,
  reference: optional(80, "the reference"),
});

export const portalRequestSchema = z.object({
  kind: z.enum(["trial", "plan"]),
  studentId: uuid,
  planSlug: z.string().trim().max(60).optional().transform((v) => (v ? v : null)),
  preferredTime: optional(120, "the preferred time"),
  message: optional(1000, "the message"),
});

export const lessonToggleSchema = z.object({
  lessonId: uuid,
  studentId: uuid,
  done: z.enum(["0", "1"]),
});
