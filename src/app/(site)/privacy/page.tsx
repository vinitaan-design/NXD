import type { Metadata } from "next";
import { LegalPage } from "@/components/site/legal-page";
import { getPublicSettings } from "@/lib/public/content";

export const metadata: Metadata = { title: "Privacy policy", alternates: { canonical: "/privacy" } };

export default async function PrivacyPage() {
  const { contact, whatsappUrl } = await getPublicSettings();
  return (
    <LegalPage title="Privacy policy" updated="6 December 2026">
      <p>
        NXD collects only what it needs to teach, schedule and bill you. This policy follows India&apos;s Digital Personal Data Protection Act,
        2023.
      </p>
      <h2>What we collect</h2>
      <ul>
        <li>Account holder: name, email, phone or WhatsApp number, time zone.</li>
        <li>Each student: name, age band, instrument, level, goals, class attendance, teacher notes and progress.</li>
        <li>Payments: invoices, amounts, payment method and reference. NXD does not store card or UPI PINs.</li>
        <li>Trial and contact forms: the name, number, email and message you send us.</li>
        <li>Website use: pages viewed and buttons tapped, only if you accept analytics cookies.</li>
      </ul>
      <h2>Why we use it</h2>
      <p>We use it to run your classes, send class links and reminders, bill you and issue receipts, reply to your messages, and improve the school.</p>
      <h2>Who we share it with</h2>
      <p>
        We share it only with the service providers that run the school: Google (Meet, Calendar, email), Supabase (our database, hosted in
        Mumbai), WhatsApp, and our payment provider once card payments go live. Videos on this website are played through YouTube in
        privacy-enhanced mode, which loads only when you press play. We never sell personal data.
      </p>
      <h2>Children</h2>
      <p>
        A parent or guardian gives consent for each child. Class recordings and student showcase videos are used only when the guardian turns on
        that consent, and the guardian can turn it off at any time. Showcase content is then taken down.
      </p>
      <h2>How long we keep it</h2>
      <p>
        We keep it while your account is active. If you ask us to delete your account, personal data is removed within 30 days. Invoices are kept
        for as long as tax law requires.
      </p>
      <h2>Your rights</h2>
      <p>
        You can see, correct or delete your data, and withdraw consent, from your portal or by{" "}
        {contact.email ? (
          <>
            writing to <a href={`mailto:${contact.email}`}>{contact.email}</a>
          </>
        ) : (
          <a href={whatsappUrl} target="_blank" rel="noopener noreferrer">
            messaging us on WhatsApp
          </a>
        )}
        . The same contact handles complaints about how we use your data.
      </p>
      <h2>Security</h2>
      <p>
        Access to your data is limited to you and NXD admins. All traffic is encrypted. We will tell you and the Data Protection Board if a breach
        affects your data.
      </p>
    </LegalPage>
  );
}
