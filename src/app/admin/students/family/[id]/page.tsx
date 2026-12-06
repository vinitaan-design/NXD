import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { ErrorState, PaneSkeleton } from "@/components/ui/states";
import { ActionForm, AInput, ATextArea } from "@/components/admin/action-form";
import { InviteForm } from "@/components/admin/invite-form";
import { PaymentForm, type PayableFamily } from "@/components/admin/payment-form";
import { requireAdmin } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { updateHousehold } from "@/lib/admin/students-actions";
import { PAYMENT_METHOD_LABEL, STUDENT_STATUS_LABEL, STUDENT_STATUS_TONE, type ManualPaymentMethod } from "@/lib/admin/core-schemas";
import { invoiceBalance } from "@/lib/admin/billing";
import { INVOICE_STATUS_LABEL, INVOICE_STATUS_TONE } from "@/lib/admin/labels";
import { fmtDate, fmtMonth, istDate } from "@/lib/admin/time";
import { formatInr } from "@/lib/public/pricing";

export const metadata: Metadata = { title: "Family" };

type Params = Promise<{ id: string }>;

async function FamilyDetail({ params }: { params: Params }) {
  await requireAdmin();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const supabase = await createClient();
  const [family, members, invoices, payments, invites] = await Promise.all([
    supabase.from("households").select("id, name, notes, account_id, created_at").eq("id", id).maybeSingle(),
    supabase
      .from("students")
      .select("id, full_name, status, program_id, contact_phone, contact_email, guardian_name, programs(name), subscriptions(status, plans(name))")
      .eq("household_id", id)
      .order("full_name"),
    supabase
      .from("invoices")
      .select("id, number, month, amount_inr, discount_inr, status, student_id, students(full_name), payment_allocations(amount_inr)")
      .eq("household_id", id)
      .order("month", { ascending: false })
      .limit(36),
    supabase
      .from("payments")
      .select("id, paid_on, amount_inr, method, status, bank_ref, needs_review, description, payment_allocations(amount_inr, is_estimated, students(full_name), programs(name))")
      .eq("household_id", id)
      .order("paid_on", { ascending: false })
      .limit(24),
    supabase
      .from("portal_invites")
      .select("id, channel, sent_to, created_at, expires_at, claimed_at, revoked_at")
      .eq("household_id", id)
      .order("created_at", { ascending: false })
      .limit(3),
  ]);
  if (family.error || members.error) return <ErrorState title="This family didn't load">Refresh the page to try again.</ErrorState>;
  if (!family.data) notFound();
  const f = family.data;

  const openInvoices = (invoices.data ?? [])
    .filter((i) => i.status === "open" || i.status === "partially_paid")
    .map((i) => ({ ...i, balance: invoiceBalance(i.amount_inr, i.discount_inr, i.payment_allocations.reduce((s, a) => s + a.amount_inr, 0)) }));
  const outstanding = openInvoices.reduce((s, i) => s + i.balance, 0);
  const payable: PayableFamily = {
    id: f.id,
    name: f.name,
    students: members.data.map((m) => ({
      id: m.id,
      name: m.full_name,
      programId: m.program_id,
      invoices: openInvoices
        .filter((i) => i.student_id === m.id)
        .map((i) => ({ id: i.id, number: i.number, balance: i.balance, label: `${i.number ?? "Invoice"} · ${i.month ? fmtMonth(i.month) : ""}` })),
    })),
  };

  return (
    <>
      <div className="pane-hd">
        <div>
          <div className="eyebrow">
            <Link href="/admin/students">Students</Link> / Family
          </div>
          <h2 style={{ marginTop: 4 }}>{f.name}</h2>
          <div className="row small" style={{ marginTop: 6, gap: 6 }}>
            {f.account_id ? <Chip tone="good">Portal login linked</Chip> : <Chip>No portal login yet</Chip>}
            <Chip>
              {members.data.length} student{members.data.length === 1 ? "" : "s"}
            </Chip>
            {outstanding > 0 ? <Chip tone="warn">{formatInr(outstanding)} due</Chip> : null}
          </div>
        </div>
      </div>

      <Card className="stack">
        <h3>Students</h3>
        {members.data.length ? (
          <div className="list">
            {members.data.map((m) => {
              const plan = m.subscriptions.find((x) => ["trialing", "active", "past_due", "paused"].includes(x.status));
              return (
                <div key={m.id} className="li">
                  <div className="grow">
                    <Link href={`/admin/students/${m.id}`}>
                      <b>{m.full_name}</b>
                    </Link>
                    <div className="row small" style={{ gap: 6 }}>
                      <Chip tone={STUDENT_STATUS_TONE[m.status]}>{STUDENT_STATUS_LABEL[m.status]}</Chip>
                      {m.programs ? <span className="muted">{m.programs.name}</span> : null}
                      {plan?.plans ? <Chip tone="brand">{plan.plans.name}</Chip> : null}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="muted small">No students in this family. Move a student here from their Details form.</p>
        )}
      </Card>

      {!f.account_id ? (
        <Card className="stack">
          <h3>Invite to the student portal</h3>
          <p className="muted small">
            Send the parent a one-time link. They open it, sign in with Google or any email, and see this family&rsquo;s classes, Meet links and
            invoices.
          </p>
          {(invites.data ?? [])
            .filter((i) => !i.claimed_at && !i.revoked_at && new Date(i.expires_at) > new Date())
            .slice(0, 1)
            .map((i) => (
              <p key={i.id} className="small">
                Last link went to {i.sent_to} on {fmtDate(i.created_at)} and works until {fmtDate(i.expires_at)}.
              </p>
            ))}
          <InviteForm
            householdId={f.id}
            familyName={f.name}
            phone={members.data.find((m) => m.contact_phone)?.contact_phone ?? null}
            email={members.data.find((m) => m.contact_email)?.contact_email ?? null}
          />
        </Card>
      ) : null}

      <Card className="stack">
        <h3>Record a payment from this family</h3>
        <p className="muted small">One UPI or bank payment can cover several students and months. Split it so each student&rsquo;s invoice is marked paid.</p>
        <PaymentForm families={[payable]} today={istDate(new Date())} fixedFamilyId={f.id} />
      </Card>

      <Card className="stack">
        <h3>Invoices</h3>
        {invoices.data?.length ? (
          <div className="tbl">
            <table>
              <thead>
                <tr>
                  <th scope="col">Invoice</th>
                  <th scope="col">Student</th>
                  <th scope="col">Month</th>
                  <th scope="col" className="num">
                    Amount
                  </th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {invoices.data.map((i) => (
                  <tr key={i.id}>
                    <td className="mono small">{i.number}</td>
                    <td>{i.students?.full_name ?? "—"}</td>
                    <td>{i.month ? fmtMonth(i.month) : "—"}</td>
                    <td className="num mono">{formatInr(i.amount_inr - i.discount_inr)}</td>
                    <td>
                      <Chip tone={INVOICE_STATUS_TONE[i.status]}>{INVOICE_STATUS_LABEL[i.status]}</Chip>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="muted small">No invoices yet. Create them from a student page, or for everyone on Payments.</p>
        )}
      </Card>

      <Card className="stack">
        <h3>Payments</h3>
        {payments.data?.length ? (
          <div className="list">
            {payments.data.map((p) => (
              <div key={p.id} className="li">
                <div className="grow">
                  <b className="small">{fmtDate(p.paid_on)}</b>{" "}
                  <span className="muted small">
                    · {PAYMENT_METHOD_LABEL[p.method as ManualPaymentMethod] ?? p.method}
                    {p.bank_ref ? ` · ${p.bank_ref}` : ""}
                  </span>
                  <div className="small muted">
                    {p.payment_allocations
                      .map((a) => `${a.students?.full_name ?? "?"}${a.programs ? ` (${a.programs.name})` : ""} ${formatInr(a.amount_inr)}${a.is_estimated ? "*" : ""}`)
                      .join(" · ") || "Not split yet"}
                  </div>
                </div>
                <span className="mono">{formatInr(p.amount_inr)}</span>
                {p.needs_review ? <Chip tone="warn">Check split</Chip> : null}
              </div>
            ))}
          </div>
        ) : (
          <p className="muted small">No payments on record.</p>
        )}
        <p className="muted small">* split guessed during the import from the bank sheet.</p>
      </Card>

      <Card className="stack">
        <h3>Family details</h3>
        <ActionForm action={updateHousehold} submitLabel="Save family">
          <input type="hidden" name="id" value={f.id} />
          <AInput name="name" label="Family name" defaultValue={f.name} required />
          <ATextArea name="notes" label="Notes (admins only)" defaultValue={f.notes ?? ""} rows={3} />
        </ActionForm>
      </Card>
    </>
  );
}

export default function FamilyPage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<PaneSkeleton cards={2} />}>
      <FamilyDetail params={params} />
    </Suspense>
  );
}
