import { ActionForm, AInput, ATextArea, ACheck } from "@/components/admin/action-form";
import { ImageUpload } from "@/components/admin/image-upload";
import { savePost } from "@/lib/admin/blog-actions";
import { BLOG_CATEGORIES, type PostState } from "@/lib/admin/blog";
import { toIstInput } from "@/lib/admin/time";

export interface PostFormValues {
  id: string;
  title: string;
  slug: string;
  excerpt: string | null;
  body: string | null;
  category: string | null;
  seoTitle: string | null;
  seoDescription: string | null;
  coverUrl: string | null;
  coverAlt: string | null;
  state: PostState;
  publishAt: string | null;
}

const WHEN = [
  { value: "draft", label: "Keep as a draft", hint: "Only admins can see it." },
  { value: "now", label: "Publish now", hint: "Shows on the blog within a minute." },
  { value: "schedule", label: "Publish later", hint: "Goes live on its own at the time you pick." },
] as const;

/** Write or edit a blog post. Works without JavaScript; the schedule time shows only when "Publish later" is picked. */
export function PostForm({ post }: { post?: PostFormValues }) {
  const choice = !post || post.state === "draft" || post.state === "archived" ? "draft" : post.state === "scheduled" ? "schedule" : "now";
  return (
    <ActionForm action={savePost} submitLabel="Save post" pendingLabel="Saving…">
      <input type="hidden" name="id" value={post?.id ?? ""} />
      <AInput name="title" label="Title" defaultValue={post?.title ?? ""} required placeholder="5 ways to practise guitar in 15 minutes a day" />
      <div className="editor-help" id="body-help">
        <b>How to format:</b> leave an empty line between paragraphs. <code>## </code> at the start of a line makes a heading, <code>- </code> a bullet
        point, <code>1. </code> a numbered step. Wrap words in <code>**two stars**</code> for bold. Links: <code>[text](https://…)</code>. Paste a YouTube
        link on its own line to show the video.
      </div>
      <ATextArea name="body" label="Post" defaultValue={post?.body ?? ""} rows={18} required aria-describedby="body-help" />
      <ATextArea
        name="excerpt"
        label="Short summary"
        defaultValue={post?.excerpt ?? ""}
        rows={2}
        hint="Shown on the blog page and in Google. Leave empty to use the first lines of the post."
      />
      <div className="fgrid">
        <AInput name="category" label="Category" defaultValue={post?.category ?? ""} list="blog-categories" placeholder="Practice tips" />
        <datalist id="blog-categories">
          {BLOG_CATEGORIES.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
      </div>
      <ImageUpload name="coverPath" label={post?.coverUrl ? "Change cover photo" : "Cover photo"} folder="blog" currentUrl={post?.coverUrl} hint="A wide photo (landscape) works best. JPG, PNG or WebP, up to 5 MB." />
      <AInput name="coverAlt" label="Describe the cover photo" defaultValue={post?.coverAlt ?? ""} placeholder="A student practising chords on an acoustic guitar" />
      {post?.coverUrl ? <ACheck name="removeCover" label="Remove the cover photo" /> : null}

      <div className="field">
      <fieldset className="check-group publish-choice">
        <legend>When should it go on the blog?</legend>
        <div className="check-grid">
          {WHEN.map((w) => (
            <label key={w.value} className="check check-tile" style={{ paddingBlock: 8 }}>
              <input type="radio" name="publish" value={w.value} defaultChecked={choice === w.value} />
              <span>
                <b>{w.label}</b>
                <br />
                <span className="small muted">{w.hint}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      </div>
      <div className="publish-when">
        <AInput
          name="publishAt"
          type="datetime-local"
          label="Publish on (India time)"
          defaultValue={post?.state === "scheduled" && post.publishAt ? toIstInput(post.publishAt) : ""}
        />
      </div>

      <details className="disclose">
        <summary>More options (web address, Google)</summary>
        <div className="stack">
          <AInput
            name="slug"
            label="Web address"
            defaultValue={post?.slug ?? ""}
            hint="The end of the link, like nxd…/blog/practice-tips. Leave empty to make it from the title. Changing it breaks links people already shared."
          />
          <AInput name="seoTitle" label="Title in Google" defaultValue={post?.seoTitle ?? ""} hint="Up to 70 characters. Empty = the post title." />
          <ATextArea name="seoDescription" label="Description in Google" defaultValue={post?.seoDescription ?? ""} rows={2} hint="Up to 160 characters. Empty = the summary." />
        </div>
      </details>
    </ActionForm>
  );
}
