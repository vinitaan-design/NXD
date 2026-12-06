"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import type { FormState } from "@/lib/auth/schemas";
import { fail, ok, parseForm } from "./action-result";
import { couponCoversMonth, couponProblem, discountFor, monthlyPrice, COUPON_PROBLEM_LABEL } from "./billing";
import {
  invoiceCreateSchema,
  invoiceIdSchema,
  markInvoicePaidSchema,
  monthInvoicesSchema,
  paymentInstructionsSchema,
  recordPaymentSchema,
} from "./core-schemas";
import { rpcErrorMessage } from "./schedule";
import { fmtMonth } from "./time";

function refreshBilling(studentIds: readonly (string | null)[], householdId?: string | null) {
  revalidatePath("/admin/payments");
  revalidatePath("/admin/students");
  revalidatePath("/admin");
  for (const id of studentIds) if (id) revalidatePath(`/admin/students/${id}`);
  if (householdId) revalidatePath(`/admin/students/family/${householdId}`);
}

export async function recordPayment(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = parseForm(recordPaymentSchema, formData);
  if (!parsed.ok) return parsed.state;
  const v = parsed.data;
  const split = v.allocations.reduce((sum, a) => sum + a.amount, 0);
  if (split > v.amount + 0.01) {
    return { status: "error", message: "The split adds up to more than the payment.", fieldErrors: { allocations: "Lower the split amounts." } };
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_record_payment", {
    p: {
      household_id: v.householdId,
      paid_on: v.paidOn,
      amount: v.amount,
      method: v.method,
      reference: v.reference,
      note: v.note,
      allocations: v.allocations.map((a) => ({ student_id: a.studentId, program_id: a.programId, amount: a.amount, invoice_id: a.invoiceId })),
    },
  });
  if (error) return fail(rpcErrorMessage(error.message, "Couldn't record the payment. Try again."));
  refreshBilling(
    v.allocations.map((a) => a.studentId),
    v.householdId,
  );
  const unsplit = v.amount - split;
  return ok(unsplit > 0.01 ? `Payment recorded. ₹${unsplit.toFixed(0)} isn't assigned to a student yet.` : "Payment recorded.");
}

export async function markInvoicePaid(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = parseForm(markInvoicePaidSchema, formData);
  if (!parsed.ok) return parsed.state;
  const v = parsed.data;
  const supabase = await createClient();
  const { data: invoice, error: readError } = await supabase
    .from("invoices")
    .select("id, household_id, student_id, program_id, number, students(household_id, program_id)")
    .eq("id", v.invoiceId)
    .single();
  if (readError) return fail("Couldn't find that invoice. Refresh and try again.");
  const householdId = invoice.household_id ?? invoice.students?.household_id ?? null;
  if (!invoice.student_id || !householdId) return fail("This invoice has no student or family. Record the payment from the family page.");
  const { error } = await supabase.rpc("admin_record_payment", {
    p: {
      household_id: householdId,
      paid_on: v.paidOn,
      amount: v.amount,
      method: v.method,
      reference: v.reference,
      allocations: [
        {
          student_id: invoice.student_id,
          program_id: invoice.program_id ?? invoice.students?.program_id ?? null,
          amount: v.amount,
          invoice_id: invoice.id,
        },
      ],
    },
  });
  if (error) return fail(rpcErrorMessage(error.message, "Couldn't record the payment. Try again."));
  refreshBilling([invoice.student_id], householdId);
  return ok(`Payment recorded against ${invoice.number ?? "the invoice"}.`);
}

async function findCoupon(code: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("coupons")
    .select("id, code, kind, value, is_active, expires_at, max_uses, used_count, duration_months")
    .eq("code", code)
    .maybeSingle();
  return data;
}

export async function createInvoice(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = parseForm(invoiceCreateSchema, formData);
  if (!parsed.ok) return parsed.state;
  const v = parsed.data;
  const month = `${v.month}-01`;
  const supabase = await createClient();
  const { data: student, error: studentError } = await supabase
    .from("students")
    .select("id, household_id, account_id, program_id, subscriptions(id, status)")
    .eq("id", v.studentId)
    .single();
  if (studentError) return fail("Couldn't find that student. Refresh and try again.");

  let discount = 0;
  let couponId: string | null = null;
  if (v.couponCode) {
    const coupon = await findCoupon(v.couponCode);
    if (!coupon) return { status: "error", message: "No coupon with that code.", fieldErrors: { couponCode: "No coupon with that code." } };
    const problem = couponProblem(
      {
        kind: coupon.kind,
        value: coupon.value,
        isActive: coupon.is_active,
        expiresAt: coupon.expires_at,
        maxUses: coupon.max_uses,
        usedCount: coupon.used_count,
        durationMonths: coupon.duration_months,
      },
      new Date(),
    );
    if (problem) {
      const message = `That coupon can't be used: ${COUPON_PROBLEM_LABEL[problem].toLowerCase()}.`;
      return { status: "error", message, fieldErrors: { couponCode: message } };
    }
    discount = discountFor(v.amount, coupon);
    couponId = coupon.id;
  }
  const current = student.subscriptions.find((s) => ["trialing", "active", "past_due", "paused"].includes(s.status));
  const { data, error } = await supabase
    .from("invoices")
    .insert({
      student_id: student.id,
      household_id: student.household_id,
      account_id: student.account_id,
      program_id: student.program_id,
      subscription_id: current?.id ?? null,
      month,
      amount_inr: v.amount,
      discount_inr: discount,
      coupon_id: couponId,
      due_on: v.dueOn,
      notes: v.notes,
      status: "open",
    })
    .select("number")
    .single();
  if (error) {
    if (error.code === "23505") return fail(`This plan already has an invoice for ${fmtMonth(month)}. Void it first to replace it.`);
    return fail("Couldn't create the invoice. Try again.");
  }
  refreshBilling([student.id], student.household_id);
  return ok(`Invoice ${data.number ?? ""} created.`);
}

/**
 * Creates the month's invoice for every student on an active paid plan who
 * doesn't have one yet, using their custom, grandfathered or plan price and
 * their coupon while it lasts. Safe to run twice.
 */
export async function createMonthInvoices(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = parseForm(monthInvoicesSchema, formData);
  if (!parsed.ok) return parsed.state;
  const month = `${parsed.data.month}-01`;
  const dueOn = `${parsed.data.month}-${String(parsed.data.dueDay).padStart(2, "0")}`;
  const supabase = await createClient();

  const { data: subs, error } = await supabase
    .from("subscriptions")
    .select(
      "id, student_id, household_id, account_id, custom_price_inr, price_locked_until, locked_price_inr, coupon_id, " +
        "plans(type, list_price_inr, beta_price_inr, beta_starts_at, beta_ends_at), " +
        "students(program_id, household_id, status), " +
        "coupons(id, kind, value, is_active, expires_at, max_uses, used_count, duration_months)",
    )
    .in("status", ["active", "past_due"])
    .eq("billing_mode", "manual")
    .returns<SubRow[]>();
  if (error) return fail("Couldn't read plans. Try again.");
  const subIds = subs.map((s) => s.id);
  if (!subIds.length) return ok("No students are on a paid plan yet. Set plans on the student pages first.");

  const { data: existing, error: invError } = await supabase
    .from("invoices")
    .select("subscription_id, month, coupon_id")
    .in("subscription_id", subIds)
    .neq("status", "void");
  if (invError) return fail("Couldn't read invoices. Try again.");
  const already = new Set(existing.filter((i) => i.month === month).map((i) => i.subscription_id));
  const couponUses = new Map<string, number>();
  for (const i of existing) {
    if (i.coupon_id && i.subscription_id) couponUses.set(i.subscription_id, (couponUses.get(i.subscription_id) ?? 0) + 1);
  }

  const now = new Date();
  let skippedNoPrice = 0;
  const rows = [];
  for (const s of subs) {
    if (already.has(s.id) || !s.plans || s.plans.type === "free") continue;
    if (s.students && !["active", "payment_pending", "trial"].includes(s.students.status)) continue;
    const price = monthlyPrice(
      { customPrice: s.custom_price_inr, priceLockedUntil: s.price_locked_until, lockedPrice: s.locked_price_inr },
      {
        listPrice: s.plans.list_price_inr,
        betaPrice: s.plans.beta_price_inr,
        betaStartsAt: s.plans.beta_starts_at,
        betaEndsAt: s.plans.beta_ends_at,
      },
      month,
    );
    if (price.amount === null || price.amount <= 0) {
      skippedNoPrice += 1;
      continue;
    }
    const c = s.coupons;
    const rule = c
      ? {
          kind: c.kind,
          value: c.value,
          isActive: c.is_active,
          expiresAt: c.expires_at,
          maxUses: c.max_uses,
          usedCount: c.used_count,
          durationMonths: c.duration_months,
        }
      : null;
    const useCoupon = rule !== null && couponProblem(rule, now) === null && couponCoversMonth(rule, couponUses.get(s.id) ?? 0);
    rows.push({
      subscription_id: s.id,
      student_id: s.student_id,
      household_id: s.household_id ?? s.students?.household_id ?? null,
      account_id: s.account_id,
      program_id: s.students?.program_id ?? null,
      month,
      amount_inr: price.amount,
      discount_inr: useCoupon && rule ? discountFor(price.amount, rule) : 0,
      coupon_id: useCoupon && c ? c.id : null,
      due_on: dueOn,
      status: "open" as const,
    });
  }
  if (rows.length) {
    const { error: insertError } = await supabase.from("invoices").insert(rows);
    if (insertError) {
      if (insertError.code === "23505") return fail("Some invoices were created at the same time elsewhere. Refresh and run it again.");
      return fail("Couldn't create the invoices. Nothing was saved. Try again.");
    }
  }
  refreshBilling([]);
  const parts = [`${rows.length} invoice${rows.length === 1 ? "" : "s"} created for ${fmtMonth(month)}`];
  if (already.size) parts.push(`${already.size} already had one`);
  if (skippedNoPrice) parts.push(`${skippedNoPrice} skipped because the plan has no price`);
  return ok(`${parts.join(", ")}.`);
}

interface SubRow {
  id: string;
  student_id: string | null;
  household_id: string | null;
  account_id: string | null;
  custom_price_inr: number | null;
  price_locked_until: string | null;
  locked_price_inr: number | null;
  coupon_id: string | null;
  plans: {
    type: "free" | "batch" | "one_on_one";
    list_price_inr: number | null;
    beta_price_inr: number | null;
    beta_starts_at: string | null;
    beta_ends_at: string | null;
  } | null;
  students: { program_id: number | null; household_id: string | null; status: string } | null;
  coupons: {
    id: string;
    kind: "percent" | "flat";
    value: number;
    is_active: boolean;
    expires_at: string | null;
    max_uses: number | null;
    used_count: number;
    duration_months: number | null;
  } | null;
}

export async function voidInvoice(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = parseForm(invoiceIdSchema, formData);
  if (!parsed.ok) return parsed.state;
  const supabase = await createClient();
  const { count } = await supabase
    .from("payment_allocations")
    .select("id", { count: "exact", head: true })
    .eq("invoice_id", parsed.data.invoiceId);
  if (count) return fail("This invoice has payments against it, so it can't be voided.");
  const { data, error } = await supabase
    .from("invoices")
    .update({ status: "void" })
    .eq("id", parsed.data.invoiceId)
    .in("status", ["open", "draft"])
    .select("student_id, household_id");
  if (error || !data.length) return fail("Couldn't void it. Refresh and try again.");
  refreshBilling([data[0]?.student_id ?? null], data[0]?.household_id);
  return ok("Invoice voided.");
}

/** Notes that a payment reminder went out on WhatsApp. */
export async function logInvoiceReminder(invoiceId: string): Promise<void> {
  await requireAdmin();
  const parsed = invoiceIdSchema.safeParse({ invoiceId });
  if (!parsed.success) return;
  const supabase = await createClient();
  await supabase.from("invoices").update({ sent_at: new Date().toISOString() }).eq("id", parsed.data.invoiceId);
  revalidatePath("/admin/payments");
}

export async function savePaymentInstructions(_prev: FormState, formData: FormData): Promise<FormState> {
  const viewer = await requireAdmin();
  const parsed = parseForm(paymentInstructionsSchema, formData);
  if (!parsed.ok) return parsed.state;
  const v = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase
    .from("school_settings")
    .upsert(
      { key: "payment_instructions", value: { upi_id: v.upiId, payee_name: v.payeeName, note: v.note }, is_public: false, updated_by: viewer.userId },
      { onConflict: "key" },
    );
  if (error) return fail("Couldn't save. Try again.");
  revalidatePath("/admin/payments");
  return ok("Payment details saved. Reminders use them from now on.");
}
