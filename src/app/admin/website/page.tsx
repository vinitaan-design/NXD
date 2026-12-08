import type { Metadata } from "next";
import Image from "next/image";
import { Suspense } from "react";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { LinkButton } from "@/components/ui/button";
import { EmptyState, ErrorState, PaneSkeleton } from "@/components/ui/states";
import { ACheck, ActionForm, AInput, ATextArea } from "@/components/admin/action-form";
import { ImageUpload } from "@/components/admin/image-upload";
import { requireAdmin } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { mergeHomeCopy } from "@/lib/public/copy";
import { mediaUrl } from "@/lib/public/content";
import { parsePublicSettings, PUBLIC_SETTING_KEYS } from "@/lib/public/settings";
import { youtubeVideoId } from "@/lib/public/youtube";
import { instagramPostUrl, instrumentsText, MAX_INSTAGRAM_POSTS, PROOF_ROWS, type OrderKind } from "@/lib/admin/website";
import {
  addInstagramPost,
  addPhoto,
  deletePhoto,
  deleteSlot,
  moveItem,
  saveContactLinks,
  saveHomeText,
  saveShowcaseItem,
  saveTeacher,
  setSlotVisible,
  updatePhoto,
} from "@/lib/admin/website-actions";

export const metadata: Metadata = { title: "Website content" };

const SECTIONS = [
  { id: "home-text", label: "Home page text" },
  { id: "contact", label: "Contact & links" },
  { id: "team", label: "Team" },
  { id: "showcase", label: "Student showcase" },
  { id: "instagram", label: "Instagram posts" },
  { id: "photos", label: "Photos" },
] as const;

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function str(value: unknown): string {
  return typeof value === "string" ? value : "";
}

/** Up and down buttons for one row of an ordered list. */
function MoveButtons({ kind, id, label, first, last }: { kind: OrderKind; id: string; label: string; first: boolean; last: boolean }) {
  return (
    <div className="row" style={{ gap: 4 }}>
      {first ? null : (
        <ActionForm action={moveItem} submitLabel={<span aria-hidden="true">↑</span>} pendingLabel="…" size="sm" variant="ghost" inline>
          <input type="hidden" name="kind" value={kind} />
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="direction" value="up" />
          <span className="sr-only">Move {label} up</span>
        </ActionForm>
      )}
      {last ? null : (
        <ActionForm action={moveItem} submitLabel={<span aria-hidden="true">↓</span>} pendingLabel="…" size="sm" variant="ghost" inline>
          <input type="hidden" name="kind" value={kind} />
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="direction" value="down" />
          <span className="sr-only">Move {label} down</span>
        </ActionForm>
      )}
    </div>
  );
}

/** Delete behind a second click, so nothing goes by accident. */
function ConfirmDelete({ action, id, what }: { action: typeof deleteSlot; id: string; what: string }) {
  return (
    <details className="disclose">
      <summary>Delete</summary>
      <ActionForm action={action} submitLabel={`Yes, delete ${what}`} pendingLabel="Deleting…" variant="danger" size="sm">
        <input type="hidden" name="id" value={id} />
        <p className="small muted">This can&apos;t be undone.</p>
      </ActionForm>
    </details>
  );
}

// ---------------------------------------------------------------------------
// Home page text
// ---------------------------------------------------------------------------
async function HomeText() {
  await requireAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase.from("site_content").select("value").eq("key", "home").maybeSingle();
  if (error) return <ErrorState title="The home page text didn't load">Refresh the page to try again.</ErrorState>;
  const copy = mergeHomeCopy(data?.value ?? {});
  return (
    <ActionForm action={saveHomeText} submitLabel="Save home page text">
      <AInput
        name="announcement"
        label="Banner at the top of the website"
        defaultValue={copy.announcement ?? ""}
        hint="For news like 'New batch starts 5 January'. Leave empty to hide the banner."
      />
      <AInput name="heroEyebrow" label="Small line above the headline" defaultValue={copy.heroEyebrow} required />
      <AInput name="heroTitle" label="Headline" defaultValue={copy.heroTitle} required />
      <ATextArea name="heroSubtitle" label="Intro text under the headline" defaultValue={copy.heroSubtitle} rows={4} required />
      <fieldset className="stack" style={{ border: "1px solid var(--line)", borderRadius: 8, padding: 12, margin: 0 }}>
        <legend className="small" style={{ fontWeight: 600, padding: "0 4px" }}>
          Highlights under the buttons
        </legend>
        <p className="small muted">Like “4” + “certified teachers”. Leave a row empty to hide it.</p>
        {Array.from({ length: PROOF_ROWS }, (_, i) => (
          <div className="fgrid" key={i}>
            <AInput name={`proof${i + 1}Value`} label={`Highlight ${i + 1}: number or short fact`} defaultValue={copy.proof[i]?.value ?? ""} />
            <AInput name={`proof${i + 1}Label`} label={`Highlight ${i + 1}: words after it`} defaultValue={copy.proof[i]?.label ?? ""} />
          </div>
        ))}
      </fieldset>
    </ActionForm>
  );
}

// ---------------------------------------------------------------------------
// Contact details and links
// ---------------------------------------------------------------------------
async function ContactLinks() {
  await requireAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase.from("school_settings").select("key, value").in("key", [...PUBLIC_SETTING_KEYS]);
  if (error) return <ErrorState title="Contact details didn't load">Refresh the page to try again.</ErrorState>;
  const s = parsePublicSettings(data);
  const prefill = str(asRecord(data.find((r) => r.key === "whatsapp")?.value).prefill);
  const channel = str(asRecord(data.find((r) => r.key === "social")?.value).youtube_channel_id);
  return (
    <ActionForm action={saveContactLinks} submitLabel="Save contact details">
      <div className="fgrid">
        <AInput name="whatsappLink" type="url" label="WhatsApp chat link" defaultValue={s.whatsappUrl} required hint="Used by every 'Chat on WhatsApp' button." />
        <AInput name="whatsappNumber" label="WhatsApp number shown on the site" defaultValue={s.contact.whatsappNumber ?? ""} placeholder="+91 98765 43210" />
      </div>
      <AInput name="whatsappPrefill" label="First message typed for visitors" defaultValue={prefill} hint="Visitors see this ready to send when they open WhatsApp." />
      <AInput
        name="whatsappGroupLink"
        type="url"
        label="WhatsApp group invite link"
        defaultValue={s.whatsappGroupUrl ?? ""}
        hint="For the free NXD Tribe group (WhatsApp group > Invite via link > Copy link). Empty = visitors message you instead."
      />
      <div className="fgrid">
        <AInput name="email" type="email" label="Email" defaultValue={s.contact.email ?? ""} />
        <AInput name="hours" label="Opening hours" defaultValue={s.contact.hours ?? ""} placeholder="Mon–Sat, 10 am – 8 pm" />
      </div>
      <ATextArea name="address" label="Address" defaultValue={s.contact.address ?? ""} rows={2} />
      <div className="fgrid">
        <AInput name="instagramUrl" type="url" label="Instagram profile link" defaultValue={s.instagramUrl ?? ""} />
        <AInput
          name="youtubeChannel"
          label="YouTube channel link"
          defaultValue={channel ? `https://www.youtube.com/channel/${channel}` : ""}
          hint="The website shows the latest videos from this channel automatically."
        />
      </div>
    </ActionForm>
  );
}

// ---------------------------------------------------------------------------
// Team
// ---------------------------------------------------------------------------
interface TeacherRow {
  id: string;
  name: string;
  bio: string | null;
  instruments: string[];
  intro_video_url: string | null;
  is_public: boolean;
  photo: { external_url: string | null; storage_path: string | null; alt_text: string | null } | null;
}

function TeacherForm({ teacher }: { teacher?: TeacherRow }) {
  const photoUrl = teacher ? mediaUrl(teacher.photo) : null;
  return (
    <ActionForm action={saveTeacher} submitLabel={teacher ? "Save teacher" : "Add teacher"} resetOnSuccess={!teacher}>
      <input type="hidden" name="id" value={teacher?.id ?? ""} />
      <div className="fgrid">
        <AInput name="name" label="Name" defaultValue={teacher?.name ?? ""} required />
        <AInput name="instruments" label="Teaches" defaultValue={instrumentsText(teacher?.instruments ?? [])} placeholder="Guitar, Piano, Vocals" hint="Separate with commas." />
      </div>
      <ATextArea name="bio" label="About this teacher" defaultValue={teacher?.bio ?? ""} rows={5} />
      <ImageUpload name="photoPath" label={teacher ? "Change photo" : "Photo"} folder="team" currentUrl={photoUrl} hint="A square photo of the face works best. JPG, PNG or WebP, up to 5 MB." />
      <AInput name="photoAlt" label="Describe the photo" defaultValue={teacher?.photo?.alt_text ?? ""} placeholder={`Portrait of ${teacher?.name ?? "the teacher"}`} hint="Read out to visitors who can't see images." />
      <AInput name="introVideoUrl" type="url" label="Intro video on YouTube" defaultValue={teacher?.intro_video_url ?? ""} />
      <ACheck name="isPublic" label="Show on the website" defaultChecked={teacher ? teacher.is_public : true} />
    </ActionForm>
  );
}

async function Team() {
  await requireAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("teachers")
    .select("id, name, bio, instruments, intro_video_url, is_public, photo:media!teachers_photo_media_id_fkey(external_url, storage_path, alt_text)")
    .order("sort_order")
    .order("created_at");
  if (error) return <ErrorState title="The team didn't load">Refresh the page to try again.</ErrorState>;
  return (
    <>
      {data.length ? (
        <div className="list">
          {data.map((t, i) => {
            const photo = mediaUrl(t.photo);
            return (
              <div key={t.id} className="li" style={{ alignItems: "flex-start" }}>
                {photo ? <Image src={photo} alt="" width={72} height={72} className="thumb" /> : <span className="thumb" aria-hidden="true" />}
                <div className="grow stack" style={{ gap: 6 }}>
                  <div className="row" style={{ gap: 8 }}>
                    <b>{t.name}</b>
                    {t.is_public ? <Chip tone="good">On website</Chip> : <Chip tone="warn">Hidden</Chip>}
                    {photo ? null : <Chip tone="accent">No photo</Chip>}
                  </div>
                  <span className="small muted">{instrumentsText(t.instruments) || "No instruments listed"}</span>
                  <details className="disclose">
                    <summary>Edit {t.name}</summary>
                    <TeacherForm teacher={t} />
                  </details>
                </div>
                <MoveButtons kind="teachers" id={t.id} label={t.name} first={i === 0} last={i === data.length - 1} />
              </div>
            );
          })}
        </div>
      ) : (
        <EmptyState title="No teachers yet">
          <p>Add your teachers below. They show on the home page and the team page.</p>
        </EmptyState>
      )}
      <details className="disclose">
        <summary>Add a teacher</summary>
        <TeacherForm />
      </details>
    </>
  );
}

// ---------------------------------------------------------------------------
// Student showcase
// ---------------------------------------------------------------------------
function ShowcaseForm({ item }: { item?: { id: string; title: string; subtitle: string; videoUrl: string } }) {
  return (
    <ActionForm action={saveShowcaseItem} submitLabel={item ? "Save video" : "Add to showcase"} resetOnSuccess={!item}>
      <input type="hidden" name="id" value={item?.id ?? ""} />
      <AInput name="videoUrl" type="url" label="YouTube video link" defaultValue={item?.videoUrl ?? ""} required placeholder="https://youtu.be/…" />
      <div className="fgrid">
        <AInput name="title" label="Title" defaultValue={item?.title ?? ""} required placeholder="Isha plays Perfect" />
        <AInput name="subtitle" label="Small line under it" defaultValue={item?.subtitle ?? ""} placeholder="Grade 2 guitar, age 9" />
      </div>
      <ACheck name="consent" label="The student (or parent, for children) agreed to show this video on the website" defaultChecked={Boolean(item)} />
    </ActionForm>
  );
}

async function Showcase() {
  await requireAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase.from("content_slots").select("id, data, is_visible").eq("slot_key", "showcase").order("sort_order").order("id");
  if (error) return <ErrorState title="The showcase didn't load">Refresh the page to try again.</ErrorState>;
  const items = data.map((row) => {
    const d = asRecord(row.data);
    return { id: row.id, visible: row.is_visible, title: str(d.title) || "Untitled", subtitle: str(d.subtitle), videoUrl: str(d.video_url) };
  });
  return (
    <>
      {items.length ? (
        <div className="list">
          {items.map((item, i) => {
            const videoId = youtubeVideoId(item.videoUrl);
            return (
              <div key={item.id} className="li" style={{ alignItems: "flex-start" }}>
                {videoId ? (
                  <Image src={`https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`} alt="" width={128} height={72} className="thumb" style={{ width: 128 }} />
                ) : (
                  <span className="thumb" aria-hidden="true" />
                )}
                <div className="grow stack" style={{ gap: 6 }}>
                  <div className="row" style={{ gap: 8 }}>
                    <b>{item.title}</b>
                    {item.visible ? <Chip tone="good">On website</Chip> : <Chip tone="warn">Hidden</Chip>}
                    {videoId ? null : <Chip tone="bad">Link not working</Chip>}
                  </div>
                  {item.subtitle ? <span className="small muted">{item.subtitle}</span> : null}
                  <details className="disclose">
                    <summary>Edit</summary>
                    <ShowcaseForm item={item} />
                  </details>
                  <ConfirmDelete action={deleteSlot} id={item.id} what="this video" />
                </div>
                <div className="stack" style={{ gap: 6, alignItems: "flex-end" }}>
                  <ActionForm action={setSlotVisible} submitLabel={item.visible ? "Hide" : "Show"} size="sm" variant={item.visible ? "default" : "brand"} inline>
                    <input type="hidden" name="id" value={item.id} />
                    <input type="hidden" name="visible" value={item.visible ? "false" : "true"} />
                  </ActionForm>
                  <MoveButtons kind="showcase" id={item.id} label={item.title} first={i === 0} last={i === items.length - 1} />
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <EmptyState title="No student videos yet">
          <p>Add a YouTube link of a student performance. The first four show on the home page.</p>
        </EmptyState>
      )}
      <details className="disclose">
        <summary>Add a student video</summary>
        <ShowcaseForm />
      </details>
    </>
  );
}

// ---------------------------------------------------------------------------
// Instagram posts
// ---------------------------------------------------------------------------
async function Instagram() {
  await requireAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase.from("content_slots").select("id, data").eq("slot_key", "instagram").order("sort_order").order("id");
  if (error) return <ErrorState title="Instagram posts didn't load">Refresh the page to try again.</ErrorState>;
  const posts = data.map((row) => ({ id: row.id, code: str(asRecord(row.data).code) })).filter((p) => p.code);
  return (
    <>
      {posts.length ? (
        <div className="list">
          {posts.map((post, i) => (
            <div key={post.id} className="li">
              <div className="grow row" style={{ gap: 8 }}>
                <b>Post {i + 1}</b>
                {i < 3 ? <Chip tone="good">On home page</Chip> : <Chip>Next in line</Chip>}
                <a href={instagramPostUrl(post.code)} target="_blank" rel="noopener noreferrer" className="small">
                  Open on Instagram<span className="sr-only"> (opens in a new tab)</span>
                </a>
              </div>
              <MoveButtons kind="instagram" id={post.id} label={`post ${i + 1}`} first={i === 0} last={i === posts.length - 1} />
              <ConfirmDelete action={deleteSlot} id={post.id} what="this post" />
            </div>
          ))}
        </div>
      ) : (
        <EmptyState title="No Instagram posts picked yet">
          <p>Paste links to your best posts or reels. Until then, the home page shows a “Follow us” card.</p>
        </EmptyState>
      )}
      {posts.length < MAX_INSTAGRAM_POSTS ? (
        <ActionForm action={addInstagramPost} submitLabel="Add post" resetOnSuccess>
          <AInput name="url" type="url" label="Instagram post or reel link" placeholder="https://www.instagram.com/p/…" required hint="On Instagram, open the post, tap ··· and choose Copy link." />
        </ActionForm>
      ) : (
        <p className="small muted">You have {MAX_INSTAGRAM_POSTS} posts, the most the website shows. Delete one to add another.</p>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// Photos
// ---------------------------------------------------------------------------
async function Photos() {
  await requireAdmin();
  const supabase = await createClient();
  const [media, teachers, reviews, posts] = await Promise.all([
    supabase.from("media").select("id, storage_path, external_url, alt_text, created_at").eq("kind", "image").order("created_at", { ascending: false }).limit(200),
    supabase.from("teachers").select("name, photo_media_id").not("photo_media_id", "is", null),
    supabase.from("testimonials").select("author_label, photo_media_id").not("photo_media_id", "is", null),
    supabase.from("posts").select("title, cover_media_id").not("cover_media_id", "is", null),
  ]);
  if (media.error || teachers.error || reviews.error || posts.error) {
    return <ErrorState title="Photos didn't load">Refresh the page to try again.</ErrorState>;
  }
  const usedBy = new Map<string, string[]>();
  const addUse = (id: string | null, label: string) => {
    if (!id) return;
    usedBy.set(id, [...(usedBy.get(id) ?? []), label]);
  };
  for (const t of teachers.data) addUse(t.photo_media_id, `Team: ${t.name}`);
  for (const r of reviews.data) addUse(r.photo_media_id, `Review: ${r.author_label}`);
  for (const p of posts.data) addUse(p.cover_media_id, `Blog: ${p.title}`);

  return (
    <>
      {media.data.length ? (
        <div className="photo-grid">
          {media.data.map((m) => {
            const url = mediaUrl(m);
            const uses = usedBy.get(m.id) ?? [];
            return (
              <figure key={m.id} className="card stack" style={{ padding: 12 }}>
                {url ? <Image src={url} alt={m.alt_text ?? ""} width={320} height={240} /> : null}
                <figcaption className="small">{m.alt_text || <span className="muted">No description</span>}</figcaption>
                <div className="row" style={{ gap: 6 }}>
                  {uses.length ? uses.map((u) => <Chip key={u} tone="brand">{u}</Chip>) : <Chip>Not used yet</Chip>}
                  {m.external_url ? <Chip tone="accent">From old website</Chip> : null}
                </div>
                <details className="disclose">
                  <summary>Replace or describe</summary>
                  <ActionForm action={updatePhoto} submitLabel="Save photo">
                    <input type="hidden" name="id" value={m.id} />
                    <ImageUpload name="photoPath" label="New photo" folder="library" hint="Replaces this photo everywhere it's used." />
                    <AInput name="alt" label="Describe the photo" defaultValue={m.alt_text ?? ""} required />
                  </ActionForm>
                </details>
                {uses.length ? null : <ConfirmDelete action={deletePhoto} id={m.id} what="this photo" />}
              </figure>
            );
          })}
        </div>
      ) : (
        <EmptyState title="No photos yet">
          <p>Upload photos here or from a teacher&apos;s profile. Videos go on YouTube; paste their links in the showcase.</p>
        </EmptyState>
      )}
      <details className="disclose">
        <summary>Upload a photo</summary>
        <ActionForm action={addPhoto} submitLabel="Add photo" resetOnSuccess>
          <ImageUpload name="photoPath" label="Photo" folder="library" required />
          <AInput name="alt" label="Describe the photo" required placeholder="Students playing guitar at the Kochi studio" />
        </ActionForm>
      </details>
    </>
  );
}

export default function WebsitePage() {
  return (
    <>
      <div className="pane-hd">
        <div>
          <h2>Website content</h2>
          <p className="muted small" style={{ marginTop: 4 }}>
            Change what visitors see. Each part has its own Save button; changes show on the website within a minute.
          </p>
        </div>
        <LinkButton href="/" external>
          View website
        </LinkButton>
      </div>
      <nav aria-label="Parts of the website" className="jump">
        {SECTIONS.map((s) => (
          <a key={s.id} href={`#${s.id}`} className="btn btn-sm btn-ghost">
            {s.label}
          </a>
        ))}
      </nav>

      <Card className="stack" id="home-text">
        <h3>Home page text</h3>
        <Suspense fallback={<PaneSkeleton cards={0} />}>
          <HomeText />
        </Suspense>
      </Card>

      <Card className="stack" id="contact">
        <h3>Contact details &amp; links</h3>
        <Suspense fallback={<PaneSkeleton cards={0} />}>
          <ContactLinks />
        </Suspense>
      </Card>

      <Card className="stack" id="team">
        <h3>Team</h3>
        <p className="small muted">Shown on the home page and the team page, in this order. Hidden teachers can still be booked for classes.</p>
        <Suspense fallback={<PaneSkeleton cards={0} />}>
          <Team />
        </Suspense>
      </Card>

      <Card className="stack" id="showcase">
        <h3>Student showcase</h3>
        <p className="small muted">Student performances from YouTube. Only add videos the family agreed to share.</p>
        <Suspense fallback={<PaneSkeleton cards={0} />}>
          <Showcase />
        </Suspense>
      </Card>

      <Card className="stack" id="instagram">
        <h3>Instagram posts</h3>
        <p className="small muted">The first three show on the home page.</p>
        <Suspense fallback={<PaneSkeleton cards={0} />}>
          <Instagram />
        </Suspense>
      </Card>

      <Card className="stack" id="photos">
        <h3>Photos</h3>
        <p className="small muted">Every photo on the website. Replace one to update it everywhere it appears.</p>
        <Suspense fallback={<PaneSkeleton cards={0} />}>
          <Photos />
        </Suspense>
      </Card>
    </>
  );
}
