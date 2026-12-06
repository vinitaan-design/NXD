import { z } from "zod";

const email = z.string().trim().toLowerCase().pipe(z.email({ message: "Enter a valid email address, like name@example.com." }));
const password = z
  .string()
  .min(8, { message: "Use at least 8 characters." })
  .max(72, { message: "Use 72 characters or fewer." });

export const SIGNUP_INSTRUMENTS = [
  { value: "guitar", label: "Guitar" },
  { value: "keyboard", label: "Piano / keyboard" },
  { value: "vocals", label: "Vocals" },
  { value: "ukulele", label: "Ukulele" },
  { value: "drums", label: "Drums" },
  { value: "music-theory", label: "Music theory" },
] as const;

export type SignupInstrument = (typeof SIGNUP_INSTRUMENTS)[number]["value"];
const instrumentValues = SIGNUP_INSTRUMENTS.map((i) => i.value) as [SignupInstrument, ...SignupInstrument[]];

export const signInSchema = z.object({
  email,
  password: z.string().min(1, { message: "Enter your password." }),
  next: z.string().optional(),
});

export const signUpSchema = z.object({
  fullName: z.string().trim().min(2, { message: "Enter the student's name." }).max(120, { message: "Use 120 characters or fewer." }),
  email,
  phone: z
    .string()
    .trim()
    .regex(/^\+?[0-9 ]{8,18}$/, { message: "Enter a WhatsApp number with country code, like +91 98765 43210." }),
  instruments: z
    .array(z.enum(instrumentValues, { message: "Choose from the list." }))
    .min(1, { message: "Choose at least one instrument." })
    .max(SIGNUP_INSTRUMENTS.length)
    .transform((list) => [...new Set(list)]),
  password,
});

export const forgotPasswordSchema = z.object({ email });

export const resetPasswordSchema = z
  .object({ password, confirm: z.string() })
  .refine((v) => v.password === v.confirm, { message: "The two passwords don't match.", path: ["confirm"] });

export type FieldErrors = Partial<Record<string, string>>;

/** State returned by every form Server Action. */
export type FormState =
  | { status: "idle" }
  | { status: "error"; message: string; fieldErrors?: FieldErrors; values?: Record<string, string> }
  | { status: "success"; message: string };

export const IDLE: FormState = { status: "idle" };

export function fieldErrorsFrom(error: z.ZodError): FieldErrors {
  const out: FieldErrors = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}

/** Values to put back into the form after an error. Never echoes passwords. */
export function keepValues(values: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(values)) {
    if (!/password|confirm/i.test(key)) out[key] = value;
  }
  return out;
}

export function formValues(formData: FormData): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of formData.entries()) {
    if (typeof value === "string") out[key] = value;
  }
  return out;
}
