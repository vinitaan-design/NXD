import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { ActionForm, AInput } from "@/components/admin/action-form";
import { CopyButton } from "@/components/portal/copy-button";
import { PrintButton } from "@/components/portal/print-button";
import { Alert } from "@/components/ui/alert";
import { LinkButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { PaneSkeleton } from "@/components/ui/states";
import { requireStudent } from "@/lib/auth/dal";
import { INVOICE_STATUS_LABEL, INVOICE_STATUS_TONE } from "@/lib/admin/labels";
import { fmtDate, fmtMonth } from "@/lib/admin/time";
import { formatInr } from "@/lib/public/pricing";
import { reportPaid } from "@/lib/portal/actions";
import { getInvoice, getPaymentDetails } from "@/lib/portal/queries";
import { upiLink } from "@/lib/portal/rules";
import { getPublicSettings } from "@/lib/public/content";
import { whatsappLink } from "@/lib/whatsapp";

export const metadata: Metadata = { title: "Invoice" };

type Params = Promise<{ id: string }>;

async function Invoice({ params }: { params: Params }) {
  await requireStudent();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const [inv, pay, settings] = await Promise.all([getInvoice(id), getPaymentDetails(), getPublicSettings()]);
  if (!inv) notFound();
  const net = inv.amount - inv.discount;
  const open = inv.balance > 0;
  const upi = pay.upiId ? upiLink({ upiId: pay.upiId, payeeName: pay.payeeName, amount: inv.balance, note: inv.number ?? "NXD lessons" }) : null;
  const waText = `Hi NXD, I've paid ${formatInr(inv.balance)} for invoice ${inv.number ?? ""}${inv.studentName ? ` (${inv.studentName})` : ""}. Screenshot attached.`;
  const waHref = whatsappLink(settings.contact.whatsappNumber, waText) ?? settings.whatsappUrl;

  return (
    <>
      <div className="pane-hd">
        <div>
          <p className="small">
            <Link href="/portal/payments">← Payments</Link>
          </p>
          <h2>{open ? `Pay ${formatInr(inv.balance)}` : inv.status === "paid" ? "Receipt" : "Invoice"}</h2>
        </div>
        <Chip tone={INVOICE_STATUS_TONE[inv.status]}>{INVOICE_STATUS_LABEL[inv.status]}</Chip>
      </div>

      <Card className="stack">
        <dl className="kv">
          <dt>Invoice</dt>
          <dd className="mono">{inv.number ?? "—"}</dd>
          <dt>For</dt>
          <dd>
            {inv.studentName ?? "Lessons"}
            {inv.programName ? ` · ${inv.programName}` : ""}
            {inv.month ? ` · ${fmtMonth(inv.month)}` : ""}
          </dd>
          <dt>Issued</dt>
          <dd>{fmtDate(inv.createdAt)}</dd>
          {inv.dueOn ? (
            <>
              <dt>Due</dt>
              <dd>{fmtDate(inv.dueOn)}</dd>
            </>
          ) : null}
          <dt>Amount</dt>
          <dd className="mono">{formatInr(inv.amount)}</dd>
          {inv.discount > 0 ? (
            <>
              <dt>Discount</dt>
              <dd className="mono">−{formatInr(inv.discount)}</dd>
            </>
          ) : null}
          <dt>Paid</dt>
          <dd className="mono">{formatInr(Math.min(inv.paid, net))}</dd>
          <dt>
            <b>{open ? "To pay" : "Total"}</b>
          </dt>
          <dd className="mono">
            <b>{formatInr(open ? inv.balance : net)}</b>
          </dd>
        </dl>
        {inv.notes ? <p className="small muted">{inv.notes}</p> : null}
        {!open && inv.status === "paid" ? (
          <div>
            <PrintButton />
          </div>
        ) : null}
      </Card>

      {open ? (
        <Card className="stack">
          <h3>Pay by UPI</h3>
          {pay.upiId ? (
            <>
              <dl className="kv">
                <dt>UPI ID</dt>
                <dd>
                  <span className="mono">{pay.upiId}</span> <CopyButton text={pay.upiId} label="Copy UPI ID" />
                </dd>
                {pay.payeeName ? (
                  <>
                    <dt>Payee</dt>
                    <dd>{pay.payeeName}</dd>
                  </>
                ) : null}
                <dt>Amount</dt>
                <dd className="mono">{formatInr(inv.balance)}</dd>
                <dt>Note</dt>
                <dd className="mono">{inv.number}</dd>
              </dl>
              {upi ? (
                <div>
                  <a className="btn btn-primary" href={upi}>
                    Open a UPI app
                  </a>
                  <p className="muted small" style={{ marginTop: 6 }}>
                    Works on phones with GPay, PhonePe, Paytm or BHIM. On a computer, copy the UPI ID instead.
                  </p>
                </div>
              ) : null}
            </>
          ) : (
            <Alert tone="warn">NXD hasn&rsquo;t added its UPI details yet. Message us on WhatsApp and we&rsquo;ll share them.</Alert>
          )}
          <p className="small">{pay.note ?? "After paying, send the payment screenshot on WhatsApp."} Card payments and Autopay are coming later.</p>
          <div className="row">
            <LinkButton href={waHref} external variant="brand">
              Send screenshot on WhatsApp
            </LinkButton>
          </div>
          {inv.reportedPaidAt ? (
            <Alert tone="good">You told us this was paid on {fmtDate(inv.reportedPaidAt)}. NXD will mark it paid once it&rsquo;s checked.</Alert>
          ) : (
            <ActionForm action={reportPaid} submitLabel="I have paid" pendingLabel="Sending…">
              <input type="hidden" name="invoiceId" value={inv.id} />
              <AInput name="reference" label="UPI reference or UTR (optional)" maxLength={80} hint="The 12-digit number in your UPI app helps us find your payment quickly." />
            </ActionForm>
          )}
        </Card>
      ) : null}
    </>
  );
}

export default function InvoicePage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<PaneSkeleton cards={0} />}>
      <Invoice params={params} />
    </Suspense>
  );
}
