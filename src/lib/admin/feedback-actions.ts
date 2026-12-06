"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { requireAdmin } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { fieldErrorsFrom, formValues, type FormState } from "@/lib/auth/schemas";
import { PUBLIC_TAGS } from "@/lib/public/content";
import { LEAD_STATUS_LABEL, leadStatusSchema, publishSchema, testimonialSchema } from "./feedback-schemas";

const PATH = "/admin/feedback";

export async function updateLeadStatus(_prev: FormState, formData: FormData): Promise<FormState> {
  const viewer = await requireAdmin();
  const parsed = leadStatusSchema.safeParse(formValues(formData));
  if (!parsed.success) return { status: "error", message: "Choose a valid status." };
  const { id, status } = parsed.data;
  const supabase = await createClient();
  const patch = status === "won" ? { status, converted_at: new Date().toISOString() } : { status };
  const { data, error } = await supabase.from("leads").update(patch).eq("id", id).select("id");
  if (error || !data.length) return { status: "error", message: "Couldn't save. Refresh and try again." };
  await supabase.from("audit_log").insert({ actor_id: viewer.userId, action: "lead_status", entity: "leads", entity_id: id, after: { status } });
  revalidatePath(PATH);
  return { status: "success", message: `Marked as ${LEAD_STATUS_LABEL[status].toLowerCase()}.` };
}

export async function addTestimonial(_prev: FormState, formData: FormData): Promise<FormState> {
  const viewer = await requireAdmin();
  const raw = formValues(formData);
  const parsed = testimonialSchema.safeParse(raw);
  if (!parsed.success) {
    return { status: "error", message: "Check the highlighted fields.", fieldErrors: fieldErrorsFrom(parsed.error), values: raw };
  }
  const v = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("testimonials")
    .insert({ author_label: v.authorLabel, body: v.body, rating: v.rating, video_url: v.videoUrl || null, is_published: v.publish === "on" })
    .select("id")
    .single();
  if (error) return { status: "error", message: "Couldn't save the review. Try again.", values: raw };
  await supabase.from("audit_log").insert({ actor_id: viewer.userId, action: "testimonial_add", entity: "testimonials", entity_id: data.id });
  revalidateTag(PUBLIC_TAGS.testimonials, "max");
  revalidatePath(PATH);
  return { status: "success", message: v.publish === "on" ? "Review added and published on the website." : "Review saved as hidden." };
}

export async function setTestimonialPublished(_prev: FormState, formData: FormData): Promise<FormState> {
  const viewer = await requireAdmin();
  const parsed = publishSchema.safeParse(formValues(formData));
  if (!parsed.success) return { status: "error", message: "Something went wrong. Refresh and try again." };
  const publish = parsed.data.publish === "true";
  const supabase = await createClient();
  const { data, error } = await supabase.from("testimonials").update({ is_published: publish }).eq("id", parsed.data.id).select("id");
  if (error || !data.length) return { status: "error", message: "Couldn't update. Refresh and try again." };
  await supabase
    .from("audit_log")
    .insert({ actor_id: viewer.userId, action: publish ? "testimonial_publish" : "testimonial_hide", entity: "testimonials", entity_id: parsed.data.id });
  revalidateTag(PUBLIC_TAGS.testimonials, "max");
  revalidatePath(PATH);
  return { status: "success", message: publish ? "Published." : "Hidden from the website." };
}
