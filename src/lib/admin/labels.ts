import type { Tone } from "@/components/ui/chip";
import type { Database } from "@/lib/supabase/database.types";

export type SubscriptionStatus = Database["public"]["Enums"]["subscription_status"];

export const SUBSCRIPTION_STATUS_LABEL: Record<SubscriptionStatus, string> = {
  trialing: "On a trial",
  active: "Active",
  past_due: "Payment overdue",
  paused: "Paused",
  cancelled: "Cancelled",
  expired: "Ended",
};

export type InvoiceStatus = Database["public"]["Enums"]["invoice_status"];

export const INVOICE_STATUS_LABEL: Record<InvoiceStatus, string> = {
  draft: "Draft",
  open: "Due",
  paid: "Paid",
  partially_paid: "Part paid",
  void: "Void",
  uncollectible: "Written off",
};

export const INVOICE_STATUS_TONE: Record<InvoiceStatus, Tone> = {
  draft: "neutral",
  open: "warn",
  paid: "good",
  partially_paid: "warn",
  void: "neutral",
  uncollectible: "bad",
};
