import { ImageResponse } from "next/og";
import type { NextRequest } from "next/server";

export const runtime = "edge";

/* Share card for any page: /og?t=<headline>&k=<kicker>. Same palette and
   layout as the homepage card (app/opengraph-image.tsx), with the page's
   own headline, so a link to /kryex-admin previews as Kryex Admin rather
   than as the homepage. Input is length-capped; it's only ever drawn as
   text. */
export function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  const title = (p.get("t") || "Kryex Labs").slice(0, 110);
  const kicker = (p.get("k") || "").slice(0, 40);

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "72px 80px",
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

        <div style={{ display: "flex", flexDirection: "column" }}>
          {kicker && (
            <div style={{ display: "flex", fontSize: 22, fontWeight: 600, letterSpacing: "0.08em", textTransform: "uppercase", color: "#2E90FF", marginBottom: 22 }}>
              {kicker}
            </div>
          )}
          <div style={{ display: "flex", fontSize: title.length > 60 ? 54 : 64, fontWeight: 700, letterSpacing: "-0.03em", lineHeight: 1.1, maxWidth: 1020 }}>
            {title}
          </div>
        </div>

        <div style={{ display: "flex", fontSize: 22, color: "#8B93A1" }}>kryexlabs.com</div>
      </div>
    ),
    { width: 1200, height: 630, headers: { "Cache-Control": "public, max-age=86400, s-maxage=604800, immutable" } },
  );
}
