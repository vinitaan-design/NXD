/**
 * Score links on lessons. MuseScore scores play inside the lesson through
 * MuseScore's own embed; Ultimate Guitar and Songsterr only get an
 * "Open on …" button, since their terms don't allow showing their tabs
 * inside another site. Nothing is fetched or copied from these sites.
 */
export type ScoreSite = "musescore" | "ultimate-guitar" | "songsterr";

export interface ScoreLink {
  site: ScoreSite;
  /** The page link we store and open. */
  url: string;
  /** Only for MuseScore user scores: the official embed player. */
  embedUrl: string | null;
}

export const SCORE_SITE_LABEL: Record<ScoreSite, string> = {
  musescore: "MuseScore",
  "ultimate-guitar": "Ultimate Guitar",
  songsterr: "Songsterr",
};

const MAX_LENGTH = 500;

function siteOf(host: string): ScoreSite | null {
  const h = host.toLowerCase();
  const is = (domain: string) => h === domain || h.endsWith(`.${domain}`);
  if (is("musescore.com")) return "musescore";
  if (is("ultimate-guitar.com")) return "ultimate-guitar";
  if (is("songsterr.com")) return "songsterr";
  return null;
}

/** Pulls the src out of pasted embed code (<iframe src="…">), else returns the text as is. */
function unwrapEmbedCode(raw: string): string {
  const m = raw.match(/<iframe[^>]*\ssrc=["']([^"']+)["']/i);
  return (m?.[1] ?? raw).trim();
}

// /user/123/scores/456, optionally a private score's secret link /s/AbC12, optionally ending in /embed.
const MUSESCORE_SCORE = /^\/user\/(\d+)\/scores\/(\d+)(\/s\/[A-Za-z0-9_-]+)?(?:\/embed)?\/?$/;

/** Reads a pasted link (or MuseScore embed code). Null when it isn't one of the three sites. */
export function parseScoreLink(raw: string): ScoreLink | null {
  const text = unwrapEmbedCode(raw);
  if (!text || text.length > MAX_LENGTH) return null;
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  const site = siteOf(url.hostname);
  if (!site) return null;

  if (site === "musescore") {
    const m = url.pathname.match(MUSESCORE_SCORE);
    if (m) {
      const page = `https://musescore.com/user/${m[1]}/scores/${m[2]}${m[3] ?? ""}`;
      return { site, url: page, embedUrl: `${page}/embed` };
    }
  }
  const clean = `https://${url.hostname.toLowerCase()}${url.pathname}${url.search}`;
  if (clean.length > MAX_LENGTH) return null;
  return { site, url: clean, embedUrl: null };
}
