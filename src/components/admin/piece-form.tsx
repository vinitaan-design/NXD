import { ACheck, ActionForm, AInput, ASelect, ATextArea } from "@/components/admin/action-form";
import { FileUpload } from "@/components/admin/file-upload";
import { savePiece } from "@/lib/admin/sheet-music-actions";
import { DIFFICULTIES, DIFFICULTY_LABEL, INSTRUMENTS, INSTRUMENT_LABEL } from "@/lib/admin/sheet-music";

export type PieceFormValues = {
  id: string;
  title: string;
  composer: string | null;
  instrument: string;
  difficulty: string | null;
  description: string;
  body: string | null;
  tags: string[];
  sort_order: number;
  pdf_path: string | null;
  backing_audio_path: string | null;
  score_url: string | null;
  demo_video_url: string | null;
  backing_video_url: string | null;
};

/** Add or edit a piece. `folder` is where new uploads go (the piece id, or a fresh id for a new piece). */
export function PieceForm({ piece, folder }: { piece?: PieceFormValues; folder: string }) {
  return (
    <ActionForm action={savePiece} submitLabel={piece ? "Save changes" : "Add lesson"} pendingLabel={piece ? "Saving…" : "Adding…"}>
      {piece ? <input type="hidden" name="id" value={piece.id} /> : null}
      <div className="fgrid">
        <AInput name="title" label="Title" defaultValue={piece?.title} required maxLength={200} />
        <AInput name="composer" label="Composer or artist (optional)" defaultValue={piece?.composer ?? undefined} maxLength={200} />
        <ASelect
          name="instrument"
          label="Instrument"
          options={INSTRUMENTS.map((i) => ({ value: i, label: INSTRUMENT_LABEL[i] }))}
          placeholder="Choose an instrument"
          defaultValue={piece?.instrument}
          required
        />
        <ASelect
          name="difficulty"
          label="Difficulty"
          options={DIFFICULTIES.map((d) => ({ value: d, label: DIFFICULTY_LABEL[d] }))}
          placeholder="Not set"
          defaultValue={piece?.difficulty ?? ""}
        />
        <AInput
          name="tags"
          label="Tags (optional)"
          defaultValue={piece?.tags.join(", ")}
          maxLength={400}
          placeholder="English, Worship"
          hint="Separate with commas, for example a language or style."
        />
        <AInput
          name="sortOrder"
          label="Order in lists (optional)"
          type="number"
          inputMode="numeric"
          min={0}
          max={9999}
          defaultValue={piece?.sort_order ? String(piece.sort_order) : ""}
          hint="Lower numbers come first, e.g. 1, 2, 3 for step-by-step lessons."
        />
      </div>
      <ATextArea
        name="body"
        label="Lesson text or song (optional)"
        defaultValue={piece?.body ?? undefined}
        maxLength={20000}
        rows={10}
        className="mono"
        hint="Steps, chords and lyrics. Spacing is kept, so chords stay above the right words. Students read it in the app only."
      />
      <div className="fgrid">
        <FileUpload
          name="pdfPath"
          kind="pdf"
          label="Sheet music PDF"
          hint="Students see it inside the lesson page, with auto-scroll. No download."
          folder={folder}
          defaultPath={piece?.pdf_path ?? undefined}
          currentLabel="The current PDF"
        />
        <FileUpload
          name="audioPath"
          kind="audio"
          label="Backing track audio"
          hint="MP3, M4A or WAV, up to 20 MB. Students can play and download it."
          folder={folder}
          defaultPath={piece?.backing_audio_path}
          currentLabel="The current audio"
        />
        <AInput
          name="scoreUrl"
          label="Score link: MuseScore, Ultimate Guitar or Songsterr (optional)"
          inputMode="url"
          placeholder="https://musescore.com/user/…/scores/…"
          defaultValue={piece?.score_url ?? undefined}
          hint="MuseScore scores play inside the lesson. Ultimate Guitar and Songsterr show as an Open button."
        />
        <AInput
          name="demoVideoUrl"
          label="Demo video, YouTube link (optional)"
          type="url"
          inputMode="url"
          placeholder="https://youtu.be/…"
          defaultValue={piece?.demo_video_url ?? undefined}
          hint="Upload to YouTube as Unlisted, then paste the link."
        />
        <AInput
          name="backingVideoUrl"
          label="Backing track video, YouTube link (optional)"
          type="url"
          inputMode="url"
          placeholder="https://youtu.be/…"
          defaultValue={piece?.backing_video_url ?? undefined}
        />
      </div>
      <ATextArea
        name="description"
        label="Description"
        defaultValue={piece?.description}
        maxLength={2000}
        rows={3}
        hint={piece ? "Edit freely, or tick below to rewrite it from the details." : "Leave empty and it's written for you from the details above."}
      />
      {piece ? <ACheck name="regenerate" label="Rewrite the description from the details" /> : null}
    </ActionForm>
  );
}
