import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { EmptyState, ErrorState, PaneSkeleton } from "@/components/ui/states";
import { requireStudent } from "@/lib/auth/dal";
import { PAYMENT_METHOD_LABEL, type ManualPaymentMethod } from "@/lib/admin/core-schemas";
import { INVOICE_STATUS_LABEL, INVOICE_STATUS_TONE } from "@/lib/admin/labels";
import { fmtDate, fmtMonth } from "@/lib/admin/time";
import { formatInr } from "@/lib/public/pricing";
import { getInvoices } from "@/lib/portal/queries";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Payments" };

function methodLabel(m: string): string {
  return m in PAYMENT_METHOD_LABEL ? PAYMENT_METHOD_LABEL[m as ManualPaymentMethod] : m === "razorpay" ? "Online" : "Other";
}

async function Payments() {
  await requireStudent();
  const supabase = await createClient();
  const [invoices, payments] = await Promise.all([
    getInvoices(),
    supabase
      .from("payments")
      .select("id, paid_on, amount_inr, method, status, description, payment_allocations(students(full_name), programs(name))")
      .eq("status", "succeeded")
      .order("paid_on", { ascending: false })
      .limit(36),
  ]);
  if (!invoices.ok || payments.error) return <ErrorState title="Payments didn't load">Refresh the page to try again.</ErrorState>;
  const due = invoices.data.filter((i) => i.balance > 0);
  const totalDue = due.reduce((s, i) => s + i.balance, 0);
  const paidTotal = payments.data.reduce((s, p) => s + p.amount_inr, 0);

  return (
    <>
      <div className="pane-hd">
        <div>
          <h2>Payments</h2>
          <p className="muted small">
            {totalDue > 0 ? (
              <>
                <b className="mono">{formatInr(totalDue)}</b> due ·{" "}
              </>
            ) : null}
            Paid so far: <b className="mono">{formatInr(paidTotal)}</b>
          </p>
        </div>
      </div>

      <Card className="stack">
        <h3>Invoices</h3>
        {invoices.data.length ? (
          <div className="tbl">
            <table>
              <thead>
                <tr>
                  <th scope="col">Invoice</th>
                  <th scope="col">For</th>
                  <th scope="col" className="num">
                    Amount
                  </th>
                  <th scope="col">Status</th>
                  <th scope="col">
                    <span className="sr-only">Action</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {invoices.data.map((i) => (
                  <tr key={i.id}>
                    <td className="mono small nowrap">{i.number ?? "—"}</td>
                    <td>
                      {i.studentName ?? "Lessons"}
                      <div className="muted small">
                        {i.month ? fmtMonth(i.month) : fmtDate(i.createdAt)}
                        {i.programName ? ` · ${i.programName}` : ""}
                      </div>
                    </td>
                    <td className="num mono">{formatInr(i.amount - i.discount)}</td>
                    <td>
                      <Chip tone={INVOICE_STATUS_TONE[i.status]}>{INVOICE_STATUS_LABEL[i.status]}</Chip>
                      {i.balance > 0 && i.reportedPaidAt ? (
                        <div className="muted small">You told us it&rsquo;s paid</div>
                      ) : null}
                    </td>
                    <td className="nowrap">
                      <Link className={`btn btn-sm${i.balance > 0 && !i.reportedPaidAt ? " btn-primary" : " btn-ghost"}`} href={`/portal/payments/${i.id}`}>
                        {i.balance > 0 ? (i.reportedPaidAt ? "View" : "Pay now") : i.status === "paid" ? "Receipt" : "View"}
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState title="No invoices yet">
            <p>When you join a paid plan, your monthly invoice appears here with UPI payment details.</p>
          </EmptyState>
        )}
      </Card>

      <Card className="stack">
        <h3>Payment history</h3>
        {payments.data.length ? (
          <div className="list">
            {payments.data.map((p) => {
              const who = [...new Set(p.payment_allocations.map((a) => a.students?.full_name.split(" ")[0]).filter(Boolean))].join(", ");
              return (
                <div key={p.id} className="li">
                  <div className="grow">
                    <b>{fmtDate(p.paid_on)}</b>
                    <div className="muted small">
                      {methodLabel(p.method)}
                      {who ? ` · ${who}` : ""}
                    </div>
                  </div>
                  <span className="mono">{formatInr(p.amount_inr)}</span>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="muted small">No payments recorded yet.</p>
        )}
      </Card>
    </>
  );
}

export default function PaymentsPage() {
  return (
    <Suspense fallback={<PaneSkeleton cards={0} />}>
      <Payments />
    </Suspense>
  );
}
