import type { Metadata } from "next";
import { Suspense } from "react";
import { ActionForm, AInput, ASelect, ATextArea } from "@/components/admin/action-form";
import { NoStudents } from "@/components/portal/no-students";
import { Alert } from "@/components/ui/alert";
import { LinkButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { ErrorState, PaneSkeleton } from "@/components/ui/states";
import { requireStudent } from "@/lib/auth/dal";
import { fmtDate, monthRange, monthStart } from "@/lib/admin/time";
import { SESSION_MINUTES_DEFAULT } from "@/lib/public/copy";
import { getPlans } from "@/lib/public/content";
import { formatInr, periodLabel, planBlurb, planFeatures, priceView, sortPlans } from "@/lib/public/pricing";
import { sendPortalRequest } from "@/lib/portal/actions";
import { getFamily } from "@/lib/portal/queries";
import { usageRatio } from "@/lib/portal/rules";
import { createClient } from "@/lib/supabase/server";
import { SITE } from "@/lib/site";

export const metadata: Metadata = { title: "Subscription" };

const SUB_STATUS: Record<string, string> = {
  trialing: "Trial",
  active: "Active",
  past_due: "Payment due",
  paused: "Paused",
  cancelled: "Cancelled",
  expired: "Ended",
};

async function Subscription() {
  await requireStudent();
  const now = new Date();
  const [family, plans] = await Promise.all([getFamily(), getPlans()]);
  if (!family.ok) return <ErrorState title="Your subscription didn't load">Refresh the page to try again.</ErrorState>;
  const students = family.data.students;
  if (!students.length) return <NoStudents />;
  const supabase = await createClient();
  const range = monthRange(monthStart(now));
  const [subs, requests, ...used] = await Promise.all([
    supabase
      .from("subscriptions")
      .select("id, student_id, status, custom_price_inr, locked_price_inr, price_locked_until, current_period_end, paused_until, plans(name, type, sessions_per_month, session_duration_min)")
      .in("status", ["trialing", "active", "past_due", "paused"]),
    supabase.from("leads").select("id, source, student_id, message, created_at, status").in("status", ["new", "contacted"]).order("created_at", { ascending: false }).limit(10),
    ...students.map((s) => supabase.rpc("sessions_used", { p_student_id: s.id, p_from: range.from, p_to: range.to })),
  ]);
  const options = students.map((s) => ({ value: s.id, label: s.name }));
  const paidPlans = plans.ok ? sortPlans(plans.data).filter((p) => p.type !== "free") : [];

  return (
    <>
      <div className="pane-hd">
        <div>
          <h2>Subscription</h2>
          <p className="muted small">Plans are prepaid monthly. Cancel any time; classes continue to the end of the paid month.</p>
        </div>
      </div>

      {(requests.data ?? []).map((r) => (
        <Alert key={r.id} tone="brand">
          {r.source === "portal_trial" ? "Free trial requested" : "Plan change requested"} on {fmtDate(r.created_at)}. We&rsquo;ll confirm on
          WhatsApp.
        </Alert>
      ))}

      <Card className="stack">
        <h3>Your students</h3>
        <div className="list">
          {students.map((s, i) => {
            const sub = subs.data?.find((x) => x.student_id === s.id);
            const plan = sub?.plans;
            const usedNow = used[i]?.data ?? 0;
            const included = plan?.sessions_per_month ?? 0;
            const price = sub?.custom_price_inr ?? sub?.locked_price_inr ?? null;
            return (
              <div key={s.id} className="li">
                <div className="grow">
                  <b>{s.name}</b>
                  <div className="muted small">
                    {plan ? plan.name : s.status === "active" || s.status === "payment_pending" ? "Current NXD plan" : "Free plan"}
                    {s.programName ? ` · ${s.programName}` : ""}
                    {price !== null ? ` · ${formatInr(price)} a month` : ""}
                    {sub?.price_locked_until ? ` · current fee kept until ${fmtDate(sub.price_locked_until)}` : ""}
                    {sub?.paused_until ? ` · paused until ${fmtDate(sub.paused_until)}` : ""}
                  </div>
                  {included > 0 ? (
                    <div className="stack" style={{ gap: 4, marginTop: 6, maxWidth: 320 }}>
                      <span className="small mono">
                        {usedNow} of {included} classes used this month
                      </span>
                      <div className="meter" role="img" aria-label={`${usedNow} of ${included} classes used`}>
                        <i style={{ width: `${usageRatio(usedNow, included) * 100}%` }} />
                      </div>
                    </div>
                  ) : null}
                </div>
                {sub ? <Chip tone={sub.status === "active" ? "good" : "warn"}>{SUB_STATUS[sub.status] ?? sub.status}</Chip> : null}
              </div>
            );
          })}
        </div>
      </Card>

      <Card className="stack">
        <h3>Change or start a plan</h3>
        {paidPlans.length ? (
          <>
            <div className="grid g3">
              {paidPlans.map((p) => {
                const price = priceView(p, now);
                return (
                  <div key={p.slug} className={`card plan${p.isPopular ? " plan-featured" : ""}`}>
                    <div className="row between">
                      <h3>{p.name}</h3>
                      {price.isBeta ? <Chip tone="accent">Beta price</Chip> : null}
                    </div>
                    <p className="price" style={{ fontSize: "1.6rem" }}>
                      {price.amount !== null ? formatInr(price.amount) : "On request"}
                      {price.compareAt !== null ? <s>{formatInr(price.compareAt)}</s> : null}
                      <span className="price-period">{periodLabel(p.billingPeriodMonths)}</span>
                    </p>
                    <p className="muted small">{planBlurb(p)}</p>
                    <ul>
                      {planFeatures(p, SESSION_MINUTES_DEFAULT).map((f) => (
                        <li key={f}>{f}</li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>
            <ActionForm action={sendPortalRequest} submitLabel="Send plan request" pendingLabel="Sending…">
              <input type="hidden" name="kind" value="plan" />
              <div className="fgrid">
                <ASelect name="planSlug" label="Plan" options={paidPlans.map((p) => ({ value: p.slug, label: p.name }))} required placeholder="Choose a plan" />
                <ASelect name="studentId" label="For" options={options} defaultValue={options[0]?.value} />
                <AInput name="preferredTime" label="Preferred class times" placeholder="Weekday evenings after 6 pm" maxLength={120} />
              </div>
              <ATextArea name="message" label="Anything else? (optional)" rows={2} maxLength={1000} placeholder="Discount code, questions, 45-minute classes…" />
              <p className="muted small">NXD confirms your weekly class time on WhatsApp, then your first invoice appears under Payments.</p>
            </ActionForm>
          </>
        ) : (
          <div className="stack">
            <p className="small">Paid plans and prices are being finalised. Message us on WhatsApp and we&rsquo;ll set up the right plan for you.</p>
            <div>
              <LinkButton href={SITE.whatsappUrl} external variant="brand">
                Chat on WhatsApp
              </LinkButton>
            </div>
          </div>
        )}
      </Card>

      <Card className="stack">
        <h3>Book a free trial class</h3>
        <p className="muted small">Not sure yet? Try a free 30-minute online class first.</p>
        <ActionForm action={sendPortalRequest} submitLabel="Request a free trial" pendingLabel="Sending…" variant="default">
          <input type="hidden" name="kind" value="trial" />
          <div className="fgrid">
            <ASelect name="studentId" label="For" options={options} defaultValue={options[0]?.value} />
            <AInput name="preferredTime" label="Preferred days and times" placeholder="Saturday morning" maxLength={120} />
          </div>
        </ActionForm>
      </Card>

      <p className="muted small">To pause or cancel a plan, message us on WhatsApp. Unused classes expire at the end of each month.</p>
    </>
  );
}

export default function SubscriptionPage() {
  return (
    <Suspense fallback={<PaneSkeleton />}>
      <Subscription />
    </Suspense>
  );
}
