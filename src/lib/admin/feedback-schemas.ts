import { z } from "zod";
import { Constants } from "@/lib/supabase/database.types";
import { youtubeVideoId } from "@/lib/public/youtube";

export const LEAD_STATUSES = Constants.public.Enums.lead_status;
export type LeadStatus = (typeof LEAD_STATUSES)[number];

export const LEAD_STATUS_LABEL: Record<LeadStatus, string> = {
  new: "New",
  contacted: "Contacted",
  trial: "Trial booked",
  won: "Joined",
  lost: "Not joining",
};

export const leadStatusSchema = z.object({
  id: z.uuid(),
  status: z.enum(LEAD_STATUSES),
});

export const testimonialSchema = z.object({
  authorLabel: z
    .string()
    .trim()
    .min(2, { message: "Add who said it, like \"Priya M., parent of a guitar student\"." })
    .max(120, { message: "Use 120 characters or fewer." }),
  body: z.string().trim().min(10, { message: "Add the review text." }).max(2000, { message: "Use 2,000 characters or fewer." }),
  rating: z.coerce.number().int().min(1, { message: "Choose a rating." }).max(5),
  videoUrl: z
    .string()
    .trim()
    .refine((v) => v === "" || youtubeVideoId(v) !== null, { message: "Paste a YouTube link, or leave it empty." }),
  publish: z.enum(["on"]).optional(),
});

export const publishSchema = z.object({
  id: z.uuid(),
  publish: z.enum(["true", "false"]),
});

/**
 * A wa.me link for an Indian or international number typed by a visitor.
 * Ten-digit numbers are treated as Indian (+91). Returns null when the number can't be used.
 */
export function whatsappLink(phone: string | null): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, "");
  if (digits.length === 10) return `https://wa.me/91${digits}`;
  if (digits.length >= 11 && digits.length <= 15) return `https://wa.me/${digits}`;
  return null;
}
