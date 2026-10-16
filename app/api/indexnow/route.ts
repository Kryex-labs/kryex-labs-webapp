// ─────────────────────────────────────────────────────────────
//  IndexNow — notifies Bing instantly when content changes
//  GET or POST /api/indexnow  (call after every deployment)
// ─────────────────────────────────────────────────────────────

import { NextRequest } from "next/server";
import { checkRateLimit, tooManyRequests, windows } from "@/lib/rate-limit";

/* The IndexNow key is public by design — it has to be served at
   /<key>.txt for Bing to verify ownership — so it is not a secret. What
   needs protecting is this endpoint: it is unauthenticated and makes the
   server call IndexNow, so it's limited to a few calls an hour. */
const RATE_POLICY = { perIp: [windows.perHour(3)], global: windows.perHour(6) };

const KEY      = "5c57f1f525744ec98602400b716dc5bb";
const HOST     = "www.kryexlabs.com";
const BASE_URL = "https://www.kryexlabs.com";

const ALL_URLS = [
  `${BASE_URL}/`,
  `${BASE_URL}/kryex-code`,
  `${BASE_URL}/kryex-admin`,
  `${BASE_URL}/faq`,
  `${BASE_URL}/blog`,
  `${BASE_URL}/blog/mcp-tool-changes-after-approval`,
  `${BASE_URL}/blog/live-checks-not-cached-tokens`,
  `${BASE_URL}/blog/questions-security-teams-ask-ai-coding-agents`,
  `${BASE_URL}/air-gapped-ai-coding-agent`,
  `${BASE_URL}/ai-coding-agent-governance`,
  `${BASE_URL}/ai-agent-policy-enforcement`,
  `${BASE_URL}/on-premise-ai-coding-assistant`,
  `${BASE_URL}/mcp-server-security`,
  `${BASE_URL}/shadow-ai-coding-agents`,
  `${BASE_URL}/security`,
  `${BASE_URL}/about`,
  `${BASE_URL}/demo`,
  `${BASE_URL}/pricing`,
  `${BASE_URL}/download`,
  `${BASE_URL}/docs/en/getting-started`,
  `${BASE_URL}/docs/en/how-kryex-works`,
  `${BASE_URL}/docs/en/tool-calling`,
  `${BASE_URL}/docs/en/bring-your-own-model`,
  `${BASE_URL}/docs/en/model-gateway`,
  `${BASE_URL}/docs/en/api-management`,
  `${BASE_URL}/docs/en/deployment-modes`,
  `${BASE_URL}/docs/en/grants-identity`,
  `${BASE_URL}/docs/en/context-intelligence`,
  `${BASE_URL}/docs/en/mcp-connectors`,
  `${BASE_URL}/docs/en/connect-mcp`,
  `${BASE_URL}/docs/en/reference`,
];

async function submitToIndexNow() {
  const res = await fetch("https://api.indexnow.org/indexnow", {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify({
      host:        HOST,
      key:         KEY,
      keyLocation: `${BASE_URL}/${KEY}.txt`,
      urlList:     ALL_URLS,
    }),
  });

  if (res.ok || res.status === 202) {
    return Response.json({ success: true, submitted: ALL_URLS.length, status: res.status });
  }

  const text = await res.text();
  return Response.json({ success: false, status: res.status, error: text.slice(0, 200) }, { status: 500 });
}

function guarded(req: NextRequest) {
  const limited = checkRateLimit("indexnow", req, RATE_POLICY);
  if (!limited.ok) return tooManyRequests(limited.retryAfterSec, { success: false, error: "Too many requests" });
  return submitToIndexNow();
}

export async function GET(req: NextRequest)  { return guarded(req); }
export async function POST(req: NextRequest) { return guarded(req); }
