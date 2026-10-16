import { ImageResponse } from "next/og";
import { brandMark } from "../lib/og-brand";

export const runtime = "edge";
export const alt = "Kryex — ship real work with an agent that can't go around you";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/* Real generated card, not a static asset — matches the site's actual
   dark palette (--page/--text-1/--accent from globals.css) instead of a
   fabricated design, so the link preview looks like it came from the
   same product. */
export default async function OpengraphImage() {
  const mark = await brandMark();
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          padding: "80px",
          background: "#06070A",
          color: "#F3F5F9",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          {mark}
          <div style={{ fontSize: 26, fontWeight: 600, letterSpacing: "-0.02em" }}>Kryex Labs</div>
        </div>

        <div
          style={{
            display: "flex",
            marginTop: 48,
            fontSize: 58,
            fontWeight: 700,
            letterSpacing: "-0.03em",
            lineHeight: 1.12,
            maxWidth: 980,
          }}
        >
          Ship real work with an agent that can&apos;t go around you.
        </div>

        <div
          style={{
            display: "flex",
            marginTop: 28,
            fontSize: 24,
            lineHeight: 1.5,
            maxWidth: 880,
            color: "#B2B7C2",
          }}
        >
          The governed, self-hosted AI coding agent for enterprise. Every action is checked
          against a live grant before it runs.
        </div>
      </div>
    ),
    { ...size },
  );
}
