import { ImageResponse } from "next/og";
import { SITE } from "@/lib/site";

export const alt = `${SITE.name}: live online guitar, piano and vocal lessons`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** Social share card used when the site is linked on WhatsApp, LinkedIn and others. */
export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 72,
          background: "#ffb000",
          color: "#1a1200",
        }}
      >
        <div style={{ display: "flex", fontSize: 34, letterSpacing: 4, textTransform: "uppercase", color: "#1a1200" }}>Music Lessons by NXD</div>
        <div style={{ display: "flex", fontSize: 76, fontWeight: 800, lineHeight: 1.05, maxWidth: 980 }}>
          Play the songs you love, starting in week one.
        </div>
        <div style={{ display: "flex", fontSize: 32, color: "#3d2b00" }}>Guitar · Piano · Vocals · Live online · Free trial class</div>
      </div>
    ),
    size,
  );
}
