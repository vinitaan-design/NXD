import { z } from "zod";

export const TRIAL_INSTRUMENTS = [
  { value: "guitar", label: "Guitar" },
  { value: "keyboard", label: "Piano / keyboard" },
  { value: "vocals", label: "Vocals" },
  { value: "ukulele", label: "Ukulele" },
  { value: "drums", label: "Drums" },
  { value: "music-theory", label: "Music theory" },
] as const;

export const AGE_BANDS = [
  { value: "4-7", label: "4 to 7 years" },
  { value: "8-12", label: "8 to 12 years" },
  { value: "13-17", label: "13 to 17 years" },
  { value: "18+", label: "18 or older" },
] as const;

export const PREFERRED_TIMES = [
  { value: "weekday-morning", label: "Weekday mornings" },
  { value: "weekday-afternoon", label: "Weekday afternoons" },
  { value: "weekday-evening", label: "Weekday evenings" },
  { value: "weekend", label: "Weekends" },
  { value: "flexible", label: "I'm flexible" },
] as const;

type Option = { readonly value: string };
const values = <T extends readonly Option[]>(options: T) => options.map((o) => o.value) as [T[number]["value"], ...T[number]["value"][]];

const name = z.string().trim().min(2, { message: "Enter your name." }).max(120, { message: "Use 120 characters or fewer." });
const phone = z
  .string()
  .trim()
  .regex(/^\+?[0-9 ]{8,20}$/, { message: "Enter a WhatsApp number with country code, like +91 98765 43210." });
const optionalEmail = z
  .string()
  .trim()
  .toLowerCase()
  .max(254)
  .pipe(z.union([z.literal(""), z.email({ message: "Enter a valid email address, or leave it empty." })]));
/** Hidden field that people never see; bots fill it in. */
const honeypot = z.string().max(0).optional();

export const trialSchema = z.object({
  name,
  phone,
  email: optionalEmail,
  instrument: z.enum(values(TRIAL_INSTRUMENTS), { message: "Choose an instrument." }),
  ageBand: z.enum(values(AGE_BANDS), { message: "Choose the student's age." }),
  preferredTime: z.enum(values(PREFERRED_TIMES), { message: "Choose a time that suits you." }),
  message: z.string().trim().max(1000, { message: "Use 1,000 characters or fewer." }),
  company: honeypot,
});

export const contactSchema = z.object({
  name,
  phone,
  email: optionalEmail,
  instrument: z.union([z.literal(""), z.enum(values(TRIAL_INSTRUMENTS))]).optional(),
  message: z.string().trim().min(5, { message: "Write a short message." }).max(2000, { message: "Use 2,000 characters or fewer." }),
  company: honeypot,
});

export type TrialInput = z.infer<typeof trialSchema>;
export type ContactInput = z.infer<typeof contactSchema>;

export function labelFor(options: readonly { value: string; label: string }[], value: string): string {
  return options.find((o) => o.value === value)?.label ?? value;
}

/** Turns a database error from submit_enquiry into words a visitor can act on. */
export function enquiryErrorMessage(dbMessage: string | undefined): string {
  switch (dbMessage) {
    case "rate_limited":
      return "We've already got your request. We'll reply on WhatsApp soon, or message us there directly.";
    case "invalid_phone":
      return "That WhatsApp number doesn't look right. Include the country code, like +91.";
    case "invalid_email":
      return "That email address doesn't look right. Fix it or leave it empty.";
    default:
      return "Your message didn't send. Please try again, or reach us on WhatsApp.";
  }
}
