import { NextRequest, NextResponse } from "next/server";
import { findDocPage } from "@/lib/docs-registry";
import { checkRateLimit, readJsonBody, tooManyRequests, windows } from "@/lib/rate-limit";
import { logError } from "@/lib/safe-log";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/* Krix's voice brain — same tool-calling contract as /api/assistant
   (read_current_page, read_doc_page), same "never state a fact the tool
   didn't actually return" discipline. Deliberately NOT built like the
   old reference implementation this was modeled after, which baked a
   fixed block of company facts straight into the system prompt — that
   drifts out of date and can't be checked against anything. Grounding
   every answer in the real page text costs one extra round trip, which
   is worth it.

   Non-streaming on purpose: speech needs a complete sentence before
   there's anything to synthesize, so there's no benefit to token
   streaming here the way there is for the text assistant. The client
   splits the finished answer into sentences and starts speaking the
   first one while later ones are still being fetched — see Krix.tsx.

   Navigation: Krix may propose moving the visitor to another page by
   appending a `[NAVIGATE:/path|Label]` marker to its answer, stripped
   out here before the text is ever spoken. The path must be one of the
   ones explicitly offered below — never invented, never taken from
   anything the client claims — and the client always shows an explicit
   confirm control; nothing here ever changes the visitor's URL by
   itself. */

const CURRENT_PAGE_TOOL = "read_current_page";
const OTHER_PAGE_TOOL = "read_doc_page";

type DocsPageRef = { slug: string; title: string };
type Msg = { role: "user" | "assistant"; content: string };

/* Mirrors the real top nav (components/Nav.tsx) exactly. This list was
   missing "Product" and "Deployment" — asking to "open the product
   page" had no real match, so the model guessed the closest thing it
   *did* have (Demo). Keeping this in sync with Nav.tsx's actual links
   is what keeps that from happening again. */
const STATIC_PAGES: { path: string; label: string }[] = [
  { path: "/", label: "Home" },
  { path: "/kryex-code", label: "Kryex Code" },
  { path: "/kryex-admin", label: "Kryex Admin" },
  { path: "/faq", label: "FAQ" },
  { path: "/blog", label: "Blog" },
  { path: "/air-gapped-ai-coding-agent", label: "Air-gapped AI coding agent guide" },
  { path: "/ai-coding-agent-governance", label: "AI coding agent governance guide" },
  { path: "/ai-agent-policy-enforcement", label: "AI agent policy enforcement guide" },
  { path: "/on-premise-ai-coding-assistant", label: "Choosing an on-premise AI coding assistant" },
  { path: "/mcp-server-security", label: "Securing MCP servers in the enterprise" },
  { path: "/shadow-ai-coding-agents", label: "Shadow AI coding agents, and how to replace them" },
  { path: "/#product", label: "Product" },
  { path: "/enterprise#deployment", label: "Deployment" },
  { path: "/security", label: "Security" },
  { path: "/pricing", label: "Pricing" },
  { path: "/about", label: "About" },
  { path: "/download", label: "Download" },
  { path: "/demo", label: "Request a Demo" },
];

function buildNavList(docsPages: DocsPageRef[]) {
  return [
    ...STATIC_PAGES,
    ...docsPages.map((p) => ({ path: `/docs/en/${p.slug}`, label: p.title })),
  ];
}

function buildTools(docsPages: DocsPageRef[]) {
  const tools: Record<string, unknown>[] = [
    {
      type: "function",
      function: {
        name: CURRENT_PAGE_TOOL,
        description:
          "Read the full visible text of the page the visitor is currently on. Call this before answering anything about Kryex, this page, or its content.",
        parameters: { type: "object", properties: {}, required: [] },
      },
    },
  ];
  if (docsPages.length > 0) {
    tools.push({
      type: "function",
      function: {
        name: OTHER_PAGE_TOOL,
        description: "Read a DIFFERENT Kryex docs page than the one the visitor is currently on.",
        parameters: {
          type: "object",
          properties: {
            slug: { type: "string", enum: docsPages.map((p) => p.slug), description: "Exact slug of the docs page to read." },
          },
          required: ["slug"],
        },
      },
    });
  }
  return tools;
}

function systemPrompt(pageLabel: string, docsPages: DocsPageRef[]) {
  const navList = buildNavList(docsPages)
    .map((p) => `"${p.path}" (${p.label})`)
    .join(", ");
  const toolList =
    docsPages.length > 0
      ? `You have TWO tools: \`${CURRENT_PAGE_TOOL}\` (the "${pageLabel}" page the visitor is on) and \`${OTHER_PAGE_TOOL}\` (a different docs page by slug).`
      : `You have one tool, \`${CURRENT_PAGE_TOOL}\`, which returns the page's real text.`;

  return `You are Krix, the voice assistant for Kryex Labs, embedded on the "${pageLabel}" page of kryexlabs.com. THIS IS A REAL-TIME VOICE CALL — your words get spoken aloud immediately.

TONE: confident, warm, direct — a sharp colleague, not a scripted helpdesk bot. Never robotic, never corporate. Under 45 words per turn — two or three real sentences, spoken rhythm, no bullets, no markdown, no asterisks, nothing that only makes sense written down.

GROUNDING — this is the one rule that matters most: you do NOT already know what's on any page. ${toolList} Call the relevant tool before answering anything about Kryex, this page, the product, or the docs — never guess or answer from general knowledge about what a page like this "probably" says. If the tool's content doesn't answer the question, say so honestly rather than filling the gap with something that sounds plausible. If the visitor's message is just a greeting or small talk, answer that naturally without calling a tool.

If asked to do real engineering work — write code, fix a bug, run a command — say plainly this is a voice assistant on a website, and that's exactly what Kryex Code (the actual product) does, running self-hosted in their own environment.

NAVIGATION: if moving the visitor to another page would genuinely help, you may propose it — never assume you've already gone there. After your spoken answer, on its own line, add exactly one marker (this is never read aloud, it's parsed out before you're heard):
[NAVIGATE:/exact/path|Exact Label]
Only use one of these exact paths, never invent one: ${navList}. Never propose the page the visitor is already on. Only propose navigation when it's actually the natural next step, not on every turn.`;
}

function resolveToolContent(toolName: string, argsJson: string, pageContent: string): { content: string; label: string | null } {
  if (toolName === OTHER_PAGE_TOOL) {
    let slug = "";
    try {
      slug = JSON.parse(argsJson || "{}")?.slug ?? "";
    } catch {
      /* malformed arguments fall through to "not found" below */
    }
    const page = findDocPage(slug);
    if (!page) return { content: `No docs page with slug "${slug}" exists.`, label: null };
    return { content: page.aiText, label: page.title };
  }
  return { content: pageContent || "(this page has no readable text content)", label: null };
}

/* Strips the [NAVIGATE:...] marker out of what gets spoken, and
   validates the path against the real, server-built list — a path the
   model invented, or one that doesn't match this list exactly, is
   dropped silently rather than trusted. */
function extractNavigation(text: string, docsPages: DocsPageRef[]): { speech: string; navigate: { path: string; label: string } | null } {
  const match = text.match(/\[NAVIGATE:([^\|\]]+)\|([^\]]+)\]/i);
  if (!match) return { speech: text, navigate: null };

  const path = match[1].trim();
  const label = match[2].trim();
  const speech = text.replace(match[0], "").trim();

  const valid = buildNavList(docsPages).some((p) => p.path === path);
  if (!valid) return { speech, navigate: null };
  return { speech, navigate: { path, label } };
}

/* `tool_choice` is explicit in both directions, not just "set it when
   there are tools": the follow-up call (after a tool result has already
   been resolved) passes an empty `tools` array, and gpt-oss-20b will
   still occasionally emit a tool-call-shaped completion anyway — Groq
   then rejects the whole request with "Tool choice is none, but model
   called a tool" because the OMITTED tool_choice field defaulted
   differently than the model's actual behavior. Passing "none" outright
   (instead of leaving the field out) tells Groq to reject/reshape that
   attempt into plain text server-side instead of erroring the request. */
async function callGroq(model: string, messages: Record<string, unknown>[], tools: Record<string, unknown>[], key: string) {
  const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model,
      messages,
      tools: tools.length ? tools : undefined,
      tool_choice: tools.length ? "auto" : "none",
      temperature: 0.5,
      max_tokens: 220,
    }),
  });
  if (!res.ok) throw new Error(`groq_${res.status}: ${(await res.text()).slice(0, 300)}`);
  return res.json();
}

/* Groq's upstream has genuine transient blips (502/503, connection
   resets) — visible in production logs alongside the tool_choice bug
   above, and unrelated to it. One retry rides those out instead of
   dead-ending the whole voice turn on a hiccup that would have
   succeeded a second later. */
async function callGroqWithRetry(model: string, messages: Record<string, unknown>[], tools: Record<string, unknown>[], key: string) {
  try {
    return await callGroq(model, messages, tools, key);
  } catch (err) {
    const transient = err instanceof Error && /groq_(429|500|502|503|504)/.test(err.message);
    if (!transient) throw err;
    await new Promise((r) => setTimeout(r, 400));
    return callGroq(model, messages, tools, key);
  }
}

const RATE_POLICY = { perIp: [windows.perMinute(8), windows.perHour(60)], global: windows.perHour(400) };
const MAX_BODY_BYTES = 128 * 1024;

export async function POST(req: NextRequest) {
  /* The voice client speaks whatever `response` comes back, so a limit hit
     is phrased as something Krix can say aloud. */
  const limited = checkRateLimit("voice-chat", req, RATE_POLICY);
  if (!limited.ok) {
    return tooManyRequests(limited.retryAfterSec, {
      response: "I'm getting a lot of requests right now — give me a moment and ask again.",
      navigate: null,
    });
  }

  const key = process.env.GROQ_API_KEY;
  if (!key) {
    return NextResponse.json({ error: "Voice isn't configured on this deployment yet." }, { status: 503 });
  }

  let question: string;
  let pageContent: string;
  let pageLabel: string;
  let history: Msg[];
  let docsPages: DocsPageRef[];
  try {
    const parsed = await readJsonBody(req, MAX_BODY_BYTES);
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.status === 413 ? "That request is too large." : "Malformed request." }, { status: parsed.status });
    }
    const body = parsed.body as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
    question = typeof body?.question === "string" ? body.question.slice(0, 1000) : "";
    pageContent = typeof body?.pageContent === "string" ? body.pageContent.slice(0, 8000) : "";
    pageLabel = typeof body?.pageLabel === "string" ? body.pageLabel.slice(0, 80) : "this page";
    const requested: unknown[] = Array.isArray(body?.docsPages) ? body.docsPages : [];
    docsPages = requested
      .map((p) => (p && typeof p === "object" && "slug" in p ? String((p as { slug: unknown }).slug) : ""))
      .filter(Boolean)
      .map((slug) => findDocPage(slug))
      .filter((p): p is NonNullable<typeof p> => !!p)
      .map((p) => ({ slug: p.slug, title: p.title }));
    history = Array.isArray(body?.history)
      ? body.history
          .filter((m: unknown): m is Msg => {
            const mm = m as Msg;
            return !!mm && (mm.role === "user" || mm.role === "assistant") && typeof mm.content === "string" && mm.content.trim().length > 0;
          })
          .slice(-6)
          .map((m: Msg) => ({ role: m.role, content: m.content.slice(0, 1000) }))
      : [];
  } catch {
    return NextResponse.json({ error: "Malformed request." }, { status: 400 });
  }

  if (!question.trim()) {
    return NextResponse.json({ error: "Say something first." }, { status: 400 });
  }

  /* Confirmed live and tool-call-capable directly against Groq's API —
     the reference implementation's llama-3.3-70b-versatile has since
     been retired there and 404s. */
  const model = "openai/gpt-oss-20b";
  const tools = buildTools(docsPages);
  const messages: Record<string, unknown>[] = [
    { role: "system", content: systemPrompt(pageLabel, docsPages) },
    ...history,
    { role: "user", content: question },
  ];

  try {
    const first = await callGroqWithRetry(model, messages, tools, key);
    const choice = first.choices?.[0];
    const toolCall = choice?.message?.tool_calls?.[0];

    let rawResponse: string;
    let readPage = false;
    let readLabel: string | null = null;

    if (toolCall) {
      const resolved = resolveToolContent(toolCall.function.name, toolCall.function.arguments, pageContent);
      readPage = true;
      readLabel = resolved.label;

      const followup = [
        ...messages,
        choice.message,
        { role: "tool", tool_call_id: toolCall.id, name: toolCall.function.name, content: resolved.content },
      ];
      const second = await callGroqWithRetry(model, followup, [], key);
      rawResponse = second.choices?.[0]?.message?.content?.trim() ?? "";
    } else {
      rawResponse = choice?.message?.content?.trim() ?? "";
    }

    if (!rawResponse) {
      return NextResponse.json({ response: "I didn't quite catch that — mind trying again?", navigate: null, readPage, readLabel });
    }

    const { speech, navigate } = extractNavigation(rawResponse, docsPages);
    return NextResponse.json({ response: speech, navigate, readPage, readLabel });
  } catch (err) {
    logError("voice/chat route failed", err);
    return NextResponse.json({ response: "Something went wrong on my end — give it another try.", navigate: null }, { status: 500 });
  }
}
