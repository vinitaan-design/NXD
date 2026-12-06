"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getSiteOrigin } from "./origin";
import { safeNextPath } from "./routes";
import {
  fieldErrorsFrom,
  forgotPasswordSchema,
  formValues,
  keepValues,
  resetPasswordSchema,
  signInSchema,
  signUpSchema,
  type FormState,
} from "./schemas";

const GENERIC_ERROR = "Something went wrong on our side. Please try again in a minute.";

function friendlyAuthError(code: string | undefined, fallback: string): string {
  switch (code) {
    case "invalid_credentials":
      return "That email and password don't match. Check them, or reset your password.";
    case "email_not_confirmed":
      return "Please confirm your email first. Check your inbox for the link we sent.";
    case "user_already_exists":
    case "email_exists":
      return "An account with this email already exists. Log in instead, or reset your password.";
    case "weak_password":
      return "Choose a stronger password: at least 8 characters, not a common word.";
    case "over_email_send_rate_limit":
    case "over_request_rate_limit":
      return "Too many attempts. Please wait a few minutes and try again.";
    case "same_password":
      return "Choose a password you haven't used for this account before.";
    default:
      return fallback;
  }
}

export async function signIn(_prev: FormState, formData: FormData): Promise<FormState> {
  const raw = formValues(formData);
  const parsed = signInSchema.safeParse(raw);
  if (!parsed.success) {
    return { status: "error", message: "Check the highlighted fields.", fieldErrors: fieldErrorsFrom(parsed.error), values: keepValues(raw) };
  }
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email: parsed.data.email, password: parsed.data.password });
  if (error) return { status: "error", message: friendlyAuthError(error.code, GENERIC_ERROR), values: keepValues(raw) };

  redirect(safeNextPath(parsed.data.next, "/portal"));
}

export async function signUp(_prev: FormState, formData: FormData): Promise<FormState> {
  const raw = formValues(formData);
  const instruments = formData.getAll("instrument").filter((v): v is string => typeof v === "string");
  const parsed = signUpSchema.safeParse({ ...raw, instruments });
  // Ticked instruments go back to the form as one comma-separated value.
  raw.instrument = instruments.join(",");
  if (!parsed.success) {
    return { status: "error", message: "Check the highlighted fields.", fieldErrors: fieldErrorsFrom(parsed.error), values: keepValues(raw) };
  }
  const { fullName, email, phone, instruments: programs, password } = parsed.data;
  const supabase = await createClient();
  const origin = await getSiteOrigin();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: `${origin}/auth/callback?next=/portal`,
      // Only used to fill in the new student's own record after the email is verified.
      // "programs" is every ticked instrument; the first is the main one.
      data: { full_name: fullName, phone, programs },
    },
  });
  if (error) return { status: "error", message: friendlyAuthError(error.code, GENERIC_ERROR), values: keepValues(raw) };

  // Email confirmation off (or already confirmed): a session exists, go straight in.
  if (data.session) redirect("/portal?welcome=1");

  return {
    status: "success",
    message: `We sent a confirmation link to ${email}. Open it on this device to finish creating your account.`,
  };
}

export async function signInWithGoogle(formData: FormData): Promise<void> {
  const next = safeNextPath(formData.get("next")?.toString(), "/portal");
  const supabase = await createClient();
  const origin = await getSiteOrigin();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${origin}/auth/callback?next=${encodeURIComponent(next)}` },
  });
  if (error || !data.url) redirect("/login?error=google");
  redirect(data.url);
}

export async function requestPasswordReset(_prev: FormState, formData: FormData): Promise<FormState> {
  const raw = formValues(formData);
  const parsed = forgotPasswordSchema.safeParse(raw);
  if (!parsed.success) {
    return { status: "error", message: "Check the highlighted fields.", fieldErrors: fieldErrorsFrom(parsed.error), values: keepValues(raw) };
  }
  const supabase = await createClient();
  const origin = await getSiteOrigin();
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${origin}/auth/callback?next=/reset-password`,
  });
  if (error && (error.code === "over_email_send_rate_limit" || error.code === "over_request_rate_limit")) {
    return { status: "error", message: friendlyAuthError(error.code, GENERIC_ERROR) };
  }
  // Same answer whether or not the account exists, so emails can't be probed.
  return {
    status: "success",
    message: `If ${parsed.data.email} has an NXD account, a reset link is on its way. It works for one hour.`,
  };
}

export async function updatePassword(_prev: FormState, formData: FormData): Promise<FormState> {
  const raw = formValues(formData);
  const parsed = resetPasswordSchema.safeParse(raw);
  if (!parsed.success) {
    return { status: "error", message: "Check the highlighted fields.", fieldErrors: fieldErrorsFrom(parsed.error), values: keepValues(raw) };
  }
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) {
    return { status: "error", message: "Your reset link has expired. Request a new one from the login page." };
  }
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return { status: "error", message: friendlyAuthError(error.code, GENERIC_ERROR) };

  redirect("/portal?password=updated");
}

export async function signOut(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}
