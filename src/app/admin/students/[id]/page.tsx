import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { z } from "zod";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { LinkButton } from "@/components/ui/button";
import { ErrorState, PaneSkeleton } from "@/components/ui/states";
import { AClashOverride, ActionForm, AInput, ASelect, ATextArea } from "@/components/admin/action-form";
import { WaReminder } from "@/components/admin/wa-reminder";
import { StudentSheetMusic } from "@/components/admin/sheet-music-cards";
import { MonthReport } from "@/components/admin/month-report";
import { requireAdmin } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { addStudentNote, endSubscription, saveSubscription, updateStudent } from "@/lib/admin/students-actions";
import { addSlot, endSlot } from "@/lib/admin/schedule-actions";
import { createInvoice, voidInvoice } from "@/lib/admin/payments-actions";
import {
  PAYMENT_METHOD_LABEL,
  SESSION_LENGTHS,
  STUDENT_STATUSES,
  STUDENT_STATUS_LABEL,
  STUDENT_STATUS_TONE,
  type ManualPaymentMethod,
} from "@/lib/admin/core-schemas";
import { PRICE_SOURCE_LABEL, describeCoupon, invoiceBalance, monthlyPrice } from "@/lib/admin/billing";
import { paymentInstructions, programOptions, teacherOptions } from "@/lib/admin/queries";
import { ATTENDANCE_LABEL, classReminderText, inr, invoiceReminderText } from "@/lib/admin/schedule";
import { WEEKDAYS, addDays, addMonths, fmtClock, fmtDate, fmtMonth, fmtShortDay, fmtTime, istDate, monthStart, parseMonthParam } from "@/lib/admin/time";
import { formatInr } from "@/lib/public/pricing";
import { whatsappLink } from "@/lib/whatsapp";
import { INVOICE_STATUS_LABEL, INVOICE_STATUS_TONE, SUBSCRIPTION_STATUS_LABEL } from "@/lib/admin/labels";
import { toOptions } from "@/lib/students/levels";
import { getStudentLevels } from "@/lib/students/queries";

export const metadata: Metadata = { title: "Student" };

type Params = Promise<{ id: string }>;

const CURRENT = ["trialing", "active", "past_due", "paused"];

async function StudentDetail({ params, lessons }: { params: Params; lessons?: ReactNode }) {
  await requireAdmin();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const supabase = await createClient();
  const nowIso = new Date().toISOString();
  const today = istDate(new Date());
  const thisMonth = monthStart(today);

  const [student, subs, plans, slots, upcoming, recent, invoices, allocations, notes, summary, programs, teachers, families, pay, levelChoices] =
    await Promise.all([
      supabase
        .from("students")
        .select(
          "id, full_name, guardian_name, contact_phone, contact_email, program_id, interested_program_ids, grade, level, status, goals, session_duration_min, household_id, monthly_fee_inr, classes_per_month, needs_review, account_id, first_contact_on, created_at, program:programs(name), household:households(id, name, account_id)",
        )
        .eq("id", id)
        .maybeSingle(),
      supabase
        .from("subscriptions")
        .select(
          "id, status, plan_id, custom_price_inr, price_locked_until, locked_price_inr, current_period_start, created_at, plans(name, type, list_price_inr, beta_price_inr, beta_starts_at, beta_ends_at, session_duration_min, sessions_per_month), coupons(code, kind, value, duration_months)",
        )
        .eq("student_id", id)
        .order("created_at", { ascending: false }),
      supabase.from("plans").select("id, name, type, is_active, list_price_inr, session_duration_min").order("sort_order"),
      supabase
        .from("student_slots")
        .select("id, weekday, start_time, duration_min, meet_url, valid_from, valid_to, teachers(name)")
        .eq("student_id", id)
        .order("valid_from", { ascending: false }),
      supabase
        .from("classes")
        .select("id, starts_at, duration_min, status, meet_url, kind, rescheduled_from, enrollments!inner(student_id)")
        .eq("enrollments.student_id", id)
        .gte("starts_at", nowIso)
        .order("starts_at")
        .limit(6),
      supabase
        .from("classes")
        .select("id, starts_at, duration_min, status, enrollments!inner(student_id, status, late_cancel)")
        .eq("enrollments.student_id", id)
        .lt("starts_at", nowIso)
        .order("starts_at", { ascending: false })
        .limit(8),
      supabase
        .from("invoices")
        .select("id, number, month, amount_inr, discount_inr, status, due_on, sent_at, payment_allocations(amount_inr)")
        .eq("student_id", id)
        .order("month", { ascending: false })
        .limit(24),
      supabase
        .from("payment_allocations")
        .select("id, amount_inr, is_estimated, programs(name), payments!inner(paid_on, method, status, amount_inr, needs_review)")
        .eq("student_id", id)
        .limit(300),
      supabase.from("student_notes").select("id, noted_on, body, created_at").eq("student_id", id).order("created_at", { ascending: false }).limit(20),
      supabase.rpc("admin_month_summary", { p_month: thisMonth }),
      programOptions(),
      teacherOptions(),
      supabase.from("households").select("id, name").order("name"),
      paymentInstructions(),
      getStudentLevels(),
    ]);

  if (student.error) return <ErrorState title="This student didn't load">Refresh the page to try again.</ErrorState>;
  if (!student.data) notFound();
  const s = student.data;
  const alsoInterested = s.interested_program_ids
    .filter((pid) => pid !== s.program_id)
    .map((pid) => programs.find((o) => o.value === String(pid))?.label)
    .filter((label): label is string => Boolean(label));
  const current = (subs.data ?? []).find((x) => CURRENT.includes(x.status));
  const month = summary.data?.find((r) => r.student_id === id);
  const planLength = current?.plans?.session_duration_min ?? 30;
  const classLength = s.session_duration_min ?? planLength;
  const price = current?.plans
    ? monthlyPrice(
        { customPrice: current.custom_price_inr, priceLockedUntil: current.price_locked_until, lockedPrice: current.locked_price_inr },
        {
          listPrice: current.plans.list_price_inr,
          betaPrice: current.plans.beta_price_inr,
          betaStartsAt: current.plans.beta_starts_at,
          betaEndsAt: current.plans.beta_ends_at,
        },
        thisMonth,
      )
    : null;
  const used = (month?.attended ?? 0) + (month?.missed ?? 0) + (month?.late_cancelled ?? 0);
  const included = month?.included ?? null;
  const payments = (allocations.data ?? []).sort((a, b) => b.payments.paid_on.localeCompare(a.payments.paid_on)).slice(0, 12);
  const paidTotal = (allocations.data ?? []).filter((a) => a.payments.status === "succeeded").reduce((sum, a) => sum + a.amount_inr, 0);
  const activeSlots = (slots.data ?? []).filter((sl) => !sl.valid_to || sl.valid_to >= today);
  const pastSlots = (slots.data ?? []).filter((sl) => sl.valid_to && sl.valid_to < today);
  const chat = whatsappLink(s.contact_phone);
  const statusOptions = STUDENT_STATUSES.map((x) => ({ value: x, label: STUDENT_STATUS_LABEL[x] }));
  const planOptions = (plans.data ?? []).map((p) => ({
    value: String(p.id),
    label: `${p.name}${p.type !== "free" && p.list_price_inr === null ? " (no price yet)" : ""}`,
  }));
  const grandfatherDefault = addDays(addMonths(thisMonth, 3), -1);

  return (
    <>
      <div className="pane-hd">
        <div>
          <div className="eyebrow">
            <Link href="/admin/students">Students</Link>
            {s.household ? (
              <>
                {" / "}
                <Link href={`/admin/students/family/${s.household.id}`}>{s.household.name}</Link>
              </>
            ) : null}
          </div>
          <h2 style={{ marginTop: 4 }}>{s.full_name}</h2>
          <div className="row small" style={{ marginTop: 6, gap: 6 }}>
            <Chip tone={STUDENT_STATUS_TONE[s.status]}>{STUDENT_STATUS_LABEL[s.status]}</Chip>
            {s.program ? <Chip>{s.program.name}</Chip> : null}
            {alsoInterested.length > 0 ? <Chip>Also interested in {alsoInterested.join(", ")}</Chip> : null}
            {s.grade && s.grade !== "NA" ? <Chip>{s.grade}</Chip> : null}
            {s.level ? <Chip>{s.level}</Chip> : null}
            {s.household?.account_id || s.account_id ? <Chip tone="good">Portal login</Chip> : <Chip>No portal login yet</Chip>}
            {s.needs_review ? <Chip tone="warn">Imported details to check</Chip> : null}
          </div>
        </div>
        {chat ? (
          <LinkButton href={chat} external variant="brand">
            Message on WhatsApp
          </LinkButton>
        ) : null}
      </div>

      {lessons}

      <div className="grid g2">
        <Card className="stack">
          <div className="row between">
            <h3>{fmtMonth(thisMonth)}</h3>
            <span className="muted small">{classLength} min classes</span>
          </div>
          {included ? (
            <>
              <div className="row between">
                <b className="mono">
                  {used} of {included} classes used
                </b>
                <span className="muted small">{month?.upcoming ?? 0} upcoming</span>
              </div>
              <div className="meter" role="img" aria-label={`${used} of ${included} classes used`}>
                <i style={{ width: `${Math.min(100, (used / Math.max(1, included)) * 100)}%` }} />
              </div>
            </>
          ) : (
            <p className="muted small">Not on a subscription plan, so there’s no class count for this month. Choose one under Subscription plan and price.</p>
          )}
          <p className="small muted">
            {month?.attended ?? 0} attended · {month?.missed ?? 0} no-show · {month?.late_cancelled ?? 0} late cancel ·{" "}
            {month?.credited ?? 0} credited (cancelled by NXD). Unused classes expire at month end.
          </p>
          <dl className="kv">
            <dt>Paid this month</dt>
            <dd className="mono">{inr(month?.paid_inr ?? 0)}</dd>
            <dt>Paid in total</dt>
            <dd className="mono">{formatInr(paidTotal)}</dd>
            {s.monthly_fee_inr ? (
              <>
                <dt>Fee on record</dt>
                <dd className="mono">{formatInr(s.monthly_fee_inr)} a month (from the old sheet)</dd>
              </>
            ) : null}
          </dl>
        </Card>

        <Card className="stack">
          <h3>Subscription plan and price</h3>
          {current?.plans ? (
            <dl className="kv">
              <dt>Subscription plan</dt>
              <dd>
                {current.plans.name} {current.status !== "active" ? <Chip tone="warn">{SUBSCRIPTION_STATUS_LABEL[current.status]}</Chip> : null}
              </dd>
              <dt>Monthly fee this family pays</dt>
              <dd>
                <b className="mono">{inr(price?.amount)}</b> <span className="muted small">{price ? PRICE_SOURCE_LABEL[price.source] : ""}</span>
                {current.price_locked_until ? <div className="muted small">Kept until {fmtDate(current.price_locked_until)}, then the subscription plan’s usual price.</div> : null}
              </dd>
              {current.coupons ? (
                <>
                  <dt>Coupon</dt>
                  <dd>
                    <span className="mono">{current.coupons.code}</span>{" "}
                    <span className="muted small">{describeCoupon({ ...current.coupons, durationMonths: current.coupons.duration_months }, formatInr)}</span>
                  </dd>
                </>
              ) : null}
            </dl>
          ) : (
            <p className="muted small">Not on a subscription plan. Choose one so monthly classes are counted and invoices can be made.</p>
          )}
          <details className="disclose">
            <summary>{current ? "Change subscription plan or price" : "Put on a subscription plan"}</summary>
            <ActionForm action={saveSubscription} submitLabel={current ? "Save subscription plan" : "Start subscription plan"}>
              <input type="hidden" name="studentId" value={s.id} />
              <div className="fgrid">
                <ASelect name="planId" label="Subscription plan" options={planOptions} defaultValue={current ? String(current.plan_id) : undefined} placeholder="Choose a subscription plan" required />
                <AInput
                  name="customPrice"
                  label="Custom family price (₹ a month)"
                  inputMode="decimal"
                  defaultValue={current?.custom_price_inr ?? (current ? undefined : (s.monthly_fee_inr ?? undefined))}
                  hint="Leave empty to charge the subscription plan’s usual price."
                />
                <AInput
                  name="priceLockedUntil"
                  label="Keep this custom price until"
                  type="date"
                  defaultValue={current ? (current.price_locked_until ?? undefined) : s.monthly_fee_inr ? grandfatherDefault : undefined}
                  hint="Existing families keep their fee for 3 months. Empty = no end."
                />
                <AInput name="couponCode" label="Coupon code (optional)" defaultValue={current?.coupons?.code ?? undefined} autoCapitalize="characters" />
                <AInput name="startsOn" label="Subscription starts on" type="date" defaultValue={today} required />
              </div>
            </ActionForm>
            {current ? (
              <div style={{ marginTop: 12 }}>
                <ActionForm action={endSubscription} submitLabel="End this subscription" variant="danger" size="sm" pendingLabel="Ending…" inline>
                  <input type="hidden" name="id" value={current.id} />
                  <input type="hidden" name="studentId" value={s.id} />
                </ActionForm>
              </div>
            ) : null}
          </details>
        </Card>
      </div>

      <Card className="stack">
        <div className="row between">
          <h3>Weekly class slot</h3>
          <Link href="/admin/schedule" className="small">
            Open scheduling
          </Link>
        </div>
        {activeSlots.length ? (
          <div className="list">
            {activeSlots.map((sl) => (
              <div key={sl.id} className="li">
                <div className="grow">
                  <b>
                    {WEEKDAYS[sl.weekday]}s, {fmtClock(sl.start_time)} IST
                  </b>{" "}
                  <span className="muted small">· {sl.duration_min} min</span>
                  <div className="small muted">
                    {sl.teachers?.name ?? "No teacher set"} · from {fmtDate(sl.valid_from)}
                    {sl.valid_to ? ` to ${fmtDate(sl.valid_to)}` : ""}
                    {sl.meet_url ? (
                      <>
                        {" · "}
                        <a href={sl.meet_url} target="_blank" rel="noopener noreferrer">
                          Meet link
                        </a>
                      </>
                    ) : " · no Meet link"}
                  </div>
                </div>
                <ActionForm action={endSlot} submitLabel="End weekly slot" variant="default" size="sm" inline pendingLabel="Ending…">
                  <input type="hidden" name="id" value={sl.id} />
                  <input type="hidden" name="studentId" value={s.id} />
                  <AInput name="validTo" label="Last class on or before" type="date" defaultValue={today} min={sl.valid_from} required />
                </ActionForm>
              </div>
            ))}
          </div>
        ) : (
          <p className="muted small">No weekly slot. 1-on-1 students get a fixed weekly time; add it here.</p>
        )}
        {pastSlots.length ? <p className="muted small">{pastSlots.length} earlier slot{pastSlots.length === 1 ? "" : "s"} ended.</p> : null}
        <details className="disclose">
          <summary>Add a weekly slot</summary>
          <ActionForm action={addSlot} submitLabel="Add weekly slot" resetOnSuccess>
            <input type="hidden" name="studentId" value={s.id} />
            <div className="fgrid">
              <ASelect name="weekday" label="Day" options={WEEKDAYS.map((d, i) => ({ value: String(i), label: d }))} required placeholder="Choose a day" />
              <AInput name="startTime" label="Start time (IST)" type="time" step={300} required />
              <ASelect
                name="duration"
                label="Class length"
                options={SESSION_LENGTHS.map((n) => ({ value: String(n), label: `${n} min` }))}
                defaultValue={String(classLength)}
              />
              <ASelect name="teacherId" label="Teacher" options={teachers} placeholder="Choose later" />
              <AInput name="validFrom" label="First class on or after" type="date" defaultValue={today} required />
            </div>
            <AInput
              name="meetUrl"
              label="Google Meet link"
              type="url"
              placeholder="https://meet.google.com/abc-defg-hij"
              hint="Use the student's recurring Meet link. Every class from this slot gets it. Leave empty to get a Meet link per class from Google Calendar."
            />
            <AClashOverride />
          </ActionForm>
        </details>
      </Card>

      <div className="grid g2">
        <Card className="stack">
          <h3>Next classes</h3>
          {upcoming.data?.length ? (
            <div className="list">
              {upcoming.data.map((c) => (
                <div key={c.id} className="li">
                  <div className="grow">
                    <b className="small">
                      {fmtShortDay(c.starts_at)}, {fmtTime(c.starts_at)}
                    </b>{" "}
                    <span className="muted small">· {c.duration_min} min</span>
                    {c.rescheduled_from ? <div className="muted small">Moved from {fmtShortDay(c.rescheduled_from)}</div> : null}
                  </div>
                  {c.status === "scheduled" ? (
                    <WaReminder
                      href={whatsappLink(
                        s.contact_phone,
                        classReminderText({
                          studentName: s.full_name,
                          guardianName: s.guardian_name,
                          programName: s.program?.name ?? null,
                          startsAt: c.starts_at,
                          meetUrl: c.meet_url,
                        }),
                      )}
                      target={{ kind: "class", classId: c.id, studentId: s.id }}
                      to={s.guardian_name ?? s.full_name}
                    />
                  ) : (
                    <Chip>{c.status.replaceAll("_", " ")}</Chip>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <p className="muted small">Nothing scheduled. Add a weekly slot, then make classes on Scheduling.</p>
          )}
        </Card>
        <Card className="stack">
          <h3>Recent classes</h3>
          {recent.data?.length ? (
            <div className="list">
              {recent.data.map((c) => {
                const e = c.enrollments[0];
                return (
                  <div key={c.id} className="li">
                    <span className="small">
                      {fmtShortDay(c.starts_at)}, {fmtTime(c.starts_at)}
                    </span>
                    {e ? (
                      <Chip tone={e.status === "attended" ? "good" : e.status === "scheduled" ? "warn" : "neutral"}>
                        {e.status === "scheduled" ? "Needs marking" : ATTENDANCE_LABEL[e.status]}
                        {e.late_cancel ? " (late)" : ""}
                      </Chip>
                    ) : null}
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="muted small">No past classes on record.</p>
          )}
        </Card>
      </div>

      <Card className="stack">
        <h3>Invoices</h3>
        {invoices.data?.length ? (
          <div className="tbl">
            <table>
              <thead>
                <tr>
                  <th scope="col">Invoice</th>
                  <th scope="col">Month</th>
                  <th scope="col" className="num">
                    Amount
                  </th>
                  <th scope="col" className="num">
                    Balance
                  </th>
                  <th scope="col">Status</th>
                  <th scope="col">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {invoices.data.map((inv) => {
                  const paid = inv.payment_allocations.reduce((sum, a) => sum + a.amount_inr, 0);
                  const balance = invoiceBalance(inv.amount_inr, inv.discount_inr, paid);
                  const open = inv.status === "open" || inv.status === "partially_paid";
                  return (
                    <tr key={inv.id}>
                      <td className="mono small">{inv.number}</td>
                      <td>{inv.month ? fmtMonth(inv.month) : "—"}</td>
                      <td className="num mono">
                        {formatInr(inv.amount_inr - inv.discount_inr)}
                        {inv.discount_inr ? <div className="muted small">after {formatInr(inv.discount_inr)} off</div> : null}
                      </td>
                      <td className="num mono">{open ? formatInr(balance) : "—"}</td>
                      <td>
                        <Chip tone={INVOICE_STATUS_TONE[inv.status]}>{INVOICE_STATUS_LABEL[inv.status]}</Chip>
                      </td>
                      <td>
                        <div className="actions">
                          {open ? (
                            <WaReminder
                              href={whatsappLink(
                                s.contact_phone,
                                invoiceReminderText({
                                  studentName: s.full_name,
                                  guardianName: s.guardian_name,
                                  month: inv.month,
                                  balance,
                                  number: inv.number,
                                  pay,
                                }),
                              )}
                              target={{ kind: "invoice", invoiceId: inv.id }}
                              to={s.guardian_name ?? s.full_name}
                              label={inv.sent_at ? "Remind again" : "Send reminder"}
                            />
                          ) : null}
                          {inv.status === "open" && paid === 0 ? (
                            <ActionForm action={voidInvoice} submitLabel="Void" variant="ghost" size="sm" inline pendingLabel="Voiding…">
                              <input type="hidden" name="invoiceId" value={inv.id} />
                            </ActionForm>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="muted small">No invoices yet. Families who pay by UPI get one each month.</p>
        )}
        <p className="muted small">
          To mark an invoice paid, record the payment on <Link href="/admin/payments">Payments</Link>
          {s.household ? (
            <>
              {" "}
              or the <Link href={`/admin/students/family/${s.household.id}`}>family page</Link>
            </>
          ) : null}
          .
        </p>
        <details className="disclose">
          <summary>Create an invoice</summary>
          <ActionForm action={createInvoice} submitLabel="Create invoice" resetOnSuccess>
            <input type="hidden" name="studentId" value={s.id} />
            <div className="fgrid">
              <AInput name="month" label="For month" type="month" defaultValue={thisMonth.slice(0, 7)} required />
              <AInput
                name="amount"
                label="Amount (₹)"
                inputMode="decimal"
                defaultValue={price?.amount ?? s.monthly_fee_inr ?? undefined}
                required
                hint={price ? PRICE_SOURCE_LABEL[price.source] : undefined}
              />
              <AInput name="couponCode" label="Coupon (optional)" autoCapitalize="characters" />
              <AInput name="dueOn" label="Due on" type="date" defaultValue={addDays(today, 5)} required />
            </div>
            <AInput name="notes" label="Note on the invoice (optional)" />
          </ActionForm>
        </details>
      </Card>

      <Card className="stack">
        <h3>Payments</h3>
        {payments.length ? (
          <div className="list">
            {payments.map((a) => (
              <div key={a.id} className="li">
                <div className="grow">
                  <b className="small">{fmtDate(a.payments.paid_on)}</b>{" "}
                  <span className="muted small">
                    · {PAYMENT_METHOD_LABEL[a.payments.method as ManualPaymentMethod] ?? a.payments.method}
                    {a.programs ? ` · ${a.programs.name}` : ""}
                  </span>
                  {a.is_estimated ? <div className="muted small">Split guessed during import</div> : null}
                </div>
                <span className="mono">{formatInr(a.amount_inr)}</span>
                {a.payments.status !== "succeeded" ? <Chip tone="warn">{a.payments.status}</Chip> : null}
              </div>
            ))}
          </div>
        ) : (
          <p className="muted small">No payments recorded for this student.</p>
        )}
      </Card>

      <div className="grid g2">
        <Card className="stack">
          <h3>Details</h3>
          <ActionForm action={updateStudent} submitLabel="Save details">
            <input type="hidden" name="id" value={s.id} />
            <div className="fgrid">
              <AInput name="fullName" label="Student name" defaultValue={s.full_name} required />
              <AInput name="guardianName" label="Parent or guardian" defaultValue={s.guardian_name ?? ""} />
              <AInput name="contactPhone" label="WhatsApp number" type="tel" defaultValue={s.contact_phone ?? ""} />
              <AInput name="contactEmail" label="Email" type="email" defaultValue={s.contact_email ?? ""} hint="Their portal login links to this family by email." />
              <ASelect name="programId" label="Instrument" options={programs} defaultValue={s.program_id ? String(s.program_id) : ""} placeholder="Not set" />
              <ASelect name="grade" label="Exam grade" options={choiceOptions(levelChoices.grades, s.grade)} defaultValue={s.grade ?? ""} placeholder="Not set" />
              <ASelect name="level" label="Level" options={choiceOptions(levelChoices.levels, s.level)} defaultValue={s.level ?? ""} placeholder="Not set" />
              <ASelect name="status" label="Status" options={statusOptions} defaultValue={s.status} />
              <ASelect
                name="sessionDuration"
                label="Class length"
                options={SESSION_LENGTHS.map((n) => ({ value: String(n), label: `${n} min` }))}
                defaultValue={s.session_duration_min ? String(s.session_duration_min) : ""}
                placeholder={`Same as subscription plan (${planLength} min)`}
              />
              <ASelect
                name="householdId"
                label="Family"
                options={(families.data ?? []).map((f) => ({ value: f.id, label: f.name }))}
                defaultValue={s.household_id ?? ""}
                placeholder="No family"
              />
            </div>
            <ATextArea name="goals" label="Goals" defaultValue={s.goals ?? ""} rows={3} />
          </ActionForm>
        </Card>
        <Card className="stack">
          <h3>Notes</h3>
          <ActionForm action={addStudentNote} submitLabel="Add note" resetOnSuccess variant="default">
            <input type="hidden" name="studentId" value={s.id} />
            <ATextArea name="body" label="New note (only admins see notes)" rows={3} required />
          </ActionForm>
          {notes.data?.length ? (
            <div className="list">
              {notes.data.map((n) => (
                <div key={n.id} className="li">
                  <div className="grow">
                    <div className="muted small">{fmtDate(n.noted_on ?? n.created_at)}</div>
                    <p className="lead-msg small">{n.body}</p>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="muted small">No notes yet.</p>
          )}
          <p className="muted small">
            On record since {fmtDate(s.first_contact_on ?? s.created_at)}
            {s.classes_per_month ? ` · ${s.classes_per_month} classes a month on the old sheet` : ""}.
          </p>
        </Card>
      </div>
    </>
  );
}

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

async function ReportSection({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  await requireAdmin();
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  if (!z.uuid().safeParse(id).success) return null;
  const thisMonth = monthStart(new Date());
  const raw = Array.isArray(sp.report) ? sp.report[0] : sp.report;
  const month = parseMonthParam(raw, thisMonth);
  return <MonthReport studentId={id} month={month > thisMonth ? thisMonth : month} basePath={`/admin/students/${id}`} />;
}

async function SheetMusicSection({ params }: { params: Params }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return null;
  return <StudentSheetMusic studentId={id} />;
}

/** The choices, plus the student's current value if it is no longer on the list. */
function choiceOptions(choices: readonly string[], current: string | null) {
  return toOptions(current && !choices.includes(current) ? [...choices, current] : choices);
}

export default function StudentPage({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  return (
    <>
      <Suspense fallback={<PaneSkeleton cards={2} />}>
        <StudentDetail
          params={params}
          lessons={
            <Suspense fallback={<PaneSkeleton cards={0} />}>
              <SheetMusicSection params={params} />
            </Suspense>
          }
        />
      </Suspense>
      <Suspense fallback={<PaneSkeleton cards={1} />}>
        <ReportSection params={params} searchParams={searchParams} />
      </Suspense>
    </>
  );
}
