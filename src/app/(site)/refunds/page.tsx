import type { Metadata } from "next";
import { LegalPage } from "@/components/site/legal-page";

export const metadata: Metadata = { title: "Refund and cancellation policy", alternates: { canonical: "/refunds" } };

const RULES = [
  ["You cancel your plan", "No further invoices. Classes continue to the end of the paid month. No refund for the current month."],
  ["You pause your plan", "One month at a time. Your weekly slot is held if NXD can keep it."],
  ["NXD cancels a class", "The class is credited back or rescheduled."],
  ["You reschedule with 24+ hours' notice", "Allowed within your plan's monthly limit (1 class on 4-class plans, 2 on 8-class plans). Batch classes can't be rescheduled."],
  ["You cancel with less than 24 hours' notice", "The class counts as used."],
  ["You miss a class without notice", "The class counts as used."],
  ["Unused classes at month end", "They expire and do not carry over."],
  ["The teacher doesn't join", "Tell NXD on WhatsApp. The class is credited back."],
  ["NXD can't find a weekly slot for you within 7 days of payment", "Full refund."],
  ["Free trial class", "Free. Nothing to cancel."],
] as const;

export default function RefundsPage() {
  return (
    <LegalPage title="Refund and cancellation policy" updated="6 December 2026">
      <p>Plans are prepaid monthly. You can cancel at any time and keep your classes until the end of the month you paid for.</p>
      <div className="tbl">
        <table>
          <caption className="sr-only">What happens in each situation</caption>
          <thead>
            <tr>
              <th scope="col">Situation</th>
              <th scope="col">What happens</th>
            </tr>
          </thead>
          <tbody>
            {RULES.map(([situation, outcome]) => (
              <tr key={situation}>
                <th scope="row">{situation}</th>
                <td>{outcome}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h2>How refunds are paid</h2>
      <p>Refunds go back to the original payment method within 7 working days of approval.</p>
      <h2>Store purchases</h2>
      <p>Digital products can&apos;t be refunded once downloaded, unless the file is faulty.</p>
    </LegalPage>
  );
}
