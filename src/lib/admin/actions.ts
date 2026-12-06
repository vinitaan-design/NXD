"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { fieldErrorsFrom, formValues, keepValues, type FormState } from "@/lib/auth/schemas";
import { addAdminSchema, removeAdminSchema } from "./schemas";

const PATH = "/admin/access";

export async function addAdmin(_prev: FormState, formData: FormData): Promise<FormState> {
  const viewer = await requireAdmin();
  const raw = formValues(formData);
  const parsed = addAdminSchema.safeParse(raw);
  if (!parsed.success) {
    return { status: "error", message: "Check the highlighted fields.", fieldErrors: fieldErrorsFrom(parsed.error), values: keepValues(raw) };
  }
  const { email, note } = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.from("admin_allowlist").insert({ email, note: note || null, added_by: viewer.userId });
  if (error) {
    if (error.code === "23505") return { status: "error", message: `${email} already has admin access.` };
    return { status: "error", message: "Couldn't add that email. Try again." };
  }
  await supabase.from("audit_log").insert({ actor_id: viewer.userId, action: "admin_allowlist_add", entity: "admin_allowlist", entity_id: email });
  revalidatePath(PATH);
  return { status: "success", message: `${email} can now use admin. If they already have an account, it updates right away.` };
}

export async function removeAdmin(_prev: FormState, formData: FormData): Promise<FormState> {
  const viewer = await requireAdmin();
  const raw = formValues(formData);
  const parsed = removeAdminSchema.safeParse(raw);
  if (!parsed.success) return { status: "error", message: "That email isn't valid." };
  const { email } = parsed.data;
  if (viewer.email && viewer.email.toLowerCase() === email) {
    return { status: "error", message: "You can't remove your own admin access. Ask another admin." };
  }
  const supabase = await createClient();
  const { data, error } = await supabase.from("admin_allowlist").delete().eq("email", email).select("email");
  if (error || !data.length) return { status: "error", message: "Couldn't remove that email. Refresh and try again." };
  await supabase.from("audit_log").insert({ actor_id: viewer.userId, action: "admin_allowlist_remove", entity: "admin_allowlist", entity_id: email });
  revalidatePath(PATH);
  return { status: "success", message: `${email} no longer has admin access.` };
}
