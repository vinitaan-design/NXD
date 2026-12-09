import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { EmptyState, ErrorState, PaneSkeleton } from "@/components/ui/states";
import { ActionForm, AInput, ASelect } from "@/components/admin/action-form";
import { PaymentForm, type PayableFamily } from "@/components/admin/payment-form";
import { WaReminder } from "@/components/admin/wa-reminder";
import { requireAdmin } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { createMonthInvoices, markInvoicePaid, savePaymentInstructions } from "@/lib/admin/payments-actions";
import { PAYMENT_METHODS, PAYMENT_METHOD_LABEL, type ManualPaymentMethod } from "@/lib/admin/core-schemas";
import { invoiceBalance } from "@/lib/admin/billing";
import { INVOICE_STATUS_LABEL, INVOICE_STATUS_TONE } from "@/lib/admin/labels";
import { paymentInstructions } from "@/lib/admin/queries";
import { invoiceReminderText } from "@/lib/admin/schedule";
import { addMonths, fmtDate, fmtMonth, istDate, monthStart } from "@/lib/admin/time";
import { formatInr } from "@/lib/public/pricing";
import { whatsappLink } from "@/lib/whatsapp";

export const metadata: Metadata = { title: "Payments" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const methodOptions = PAYMENT_METHODS.map((m) => ({ value: m, label: PAYMENT_METHOD_LABEL[m] }));

interface OpenInvoice {
  id: string;
  number: string | null;
  month: string | null;
  due_on: string | null;
  sent_at: string | null;
  reported_paid_at: string | null;
  reported_reference: string | null;
  status: "draft" | "open" | "paid" | "partially_paid" | "void" | "uncollectible";
  amount_inr: number;
  discount_inr: number;
  student_id: string | null;
  household_id: string | null;
  payment_allocations: { amount_inr: number }[];
  students: { id: string; full_name: string; guardian_name: string | null; contact_phone: string | null } | null;
  households: { id: string; name: string } | null;
}

async function loadOpenInvoices() {
  const supabase = await createClient();
  return supabase
    .from("invoices")
    .select(
      "id, number, month, due_on, sent_at, reported_paid_at, reported_reference, status, amount_inr, discount_inr, student_id, household_id, payment_allocations(amount_inr), students(id, full_name, guardian_name, contact_phone), households(id, name)",
    )
    .in("status", ["open", "partially_paid"])
    .order("due_on", { ascending: true })
    .limit(300)
    .returns<OpenInvoice[]>();
}

async function Kpis() {
  await requireAdmin();
  const supabase = await createClient();
  const month = monthStart(new Date());
  const [collected, open, review] = await Promise.all([
    supabase.from("payments").select("amount_inr").eq("status", "succeeded").gte("paid_on", month).lt("paid_on", addMonths(month, 1)),
    loadOpenInvoices(),
    supabase.from("payments").select("id", { count: "exact", head: true }).eq("needs_review", true),
  ]);
  if (collected.error || open.error) return <ErrorState title="Payment numbers didn't load">Refresh the page to try again.</ErrorState>;
  const today = istDate(new Date());
  const balances = open.data.map((i) => ({ i, balance: invoiceBalance(i.amount_inr, i.discount_inr, i.payment_allocations.reduce((s, a) => s + a.amount_inr, 0)) }));
  const outstanding = balances.reduce((s, b) => s + b.balance, 0);
  const overdue = balances.filter((b) => b.i.due_on && b.i.due_on < today).length;
  const kpis = [
    { value: formatInr(collected.data.reduce((s, p) => s + p.amount_inr, 0)), label: `collected in ${fmtMonth(month)}` },
    { value: formatInr(outstanding), label: `outstanding on ${open.data.length} invoice${open.data.length === 1 ? "" : "s"}` },
    { value: String(overdue), label: "invoices past their due date" },
    { value: String(review.count ?? 0), label: "imported payments to check" },
  ];
  return (
    <div className="grid g4">
      {kpis.map((k) => (
        <Card key={k.label} className="kpi">
          <b>{k.value}</b>
          <span>{k.label}</span>
        </Card>
      ))}
    </div>
  );
}

async function OpenInvoices() {
  await requireAdmin();
  const [open, pay] = await Promise.all([loadOpenInvoices(), paymentInstructions()]);
  if (open.error) return <ErrorState title="Invoices didn't load">Refresh the page to try again.</ErrorState>;
  if (!open.data.length) {
    return (
      <EmptyState title="Nothing outstanding" icon="✓">
        <p>Every invoice is paid. Create this month&rsquo;s invoices above when the month starts.</p>
      </EmptyState>
    );
  }
  const today = istDate(new Date());
  return (
    <div className="tbl">
      <table>
        <caption className="sr-only">Invoices waiting for payment</caption>
        <thead>
          <tr>
            <th scope="col">Student</th>
            <th scope="col">Invoice</th>
            <th scope="col" className="num">
              Balance
            </th>
            <th scope="col">Due</th>
            <th scope="col">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {open.data.map((i) => {
            const paid = i.payment_allocations.reduce((s, a) => s + a.amount_inr, 0);
            const balance = invoiceBalance(i.amount_inr, i.discount_inr, paid);
            const late = i.due_on !== null && i.due_on < today;
            const who = i.students?.guardian_name ?? i.students?.full_name ?? "the family";
            return (
              <tr key={i.id}>
                <th scope="row">
                  {i.students ? (
                    <Link className="rowlink" href={`/admin/students/${i.students.id}`}>
                      {i.students.full_name}
                    </Link>
                  ) : (
                    "—"
                  )}
                  {i.households ? (
                    <div className="small">
                      <Link href={`/admin/students/family/${i.households.id}`}>{i.households.name}</Link>
                    </div>
                  ) : null}
                </th>
                <td>
                  <span className="mono small">{i.number}</span>
                  <div className="muted small">{i.month ? fmtMonth(i.month) : ""}</div>
                </td>
                <td className="num mono">
                  {formatInr(balance)}
                  {i.status === "partially_paid" ? <div className="muted small">of {formatInr(i.amount_inr - i.discount_inr)}</div> : null}
                </td>
                <td className="nowrap">
                  {i.due_on ? fmtDate(i.due_on) : "—"} {late ? <Chip tone="bad">Overdue</Chip> : <Chip tone={INVOICE_STATUS_TONE[i.status]}>{INVOICE_STATUS_LABEL[i.status]}</Chip>}
                  {i.sent_at ? <div className="muted small">Reminded {fmtDate(i.sent_at)}</div> : null}
                  {i.reported_paid_at ? (
                    <div className="small">
                      <Chip tone="brand">Family says paid</Chip>{" "}
                      <span className="muted">
                        {fmtDate(i.reported_paid_at)}
                        {i.reported_reference ? ` · ref ${i.reported_reference}` : ""}
                      </span>
                    </div>
                  ) : null}
                </td>
                <td>
                  <div className="actions">
                    <WaReminder
                      href={
                        i.students
                          ? whatsappLink(
                              i.students.contact_phone,
                              invoiceReminderText({
                                studentName: i.students.full_name,
                                guardianName: i.students.guardian_name,
                                month: i.month,
                                balance,
                                number: i.number,
                                pay,
                              }),
                            )
                          : null
                      }
                      target={{ kind: "invoice", invoiceId: i.id }}
                      to={who}
                      label={i.sent_at ? "Remind again" : "Send reminder"}
                    />
                    <details>
                      <summary className="btn btn-sm">Mark paid</summary>
                      <div className="popover">
                        <ActionForm action={markInvoicePaid} submitLabel="Save payment" size="sm" pendingLabel="Saving…">
                          <input type="hidden" name="invoiceId" value={i.id} />
                          <AInput name="amount" label="Amount received (₹)" inputMode="decimal" defaultValue={balance} required />
                          <AInput name="paidOn" label="Paid on" type="date" defaultValue={today} max={today} required />
                          <ASelect name="method" label="Method" options={methodOptions} defaultValue="upi" />
                          <AInput name="reference" label="UPI reference (optional)" />
                        </ActionForm>
                      </div>
                    </details>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

async function RecordPayment() {
  await requireAdmin();
  const supabase = await createClient();
  const [families, open] = await Promise.all([
    supabase.from("households").select("id, name, students(id, full_name, program_id, status)").order("name"),
    loadOpenInvoices(),
  ]);
  if (families.error || open.error) return <ErrorState title="Families didn't load">Refresh the page to try again.</ErrorState>;
  const payable: PayableFamily[] = families.data.map((f) => ({
    id: f.id,
    name: f.name,
    students: f.students.map((s) => ({
      id: s.id,
      name: s.full_name,
      programId: s.program_id,
      invoices: open.data
        .filter((i) => i.student_id === s.id)
        .map((i) => ({
          id: i.id,
          number: i.number,
          balance: invoiceBalance(i.amount_inr, i.discount_inr, i.payment_allocations.reduce((sum, a) => sum + a.amount_inr, 0)),
          label: `${i.number ?? "Invoice"}${i.month ? ` · ${fmtMonth(i.month)}` : ""}`,
        })),
    })),
  }));
  return <PaymentForm families={payable} today={istDate(new Date())} />;
}

async function RecentPayments({ searchParams }: { searchParams: SearchParams }) {
  await requireAdmin();
  const sp = await searchParams;
  const review = sp.show === "review";
  const supabase = await createClient();
  let q = supabase
    .from("payments")
    .select(
      "id, paid_on, amount_inr, method, source, status, bank_ref, payer_label, needs_review, households(id, name), payment_allocations(amount_inr, is_estimated, students(id, full_name))",
    )
    .order("paid_on", { ascending: false })
    .limit(50);
  if (review) q = q.eq("needs_review", true);
  const { data, error } = await q;
  if (error) return <ErrorState title="Payments didn't load">Refresh the page to try again.</ErrorState>;
  return (
    <>
      <nav className="seg" aria-label="Which payments">
        <Link href="/admin/payments" aria-current={review ? undefined : "true"}>
          Latest
        </Link>
        <Link href="/admin/payments?show=review" aria-current={review ? "true" : undefined}>
          To check
        </Link>
      </nav>
      {data.length ? (
        <div className="tbl">
          <table>
            <thead>
              <tr>
                <th scope="col">Date</th>
                <th scope="col">Family</th>
                <th scope="col">Split</th>
                <th scope="col" className="num">
                  Amount
                </th>
                <th scope="col">Method</th>
              </tr>
            </thead>
            <tbody>
              {data.map((p) => (
                <tr key={p.id}>
                  <td className="nowrap">{fmtDate(p.paid_on)}</td>
                  <td>
                    {p.households ? <Link href={`/admin/students/family/${p.households.id}`}>{p.households.name}</Link> : <span className="muted">{p.payer_label ?? "—"}</span>}
                  </td>
                  <td className="small">
                    {p.payment_allocations.map((a) => `${a.students?.full_name ?? "?"} ${formatInr(a.amount_inr)}${a.is_estimated ? "*" : ""}`).join(", ") || (
                      <span className="muted">Not split</span>
                    )}
                    {p.needs_review ? (
                      <>
                        {" "}
                        <Chip tone="warn">Check</Chip>
                      </>
                    ) : null}
                  </td>
                  <td className="num mono">{formatInr(p.amount_inr)}</td>
                  <td className="small">
                    {PAYMENT_METHOD_LABEL[p.method as ManualPaymentMethod] ?? p.method}
                    {p.bank_ref ? <div className="muted mono">{p.bank_ref}</div> : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="muted small">{review ? "Nothing to check." : "No payments yet."}</p>
      )}
      <p className="muted small">* split guessed during the import. Open the family to see the full history.</p>
    </>
  );
}

async function PaymentDetails() {
  await requireAdmin();
  const pay = await paymentInstructions();
  return (
    <ActionForm action={savePaymentInstructions} submitLabel="Save payment details" variant="default">
      <div className="fgrid">
        <AInput name="upiId" label="UPI ID" defaultValue={pay.upiId ?? ""} placeholder="nxd@okhdfcbank" />
        <AInput name="payeeName" label="Payee name" defaultValue={pay.payeeName ?? ""} placeholder="Music Lessons by NXD" />
      </div>
      <AInput name="note" label="Note in reminders" defaultValue={pay.note ?? ""} placeholder="Send the payment screenshot on WhatsApp" />
    </ActionForm>
  );
}

async function MonthInvoicesForm() {
  await requireAdmin();
  const thisMonth = monthStart(new Date()).slice(0, 7);
  return (
    <ActionForm action={createMonthInvoices} submitLabel="Create invoices" pendingLabel="Creating…" inline variant="brand">
      <AInput name="month" label="Month" type="month" defaultValue={thisMonth} required />
      <AInput name="dueDay" label="Payment due on (day of the month)" type="number" min={1} max={28} defaultValue={5} required />
    </ActionForm>
  );
}

export default function PaymentsPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <>
      <div className="pane-hd">
        <div>
          <h2>Payments</h2>
          <p className="muted small" style={{ marginTop: 4 }}>
            Families pay by UPI or bank transfer. Record what arrives and NXD marks the invoices paid.
          </p>
        </div>
      </div>
      <Suspense fallback={<PaneSkeleton cards={4} />}>
        <Kpis />
      </Suspense>
      <Card className="stack">
        <h3>Monthly invoices</h3>
        <p className="muted small">
          Creates an invoice for every student on a paid plan who doesn&rsquo;t have one for that month, using their custom or kept price, the
          beta or plan price, and their coupon. Safe to run again.
        </p>
        <Suspense fallback={<p className="muted small">Loading…</p>}>
          <MonthInvoicesForm />
        </Suspense>
      </Card>
      <h3>Waiting for payment</h3>
      <Suspense fallback={<PaneSkeleton cards={0} />}>
        <OpenInvoices />
      </Suspense>
      <Card className="stack">
        <details className="disclose">
          <summary>Record a payment</summary>
          <Suspense fallback={<p className="muted small">Loading families…</p>}>
            <RecordPayment />
          </Suspense>
        </details>
      </Card>
      <h3>Payments received</h3>
      <Suspense fallback={<PaneSkeleton cards={0} />}>
        <RecentPayments searchParams={searchParams} />
      </Suspense>
      <Card className="stack">
        <h3>UPI details for reminders</h3>
        <Suspense fallback={<p className="muted small">Loading…</p>}>
          <PaymentDetails />
        </Suspense>
      </Card>
    </>
  );
}
