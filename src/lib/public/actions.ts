"use server";

import { createClient } from "@/lib/supabase/server";
import { fieldErrorsFrom, formValues, type FormState } from "@/lib/auth/schemas";
import { AGE_BANDS, contactSchema, enquiryErrorMessage, labelFor, PREFERRED_TIMES, trialSchema } from "./enquiry-schema";

const CHECK_FIELDS = "Check the highlighted fields.";

/** Bots fill the hidden field; tell them it worked and store nothing. */
function isBot(raw: Record<string, string>): boolean {
  return Boolean(raw.company && raw.company.length > 0);
}

export async function submitTrialRequest(_prev: FormState, formData: FormData): Promise<FormState> {
  const raw = formValues(formData);
  if (isBot(raw)) return { status: "success", message: "Thanks! We'll message you on WhatsApp within one working day." };
  const parsed = trialSchema.safeParse(raw);
  if (!parsed.success) {
    return { status: "error", message: CHECK_FIELDS, fieldErrors: fieldErrorsFrom(parsed.error), values: raw };
  }
  const v = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_enquiry", {
    p_kind: "trial",
    p_name: v.name,
    p_phone: v.phone,
    p_email: v.email || undefined,
    p_instrument: v.instrument,
    p_age_band: labelFor(AGE_BANDS, v.ageBand),
    p_preferred_time: labelFor(PREFERRED_TIMES, v.preferredTime),
    p_message: v.message || undefined,
  });
  if (error) {
    console.error("submit_enquiry (trial) failed", error.code, error.message);
    return { status: "error", message: enquiryErrorMessage(error.message), values: raw };
  }
  return {
    status: "success",
    message: `Thanks, ${v.name.split(" ")[0]}! We'll message you on WhatsApp at ${v.phone} within one working day to fix your free trial time.`,
  };
}

export async function submitContactMessage(_prev: FormState, formData: FormData): Promise<FormState> {
  const raw = formValues(formData);
  if (isBot(raw)) return { status: "success", message: "Thanks! We'll reply within one working day." };
  const parsed = contactSchema.safeParse(raw);
  if (!parsed.success) {
    return { status: "error", message: CHECK_FIELDS, fieldErrors: fieldErrorsFrom(parsed.error), values: raw };
  }
  const v = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_enquiry", {
    p_kind: "contact",
    p_name: v.name,
    p_phone: v.phone,
    p_email: v.email || undefined,
    p_instrument: v.instrument || undefined,
    p_message: v.message,
  });
  if (error) {
    console.error("submit_enquiry (contact) failed", error.code, error.message);
    return { status: "error", message: enquiryErrorMessage(error.message), values: raw };
  }
  return { status: "success", message: `Thanks, ${v.name.split(" ")[0]}! We'll reply on WhatsApp within one working day.` };
}
