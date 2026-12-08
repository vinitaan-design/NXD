import { Alert } from "@/components/ui/alert";
import { Card } from "@/components/ui/card";
import { LinkButton } from "@/components/ui/button";
import { ActionForm, AInput } from "@/components/admin/action-form";
import { importLessonDoc, importWaitingDocs } from "@/lib/admin/sheet-music-actions";
import { readGoogleConfig } from "@/lib/google/config";
import { readDocsToken } from "@/lib/google/docs";
import { createClient } from "@/lib/supabase/server";
import { fmtDate } from "@/lib/admin/time";
import { isWaitingForText } from "@/lib/admin/sheet-music";

export type DocsResult = "connected" | "denied" | "scope" | "failed" | "off";

export function isDocsResult(v: string | undefined): v is DocsResult {
  return v === "connected" || v === "denied" || v === "scope" || v === "failed" || v === "off";
}

const RESULT: Record<DocsResult, { tone: "good" | "warn" | "bad"; text: string }> = {
  connected: { tone: "good", text: "Signed in to Google Docs for the next hour." },
  denied: { tone: "warn", text: "Google sign-in was cancelled, so nothing changed." },
  scope: { tone: "warn", text: "Google Docs access wasn't allowed. Sign in again and allow viewing your Google Docs." },
  failed: { tone: "bad", text: "Google didn't finish the sign-in. Try again in a minute." },
  off: { tone: "bad", text: "Google isn't set up on the server yet (GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET and GOOGLE_TOKEN_KEY in Vercel)." },
};

function docUrl(id: string): string {
  return `https://docs.google.com/document/d/${id}/edit`;
}

function SignIn({ back, signedIn }: { back: string; signedIn: boolean }) {
  if (!readGoogleConfig().ok) return <Alert tone="warn">{RESULT.off.text}</Alert>;
  return signedIn ? (
    <p className="small muted">Signed in to Google Docs. The sign-in lasts an hour.</p>
  ) : (
    <div className="row" style={{ gap: 8, flexWrap: "wrap", alignItems: "center" }}>
      <LinkButton href={`/admin/sheet-music/google?back=${encodeURIComponent(back)}`} variant="default" size="sm">
        Sign in with Google
      </LinkButton>
      <span className="small muted">Use the Google account that can open the Docs. NXD only reads them.</span>
    </div>
  );
}

/** Lesson page: copy a Google Doc's text into this lesson. */
export async function DocImportCard({ pieceId, result }: { pieceId: string; result?: DocsResult }) {
  const supabase = await createClient();
  const [{ data: source }, token] = await Promise.all([
    supabase.from("sheet_music_sources").select("google_doc_id, last_imported_at").eq("sheet_music_id", pieceId).maybeSingle(),
    readDocsToken(),
  ]);
  const back = `/admin/sheet-music/${pieceId}`;
  return (
    <Card className="stack" id="import">
      <h3>Copy text from a Google Doc</h3>
      <p className="small">
        Paste the Doc&rsquo;s link to copy its text into this lesson. It replaces the lesson text; students never see the Doc
        itself.
      </p>
      {result ? <Alert tone={RESULT[result].tone}>{RESULT[result].text}</Alert> : null}
      <SignIn back={back} signedIn={Boolean(token)} />
      {source ? (
        <p className="small muted">
          Linked Doc:{" "}
          <a href={docUrl(source.google_doc_id)} target="_blank" rel="noopener noreferrer">
            open in Google Docs<span className="sr-only"> (opens in a new tab)</span>
          </a>
          {source.last_imported_at ? ` · last copied ${fmtDate(source.last_imported_at)}` : " · not copied yet"}
        </p>
      ) : null}
      {token ? (
        <ActionForm action={importLessonDoc} submitLabel={source ? "Copy text again" : "Copy text"} pendingLabel="Copying…">
          <input type="hidden" name="pieceId" value={pieceId} />
          <AInput
            name="docUrl"
            label="Google Doc link"
            type="url"
            inputMode="url"
            placeholder="https://docs.google.com/document/d/…"
            defaultValue={source ? docUrl(source.google_doc_id) : ""}
            required
          />
        </ActionForm>
      ) : null}
    </Card>
  );
}

/** Library: one button to fill every lesson that is still waiting for its Doc text. */
export async function WaitingDocsCard({ result }: { result?: DocsResult }) {
  const supabase = await createClient();
  const { data } = await supabase.from("sheet_music_sources").select("sheet_music(body, archived_at)").limit(500);
  const waiting = (data ?? []).filter(
    (s) => s.sheet_music && !s.sheet_music.archived_at && isWaitingForText(s.sheet_music.body),
  ).length;
  if (!waiting && !result) return null;
  const token = await readDocsToken();
  return (
    <Card className="stack" id="import">
      <h3>{waiting ? `${waiting} lesson${waiting === 1 ? " is" : "s are"} waiting for text from Google Docs` : "Google Docs"}</h3>
      {result ? <Alert tone={RESULT[result].tone}>{RESULT[result].text}</Alert> : null}
      {waiting ? (
        <>
          <p className="small">Sign in with the Google account that can open the song Docs, then copy them all in one go.</p>
          <SignIn back="/admin/sheet-music" signedIn={Boolean(token)} />
          {token ? (
            <ActionForm action={importWaitingDocs} submitLabel={`Copy text for ${waiting} lesson${waiting === 1 ? "" : "s"}`} pendingLabel="Copying… this can take a minute" inline />
          ) : null}
        </>
      ) : null}
    </Card>
  );
}
