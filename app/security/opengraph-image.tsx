import { ImageResponse } from "next/og";

export const runtime = "edge";
export const alt = "Kryex — Self-hosted and air-gap-capable by construction";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/* Page-specific card — Security and Demo are the two pages most likely
   to get shared directly (someone forwarding a link to a colleague),
   so they get their own headline instead of the generic homepage card
   every route fell back to before this. Same template as the root
   opengraph-image, real copy pulled from the actual page (app/security/
   page.tsx), not written fresh for the card. */
export default function SecurityOpengraphImage() {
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
            Security
          </div>
        </div>

        <div
          style={{
            display: "flex",
            marginTop: 48,
            fontSize: 56,
            fontWeight: 700,
            letterSpacing: "-0.03em",
            lineHeight: 1.12,
            maxWidth: 980,
          }}
        >
          Self-hosted and air-gap-capable by construction.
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
          Credentials never reach the client, every governance check is live, and the audit trail
          is yours — Kryex Labs cannot read it.
        </div>
      </div>
    ),
    { ...size },
  );
}
