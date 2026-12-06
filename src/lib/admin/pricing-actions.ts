"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { requireAdmin } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import type { FormState } from "@/lib/auth/schemas";
import { PUBLIC_TAGS } from "@/lib/public/content";
import { fail, ok, parseForm } from "./action-result";
import { couponCreateSchema, couponToggleSchema, planUpdateSchema } from "./core-schemas";

const PATH = "/admin/pricing";

/** Beta dates are whole IST days: from the start of the first day to the end of the last. */
function betaInstant(day: string | null, edge: "start" | "end"): string | null {
  if (!day) return null;
  const d = new Date(`${day}T00:00:00+05:30`);
  if (edge === "end") d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString();
}

export async function updatePlan(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = parseForm(planUpdateSchema, formData);
  if (!parsed.ok) return parsed.state;
  const v = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("plans")
    .update({
      name: v.name,
      list_price_inr: v.type === "free" ? 0 : v.listPrice,
      was_price_inr: v.wasPrice,
      beta_price_inr: v.betaPrice,
      beta_starts_at: v.betaPrice === null ? null : betaInstant(v.betaStartsOn, "start"),
      beta_ends_at: v.betaPrice === null ? null : betaInstant(v.betaEndsOn, "end"),
      sessions_per_month: v.sessionsPerMonth,
      reschedules_per_month: v.reschedulesPerMonth,
      reschedule_notice_hours: v.rescheduleNoticeHours,
      session_duration_min: v.sessionDuration,
      is_active: v.isActive,
      is_popular: v.isPopular,
    })
    .eq("id", v.id)
    .select("id");
  if (error || !data.length) return fail("Couldn't save the plan. Refresh and try again.");
  revalidateTag(PUBLIC_TAGS.plans, "max");
  revalidatePath(PATH);
  return ok(v.isActive ? `${v.name} saved. The website shows the new details within a minute.` : `${v.name} saved and hidden from the website.`);
}

export async function createCoupon(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = parseForm(couponCreateSchema, formData);
  if (!parsed.ok) return parsed.state;
  const v = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.from("coupons").insert({
    code: v.code,
    kind: v.kind,
    value: v.value,
    duration_months: v.durationMonths,
    max_uses: v.maxUses,
    expires_at: v.expiresOn ? betaInstant(v.expiresOn, "end") : null,
    is_active: true,
  });
  if (error) {
    if (error.code === "23505") return { status: "error", message: `${v.code} already exists.`, fieldErrors: { code: "That code already exists." } };
    return fail("Couldn't add the coupon. Try again.");
  }
  revalidatePath(PATH);
  return ok(`${v.code} is active.`);
}

export async function setCouponActive(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = parseForm(couponToggleSchema, formData);
  if (!parsed.ok) return parsed.state;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("coupons")
    .update({ is_active: parsed.data.active })
    .eq("id", parsed.data.id)
    .select("code");
  if (error || !data.length) return fail("Couldn't update. Refresh and try again.");
  revalidatePath(PATH);
  return ok(parsed.data.active ? "Active." : "Paused.");
}
