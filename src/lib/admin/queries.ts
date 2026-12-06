import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { PaymentInstructions } from "./schedule";

export interface Option {
  value: string;
  label: string;
}

/** Instruments and courses that students can be enrolled in (music first). */
export async function programOptions(): Promise<Option[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("programs").select("id, name, category, is_active, sort_order").order("sort_order").order("name");
  return (data ?? [])
    .filter((p) => p.is_active)
    .sort((a, b) => Number(a.category !== "music") - Number(b.category !== "music"))
    .map((p) => ({ value: String(p.id), label: p.name }));
}

export async function teacherOptions(): Promise<Option[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("teachers").select("id, name").order("sort_order").order("name");
  return (data ?? []).map((t) => ({ value: t.id, label: t.name }));
}

export async function paymentInstructions(): Promise<PaymentInstructions> {
  const supabase = await createClient();
  const { data } = await supabase.from("school_settings").select("value").eq("key", "payment_instructions").maybeSingle();
  const v = data?.value;
  const obj = v && typeof v === "object" && !Array.isArray(v) ? v : {};
  const str = (k: string) => {
    const x = obj[k];
    return typeof x === "string" && x.trim() ? x : null;
  };
  return { upiId: str("upi_id"), payeeName: str("payee_name"), note: str("note") };
}

export async function lateCancelHours(): Promise<number> {
  const supabase = await createClient();
  const { data } = await supabase.from("school_settings").select("value").eq("key", "session_rules").maybeSingle();
  const v = data?.value;
  const hours = v && typeof v === "object" && !Array.isArray(v) ? v.late_cancel_hours : null;
  return typeof hours === "number" ? hours : 24;
}

/** Escapes a search term for a PostgREST ilike filter inside .or(). */
export function ilikeTerm(term: string): string {
  return `%${term.replace(/[%_\\]/g, (c) => `\\${c}`).replace(/[,()"]/g, " ")}%`;
}
