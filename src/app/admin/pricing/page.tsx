import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { LinkButton } from "@/components/ui/button";
import { EmptyState, ErrorState, PaneSkeleton } from "@/components/ui/states";
import { ACheck, ActionForm, AInput, ASelect } from "@/components/admin/action-form";
import { requireAdmin } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { createCoupon, setCouponActive, updatePlan } from "@/lib/admin/pricing-actions";
import { SESSION_LENGTHS } from "@/lib/admin/core-schemas";
import { COUPON_PROBLEM_LABEL, couponProblem, describeCoupon } from "@/lib/admin/billing";
import { addDays, fmtDate, istDate } from "@/lib/admin/time";
import { formatInr, isBetaActive } from "@/lib/public/pricing";

export const metadata: Metadata = { title: "Pricing & discounts" };

const TYPE_LABEL = { free: "Free", batch: "Batch", one_on_one: "1-on-1" } as const;

/** A beta window is stored as instants; the form edits whole IST days. */
function betaDay(iso: string | null, edge: "start" | "end"): string {
  if (!iso) return "";
  const day = istDate(new Date(iso));
  return edge === "end" ? addDays(day, -1) : day;
}

async function Plans() {
  await requireAdmin();
  const supabase = await createClient();
  const [plans, counts] = await Promise.all([
    supabase
      .from("plans")
      .select(
        "id, name, type, sessions_per_month, reschedules_per_month, reschedule_notice_hours, list_price_inr, was_price_inr, beta_price_inr, beta_starts_at, beta_ends_at, session_duration_min, is_active, is_popular",
      )
      .order("sort_order")
      .order("id"),
    supabase.from("subscriptions").select("plan_id").in("status", ["trialing", "active", "past_due", "paused"]),
  ]);
  if (plans.error) return <ErrorState title="Plans didn't load">Refresh the page to try again.</ErrorState>;
  const students = new Map<number, number>();
  for (const s of counts.data ?? []) students.set(s.plan_id, (students.get(s.plan_id) ?? 0) + 1);
  const now = new Date();

  return (
    <div className="grid g2">
      {plans.data.map((p) => {
        const beta = isBetaActive({ betaPrice: p.beta_price_inr, betaStartsAt: p.beta_starts_at, betaEndsAt: p.beta_ends_at }, now);
        const free = p.type === "free";
        return (
          <Card key={p.id} className="stack">
            <div className="row between">
              <h3>{p.name}</h3>
              <div className="row" style={{ gap: 6 }}>
                <Chip>{TYPE_LABEL[p.type]}</Chip>
                {p.is_active ? <Chip tone="good">On website</Chip> : <Chip tone="warn">Hidden</Chip>}
                {beta ? <Chip tone="accent">Beta price live</Chip> : null}
              </div>
            </div>
            <p className="small muted">
              {free ? "Free" : p.list_price_inr === null ? "No price yet" : `${formatInr(beta && p.beta_price_inr !== null ? p.beta_price_inr : p.list_price_inr)} a month`}
              {" · "}
              {students.get(p.id) ?? 0} student{students.get(p.id) === 1 ? "" : "s"} on this subscription plan
            </p>
            <details className="disclose">
              <summary>Edit subscription plan</summary>
              <ActionForm action={updatePlan} submitLabel="Save subscription plan">
                <input type="hidden" name="id" value={p.id} />
                <input type="hidden" name="type" value={p.type} />
                <AInput name="name" label="Subscription plan name" defaultValue={p.name} required />
                {free ? null : (
                  <>
                    <div className="fgrid">
                      <AInput name="listPrice" label="Price (₹ a month)" inputMode="decimal" defaultValue={p.list_price_inr ?? ""} />
                      <AInput name="wasPrice" label="Old price to strike through (₹)" inputMode="decimal" defaultValue={p.was_price_inr ?? ""} />
                    </div>
                    <fieldset className="stack" style={{ border: "1px solid var(--line)", borderRadius: 8, padding: 12, margin: 0 }}>
                      <legend className="small" style={{ fontWeight: 600, padding: "0 4px" }}>
                        Beta pricing
                      </legend>
                      <div className="fgrid">
                        <AInput name="betaPrice" label="Beta price (₹ a month)" inputMode="decimal" defaultValue={p.beta_price_inr ?? ""} hint="Empty = no beta price." />
                        <AInput name="betaStartsOn" label="From" type="date" defaultValue={betaDay(p.beta_starts_at, "start")} hint="Empty = now." />
                        <AInput name="betaEndsOn" label="Until (last day)" type="date" defaultValue={betaDay(p.beta_ends_at, "end")} hint="Empty = until you remove it." />
                      </div>
                      <p className="muted small">Families who join during the beta keep the beta price when it ends (set per student under Subscription plan and price).</p>
                    </fieldset>
                  </>
                )}
                {free ? (
                  <>
                    <input type="hidden" name="sessionsPerMonth" value={p.sessions_per_month} />
                    <input type="hidden" name="reschedulesPerMonth" value={p.reschedules_per_month} />
                    <input type="hidden" name="rescheduleNoticeHours" value={p.reschedule_notice_hours} />
                    <input type="hidden" name="sessionDuration" value={p.session_duration_min} />
                  </>
                ) : (
                  <div className="fgrid">
                    <AInput name="sessionsPerMonth" label="Classes a month" type="number" min={0} max={31} defaultValue={p.sessions_per_month} />
                    <ASelect
                      name="sessionDuration"
                      label="Class length"
                      options={SESSION_LENGTHS.map((n) => ({ value: String(n), label: `${n} min` }))}
                      defaultValue={String(p.session_duration_min)}
                    />
                    <AInput name="reschedulesPerMonth" label="Reschedules a month" type="number" min={0} max={10} defaultValue={p.reschedules_per_month} />
                    <AInput name="rescheduleNoticeHours" label="Notice to reschedule (hours)" type="number" min={0} max={168} defaultValue={p.reschedule_notice_hours} />
                  </div>
                )}
                <ACheck name="isActive" label="Show on the website" defaultChecked={p.is_active} />
                <ACheck name="isPopular" label="Mark as most popular" defaultChecked={p.is_popular} />
              </ActionForm>
            </details>
          </Card>
        );
      })}
    </div>
  );
}

async function Coupons() {
  await requireAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("coupons")
    .select("id, code, kind, value, duration_months, max_uses, used_count, expires_at, is_active, created_at")
    .not("code", "is", null)
    .order("created_at", { ascending: false });
  if (error) return <ErrorState title="Coupons didn't load">Refresh the page to try again.</ErrorState>;
  const now = new Date();
  return data.length ? (
    <div className="list">
      {data.map((c) => {
        const problem = couponProblem(
          { kind: c.kind, value: c.value, isActive: c.is_active, expiresAt: c.expires_at, maxUses: c.max_uses, usedCount: c.used_count, durationMonths: c.duration_months },
          now,
        );
        return (
          <div key={c.id} className="li">
            <div className="grow">
              <b className="mono">{c.code}</b>{" "}
              <span className="muted small">{describeCoupon({ kind: c.kind, value: c.value, durationMonths: c.duration_months }, formatInr)}</span>
              <div className="muted small">
                Used {c.used_count}
                {c.max_uses ? ` of ${c.max_uses}` : ""} time{c.used_count === 1 ? "" : "s"}
                {c.expires_at ? ` · ends ${fmtDate(addDays(istDate(new Date(c.expires_at)), -1))}` : ""}
              </div>
            </div>
            <div className="row" style={{ gap: 8 }}>
              {problem ? <Chip tone="neutral">{COUPON_PROBLEM_LABEL[problem]}</Chip> : <Chip tone="good">Active</Chip>}
              <ActionForm action={setCouponActive} submitLabel={c.is_active ? "Pause" : "Activate"} variant="default" size="sm" inline>
                <input type="hidden" name="id" value={c.id} />
                <input type="hidden" name="active" value={c.is_active ? "false" : "true"} />
              </ActionForm>
            </div>
          </div>
        );
      })}
    </div>
  ) : (
    <p className="muted small">No coupons yet. Add one below; families enter it when they join, or you add it under a student&rsquo;s Subscription plan and price.</p>
  );
}

async function CustomPrices() {
  await requireAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("subscriptions")
    .select("id, custom_price_inr, price_locked_until, plans(name), students(id, full_name, households(name))")
    .in("status", ["trialing", "active", "past_due", "paused"])
    .not("custom_price_inr", "is", null)
    .order("price_locked_until", { ascending: true, nullsFirst: false });
  if (error) return <ErrorState title="Custom prices didn't load" />;
  if (!data.length) {
    return (
      <EmptyState title="No custom prices yet" action={<LinkButton href="/admin/students">Open students</LinkButton>}>
        <p>Set a family&rsquo;s own price, or keep an existing family&rsquo;s fee for 3 months, under Subscription plan and price on the student page.</p>
      </EmptyState>
    );
  }
  return (
    <div className="tbl">
      <table>
        <thead>
          <tr>
            <th scope="col">Student</th>
            <th scope="col">Family</th>
            <th scope="col">Subscription plan</th>
            <th scope="col" className="num">
              Price
            </th>
            <th scope="col">Until</th>
          </tr>
        </thead>
        <tbody>
          {data.map((s) => (
            <tr key={s.id}>
              <td>{s.students ? <Link href={`/admin/students/${s.students.id}`}>{s.students.full_name}</Link> : "—"}</td>
              <td>{s.students?.households?.name ?? "—"}</td>
              <td>{s.plans?.name}</td>
              <td className="num mono">{s.custom_price_inr === null ? "—" : formatInr(s.custom_price_inr)}</td>
              <td>{s.price_locked_until ? fmtDate(s.price_locked_until) : <span className="muted small">No end</span>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function PricingPage() {
  return (
    <>
      <div className="pane-hd">
        <div>
          <h2>Pricing, beta pricing &amp; discounts</h2>
          <p className="muted small" style={{ marginTop: 4 }}>
            Prices here show on the website and set new invoices. A custom family price always wins over the plan price.
          </p>
        </div>
        <LinkButton href="/pricing" external>
          View pricing page
        </LinkButton>
      </div>
      <Suspense fallback={<PaneSkeleton cards={4} />}>
        <Plans />
      </Suspense>
      <Card className="stack">
        <h3>Coupon codes</h3>
        <Suspense fallback={<p className="muted small">Loading…</p>}>
          <Coupons />
        </Suspense>
        <details className="disclose">
          <summary>Add a coupon</summary>
          <ActionForm action={createCoupon} submitLabel="Add coupon" resetOnSuccess>
            <div className="fgrid">
              <AInput name="code" label="Code" placeholder="NXDBETA" required autoCapitalize="characters" />
              <ASelect
                name="kind"
                label="Discount"
                options={[
                  { value: "percent", label: "Percent off" },
                  { value: "flat", label: "Rupees off" },
                ]}
                defaultValue="percent"
              />
              <AInput name="value" label="Amount (% or ₹)" inputMode="decimal" required />
              <AInput name="durationMonths" label="For how many months" type="number" min={1} max={24} hint="Empty = first month only." />
              <AInput name="maxUses" label="Total uses allowed" type="number" min={1} hint="Empty = no limit." />
              <AInput name="expiresOn" label="Last day to use" type="date" />
            </div>
          </ActionForm>
        </details>
      </Card>
      <h3>Custom family prices</h3>
      <Suspense fallback={<PaneSkeleton cards={0} />}>
        <CustomPrices />
      </Suspense>
    </>
  );
}
