import { ImageResponse } from "next/og";

export const runtime = "edge";
export const alt = "Kryex — Request a demo";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/* Same rationale as app/security/opengraph-image.tsx — its own card
   instead of falling back to the generic homepage one. Copy pulled
   from the real page (app/demo/page.tsx). */
export default function DemoOpengraphImage() {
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
          <div
            style={{
              display: "flex",
              marginLeft: 8,
              padding: "4px 12px",
              borderRadius: 999,
              background: "rgba(46,144,255,0.13)",
              color: "#2E90FF",
              fontSize: 15,
              fontWeight: 600,
            }}
          >
            Request a Demo
          </div>
        </div>

        <div
          style={{
            display: "flex",
            marginTop: 48,
            fontSize: 56,
            fontWeight: 700,
            letterSpacing: "-0.03em",
            lineHeight: 1.15,
            maxWidth: 980,
          }}
        >
          Let&apos;s talk about securing how your agents execute.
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
          Our team will walk you through exactly how Kryex governs what your developers — and
          their agents — are allowed to do, self-hosted from day one.
        </div>
      </div>
    ),
    { ...size },
  );
}
