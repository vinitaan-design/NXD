"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth/dal";
import { getSiteOrigin } from "@/lib/auth/origin";
import { createClient } from "@/lib/supabase/server";
import { whatsappLink } from "@/lib/whatsapp";

export type InviteState =
  | { status: "idle" }
  | { status: "error"; message: string }
  | { status: "success"; link: string; whatsapp: string | null; email: string | null; sentTo: string };

const inviteSchema = z.object({
  householdId: z.uuid(),
  familyName: z.string().trim().max(120),
  channel: z.enum(["whatsapp", "email"]),
  sentTo: z.string().trim().min(3).max(254),
});

const MESSAGES: Record<string, string> = {
  family_linked: "This family already has a portal login.",
  not_found: "That family no longer exists. Refresh the page.",
  forbidden: "Only admins can send invites. Sign in again.",
};

/** Makes a one-time portal invite link (14 days). Any older open link for the family stops working. */
export async function createPortalInvite(_prev: InviteState, formData: FormData): Promise<InviteState> {
  await requireAdmin();
  const parsed = inviteSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { status: "error", message: "Enter the WhatsApp number or email the link goes to." };
  const v = parsed.data;
  if (v.channel === "email" && !z.email().safeParse(v.sentTo).success) return { status: "error", message: "Enter a valid email address." };
  if (v.channel === "whatsapp" && !whatsappLink(v.sentTo)) return { status: "error", message: "Enter a WhatsApp number with country code." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_create_portal_invite", {
    p_household_id: v.householdId,
    p_channel: v.channel,
    p_sent_to: v.sentTo,
  });
  if (error || !data) return { status: "error", message: MESSAGES[error?.message ?? ""] ?? "Couldn't make the invite. Try again." };
  const link = `${await getSiteOrigin()}/invite/${data}`;
  const text = `Hi! Here is your link to the NXD student portal for ${v.familyName}: classes, Meet links, lessons and payments in one place. Open it, then sign in with Google or any email: ${link} (valid for 14 days) - Music Lessons by NXD`;
  revalidatePath(`/admin/students/family/${v.householdId}`);
  return {
    status: "success",
    link,
    sentTo: v.sentTo,
    whatsapp: v.channel === "whatsapp" ? whatsappLink(v.sentTo, text) : null,
    email:
      v.channel === "email"
        ? `mailto:${encodeURIComponent(v.sentTo)}?subject=${encodeURIComponent("Your NXD student portal link")}&body=${encodeURIComponent(text)}`
        : null,
  };
}
