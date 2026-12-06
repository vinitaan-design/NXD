import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/site/legal-page";
import { getPublicSettings } from "@/lib/public/content";
import { SITE } from "@/lib/site";

export const metadata: Metadata = { title: "Terms of use", alternates: { canonical: "/terms" } };

export default async function TermsPage() {
  const { contact } = await getPublicSettings();
  const operator = [contact.legalName ?? SITE.name, contact.address].filter(Boolean).join(", ");
  return (
    <LegalPage title="Terms of use" updated="6 December 2026">
      <p>
        These terms apply when you use the {SITE.name} website and student portal, run by {operator} (&quot;NXD&quot;, &quot;we&quot;).
      </p>
      <h2>Who can sign up</h2>
      <p>The account holder must be 18 or older. A parent or guardian can add children as student profiles and is responsible for them.</p>
      <h2>How classes run</h2>
      <p>
        All classes are live and online on Google Meet. Your class link appears in the portal and is shared on WhatsApp. 1-on-1 classes take place
        in a fixed weekly slot agreed with NXD. Batch classes follow the published batch schedule.
      </p>
      <h2>Plans and payment</h2>
      <p>
        Plans are prepaid each month in Indian rupees. Prices are shown on the website and can change with 30 days&apos; notice. Until online card
        payment is available, you pay by UPI against the invoice in your portal, and NXD confirms the payment.
      </p>
      <h2>Rescheduling and missed classes</h2>
      <p>
        These rules are in the <Link href="/refunds">refund and cancellation policy</Link>.
      </p>
      <h2>Your conduct</h2>
      <p>
        Be respectful to teachers and other students. Do not record, share or resell class content or Meet links without NXD&apos;s written
        permission. NXD may suspend an account that breaks these terms.
      </p>
      <h2>Content</h2>
      <p>Lessons, videos and materials belong to NXD or its teachers. They are for your personal learning only.</p>
      <h2>Liability</h2>
      <p>
        NXD teaches in good faith but cannot guarantee exam results or a specific rate of progress. NXD is not responsible for missed classes caused
        by your internet connection or device.
      </p>
      <h2>Changes</h2>
      <p>NXD may update these terms. Significant changes are emailed to account holders at least 30 days in advance.</p>
      <h2>Governing law</h2>
      <p>These terms are governed by the laws of India. Courts in Kochi, Kerala have jurisdiction.</p>
    </LegalPage>
  );
}
