import { ImageResponse } from "next/og";

export const runtime = "edge";
export const alt = "Kryex Labs — the self-hosted execution engine for enterprise AI engineering";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/* Real generated card, not a static asset — matches the site's actual
   dark palette (--page/--text-1/--accent from globals.css) instead of a
   fabricated design, so the link preview looks like it came from the
   same product. */
export default function OpengraphImage() {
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
          <div
            style={{
              width: 40,
              height: 40,
              borderRadius: 10,
              background: "#2E90FF",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 22,
              fontWeight: 700,
              color: "#05070C",
            }}
          >
            K
          </div>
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
          The self-hosted execution engine for enterprise AI engineering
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
          Every action policy-checked before it runs — self-hosted, air-gap-capable, logged to
          storage only you can read.
        </div>
      </div>
    ),
    { ...size },
  );
}
