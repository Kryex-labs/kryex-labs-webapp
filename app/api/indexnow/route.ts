// ─────────────────────────────────────────────────────────────
//  IndexNow — notifies Bing instantly when content changes
//  GET or POST /api/indexnow  (call after every deployment)
// ─────────────────────────────────────────────────────────────

const KEY      = "5c57f1f525744ec98602400b716dc5bb";
const HOST     = "www.kryexlabs.com";
const BASE_URL = "https://www.kryexlabs.com";

const ALL_URLS = [
  `${BASE_URL}/`,
  `${BASE_URL}/security`,
  `${BASE_URL}/about`,
  `${BASE_URL}/demo`,
  `${BASE_URL}/docs/en/getting-started`,
  `${BASE_URL}/docs/en/how-kryex-works`,
  `${BASE_URL}/docs/en/tool-calling`,
  `${BASE_URL}/docs/en/bring-your-own-model`,
  `${BASE_URL}/docs/en/model-gateway`,
  `${BASE_URL}/docs/en/api-management`,
  `${BASE_URL}/docs/en/deployment-modes`,
  `${BASE_URL}/docs/en/grants-identity`,
  `${BASE_URL}/docs/en/context-intelligence`,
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
  return Response.json({ success: false, status: res.status, error: text }, { status: 500 });
}

export async function GET()  { return submitToIndexNow(); }
export async function POST() { return submitToIndexNow(); }
