"use client";

import { useTransition } from "react";
import { buttonClass } from "@/components/ui/button";
import { logClassReminder } from "@/lib/admin/schedule-actions";
import { logInvoiceReminder } from "@/lib/admin/payments-actions";

type Target = { kind: "class"; classId: string; studentId: string } | { kind: "invoice"; invoiceId: string };

interface WaReminderProps {
  href: string | null;
  target: Target;
  /** Who it goes to, for screen readers. */
  to: string;
  label?: string;
}

/**
 * Opens WhatsApp with a pre-filled reminder in a new tab and notes that it
 * was sent. Shows a disabled button when there's no usable phone number.
 */
export function WaReminder({ href, target, to, label = "Send reminder" }: WaReminderProps) {
  const [, startTransition] = useTransition();
  if (!href) {
    return (
      <button type="button" className={buttonClass({ size: "sm" })} disabled title="Add a WhatsApp number on the student page first">
        No WhatsApp number
      </button>
    );
  }
  const log = () =>
    startTransition(async () => {
      if (target.kind === "class") await logClassReminder(target.classId, target.studentId);
      else await logInvoiceReminder(target.invoiceId);
    });
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={buttonClass({ size: "sm", variant: "brand" })} onClick={log}>
      {label}
      <span className="sr-only"> to {to} on WhatsApp (opens in a new tab)</span>
    </a>
  );
}
