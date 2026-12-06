import type { z } from "zod";
import { fieldErrorsFrom, formValues, keepValues, type FormState } from "@/lib/auth/schemas";

export type Parsed<T> = { ok: true; data: T } | { ok: false; state: FormState };

/** Parses FormData with a schema; on failure returns a form state with field errors. */
export function parseForm<S extends z.ZodType>(schema: S, formData: FormData): Parsed<z.output<S>> {
  const raw = formValues(formData);
  const result = schema.safeParse(raw);
  if (result.success) return { ok: true, data: result.data };
  const fieldErrors = fieldErrorsFrom(result.error);
  const keys = Object.keys(fieldErrors);
  const message = keys.length === 1 ? (fieldErrors[keys[0] ?? ""] ?? "Check the form.") : "Check the highlighted fields.";
  return { ok: false, state: { status: "error", message, fieldErrors, values: keepValues(raw) } };
}

export const ok = (message: string): FormState => ({ status: "success", message });
export const fail = (message: string): FormState => ({ status: "error", message });
