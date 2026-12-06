import { SITE } from "@/lib/site";

export function SiteFooter() {
  return (
    <footer className="footer">
      <div className="wrap row between">
        <span>{SITE.name} · guitar, piano and vocal lessons online</span>
        <span className="row">
          <a href={SITE.youtubeUrl} target="_blank" rel="noopener noreferrer">
            YouTube
          </a>
          <a href={SITE.linkedinUrl} target="_blank" rel="noopener noreferrer">
            LinkedIn
          </a>
          <a href={SITE.whatsappUrl} target="_blank" rel="noopener noreferrer">
            WhatsApp
          </a>
        </span>
      </div>
    </footer>
  );
}
