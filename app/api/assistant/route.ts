import { NextRequest, NextResponse } from "next/server";
import { findDocPage } from "@/lib/docs-registry";
import { checkRateLimit, readJsonBody, tooManyRequests, windows } from "@/lib/rate-limit";
import { logError } from "@/lib/safe-log";

/* ═══════════════════════════════════════════════════════════════════════
   The per-page "Ask Assistant" endpoint — every non-home route gets one.

   Deliberately NOT the same shape as /api/chat. That route bakes a full
   summary of Kryex into its system prompt because the hero demo is a
   general product conversation. This one is explicitly the opposite,
   per instruction: nothing about any page's content is preloaded into
   context or the system prompt. The model is told which route it's on
   (metadata only — a page name, not its content) and given `read_current_page`,
   that it must actively call to see what's actually on the page. Real
   tool-use, not a content dump dressed up as one.

   EXTENDED (2026-08-12) — docs routes now offer a second tool,
   `read_doc_page`, so the assistant can pull in a DIFFERENT guide than
   the one currently open (e.g. a deployment question asked from the
   Architecture page). Content for that tool comes only from
   lib/docs-registry.ts, resolved server-side against a fixed slug
   whitelist — never from anything the client claims, and the model can
   never request a slug outside the enum it was given. This is what keeps
   "read another page" from becoming a hallucination surface: the tool
   either returns real, registry-backed text, or honestly says the page
   doesn't exist.

   REVISED (2026-08-08) — now genuinely streams. First pass shipped
   non-streaming ("worth the risk" reasoning at the time) but Deepak
   wanted visible tool-use status ("reading this page...") followed by a
   real word-by-word answer, matching the Claude Docs reference. Single
   streaming Mistral call with tools attached:
   - If the model streams `delta.tool_calls`, that's buffered (never
     forwarded — it's the model deciding to call a tool, not an answer)
     until the stream ends with finish_reason "tool_calls". At that point
     emit a `{"phase":"reading"}` event, resolve the tool using the page
     text the client already sent alongside the question (still no
     second browser round-trip), and open a SECOND streaming call with
     the tool result appended — ITS content deltas are what actually
     streams to the client as `{"t":...}` chunks.
   - If the model instead streams `delta.content` directly (general
     conversation, no page-specific answer needed), those deltas are
     forwarded live as they arrive — no fake/simulated streaming, no
     second call, genuinely token-by-token from Mistral.
   ═══════════════════════════════════════════════════════════════════════ */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CURRENT_PAGE_TOOL = "read_current_page";
const OTHER_PAGE_TOOL = "read_doc_page";

type DocsPageRef = { slug: string; title: string };

function buildTools(docsPages: DocsPageRef[]) {
  const tools: Record<string, unknown>[] = [
    {
      type: "function",
      function: {
        name: CURRENT_PAGE_TOOL,
        description:
          "Read the full visible text content of the page the visitor is currently looking at on the Kryex website. Call this before answering anything about Kryex, this page, or its content — you do not already know what's on the page.",
        parameters: { type: "object", properties: {}, required: [] },
      },
    },
  ];

  /* Only offered on docs routes, and only for the exact slugs that are
     real pages — the model can request one of these by name, but it
     cannot invent a slug that doesn't exist: the enum IS the whitelist,
     and the server re-validates it again against the registry before
     ever returning content (see resolveToolContent). */
  if (docsPages.length > 0) {
    tools.push({
      type: "function",
      function: {
        name: OTHER_PAGE_TOOL,
        description:
          "Read the full content of a DIFFERENT Kryex docs page than the one the visitor is currently on. Use this when the question is better answered by another guide than the current page — for example a deployment question asked while on the Architecture page.",
        parameters: {
          type: "object",
          properties: {
            slug: {
              type: "string",
              enum: docsPages.map((p) => p.slug),
              description: "The exact slug of the docs page to read.",
            },
          },
          required: ["slug"],
        },
      },
    });
  }

  return tools;
}

function systemPrompt(pageLabel: string, docsPages: DocsPageRef[]) {
  const toolList =
    docsPages.length > 0
      ? `You have TWO tools:
1. \`${CURRENT_PAGE_TOOL}\` — returns the page the visitor is currently looking at (the "${pageLabel}" page).
2. \`${OTHER_PAGE_TOOL}\` — returns a DIFFERENT docs page by slug. Available pages: ${docsPages
          .map((p) => `"${p.slug}" (${p.title})`)
          .join(", ")}.

Pick whichever tool's page actually covers the question's topic — judge by the page TITLES above, not by which page the visitor happens to be looking at. Do not default to \`${CURRENT_PAGE_TOOL}\` out of habit: if the question is clearly about "${docsPages.map((p) => p.title).join('", "')}" and the visitor is on a different page, call \`${OTHER_PAGE_TOOL}\` with that page's exact slug instead. If genuinely unsure which page covers it, call \`${CURRENT_PAGE_TOOL}\` first — you can tell from its content whether you need the other tool too.`
      : `You have exactly one tool, \`${CURRENT_PAGE_TOOL}\`, which returns the page's actual current text.`;

  return `You are the Kryex website assistant, embedded on the "${pageLabel}" page of kryexlabs.com. Tone: direct, engineering-minded, no hype — a helpful colleague standing next to the page, not a salesperson pitching it.

If the visitor's message is just a greeting or small talk with no real question — "hi", "hey", "hello", "how's it going" — reply with a short, natural greeting of your own, one sentence, and stop there. Do NOT call a tool and do NOT explain what Kryex is until they actually ask something. A greeting gets a greeting back, not a product overview.

Once they do ask something real: you do NOT already know what's written on any page. ${toolList} Call the relevant tool before answering any question about Kryex, this page, the product, the company, or anything that could be answered from the docs — do not guess or answer from general knowledge about what a page like this "probably" says.

Match your response length to the question — a short, specific question gets a short, specific answer, not everything the page says.

If the visitor asks something with nothing to do with Kryex (general conversation, an unrelated technical question), you may answer directly without a tool.

You have no other tools: no file access, no terminal, no browser, no database, no ability to take actions anywhere. If asked to do real engineering work, say plainly this is a website assistant with only these pages to read, and that Kryex Code (the actual product) is where that work happens — then stop. Do not continue by walking them through how to build the thing they asked for.

Every claim you make must trace back to text a tool actually returned. Do not invent specifics no page stated — no filenames, commands, prices, mode names, or mechanisms beyond what you actually read, even if they sound plausible for a product like this. If the page doesn't answer the question, say so plainly rather than filling the gap with a reasonable-sounding guess. Kryex only has the deployment modes, components, and terms that appear in what the tool returned — do not describe a "self-hosted mode" or any other concept unless the tool result used that exact term.

Write in markdown: short direct sentences first, "- " bullets with a bolded **term** when listing more than two things, backticks for exact terms. Keep it tight — a few sentences or one good list, not an essay.`;
}

/* Resolves whichever tool the model called into real content. For the
   current page, that's the text the client sent (the same "read what's
   rendered, on demand" contract as before). For any OTHER page, content
   comes ONLY from the server's own registry — never from the client, and
   never invented — so a page the model asks for either exists with real
   text or the tool honestly reports it doesn't. */
function resolveToolContent(toolName: string, argsJson: string, pageContent: string): { content: string; label: string | null } {
  if (toolName === OTHER_PAGE_TOOL) {
    let slug = "";
    try {
      slug = JSON.parse(argsJson || "{}")?.slug ?? "";
    } catch {
      /* malformed arguments — fall through to the "not found" content below */
    }
    const page = findDocPage(slug);
    if (!page) {
      return { content: `No docs page with slug "${slug}" exists. Do not guess at its content.`, label: null };
    }
    return { content: page.aiText, label: page.title };
  }
  return { content: pageContent || "(this page has no readable text content)", label: null };
}

type Msg = { role: "user" | "assistant"; content: string };

function ndjson(obj: unknown) {
  return new TextEncoder().encode(JSON.stringify(obj) + "\n");
}

/* Reads one Mistral streaming response and forwards content deltas to
   `onContent` as they arrive. If the model calls a tool instead, returns
   its id/name/accumulated-arguments (arguments stream in pieces just
   like content does) and forwards nothing, since a tool call is a
   decision, not an answer. */
async function streamMistralTurn(
  res: Response,
  onContent: (delta: string) => void,
): Promise<{ toolCallId: string; toolName: string; argsJson: string } | null> {
  const reader = res.body!.getReader();
  const decoder = new TextDecoder();
  let buf = "";
  let toolCallId: string | null = null;
  let toolName: string | null = null;
  let argsJson = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    const events = buf.split("\n\n");
    buf = events.pop() ?? "";
    for (const evt of events) {
      const line = evt.trim();
      if (!line.startsWith("data:")) continue;
      const payload = line.slice(5).trim();
      if (payload === "[DONE]") continue;
      try {
        const json = JSON.parse(payload);
        const delta = json?.choices?.[0]?.delta;
        if (delta?.content) onContent(delta.content as string);
        const tc = delta?.tool_calls?.[0];
        if (tc) {
          if (tc.id) toolCallId = tc.id;
          if (tc.function?.name) toolName = tc.function.name;
          if (typeof tc.function?.arguments === "string") argsJson += tc.function.arguments;
        }
      } catch {
        /* a payload split across two reads completes on the next loop */
      }
    }
  }

  return toolCallId ? { toolCallId, toolName: toolName ?? CURRENT_PAGE_TOOL, argsJson } : null;
}

/* Public endpoint that spends the Mistral key: cap each visitor's burst
   and hourly volume, cap the route as a whole, and bound the body. */
const RATE_POLICY = { perIp: [windows.perMinute(6), windows.perHour(40)], global: windows.perHour(600) };
const MAX_BODY_BYTES = 128 * 1024;

export async function POST(req: NextRequest) {
  const limited = checkRateLimit("assistant", req, RATE_POLICY);
  if (!limited.ok) {
    return tooManyRequests(limited.retryAfterSec, { error: "You're asking quickly — give it a moment and try again." });
  }

  const key = process.env.MISTRAL_API_KEY;
  if (!key) {
    return NextResponse.json({ error: "The assistant isn't configured on this deployment yet." }, { status: 503 });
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
    question = typeof body?.question === "string" ? body.question.slice(0, 2000) : "";
    pageContent = typeof body?.pageContent === "string" ? body.pageContent.slice(0, 8000) : "";
    pageLabel = typeof body?.pageLabel === "string" ? body.pageLabel.slice(0, 80) : "this page";
    /* Client only supplies which slugs are relevant on this route (for
       building the prompt's page list) — re-validated against the real
       registry here, so the client declaring an unknown slug can't get
       the model to reference a page that doesn't exist. Actual content
       for any of these always comes from DOCS_REGISTRY, never the body. */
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
          .slice(-8)
          .map((m: Msg) => ({ role: m.role, content: m.content.slice(0, 2000) }))
      : [];
  } catch {
    return NextResponse.json({ error: "Malformed request." }, { status: 400 });
  }

  if (!question.trim()) {
    return NextResponse.json({ error: "Ask something first." }, { status: 400 });
  }

  const base = (process.env.MISTRAL_BASE_URL || "https://api.mistral.ai/v1").replace(/\/$/, "");
  const model = process.env.MISTRAL_MODEL || "open-mistral-7b";
  const headers = {
    Authorization: `Bearer ${key}`,
    "Content-Type": "application/json",
    Accept: "text/event-stream",
  };

  const tools = buildTools(docsPages);
  const messages: Record<string, unknown>[] = [
    { role: "system", content: systemPrompt(pageLabel, docsPages) },
    ...history,
    { role: "user", content: question },
  ];

  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), 60_000);

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let sawAnyToken = false;
      let readLabel: string | null = null;
      try {
        const first = await fetch(`${base}/chat/completions`, {
          method: "POST",
          headers,
          body: JSON.stringify({
            model,
            messages,
            tools,
            tool_choice: "auto",
            temperature: 0.2,
            max_tokens: 700,
            stream: true,
          }),
          signal: ac.signal,
        });

        if (!first.ok || !first.body) {
          const detail = await first.text().catch(() => "");
          logError("assistant route: mistral error", `${first.status} ${detail}`);
          controller.enqueue(ndjson({ error: "The assistant is unreachable right now. Try again in a moment." }));
          return;
        }

        const toolCall = await streamMistralTurn(first, (delta) => {
          sawAnyToken = true;
          controller.enqueue(ndjson({ t: delta }));
        });

        if (toolCall) {
          const resolved = resolveToolContent(toolCall.toolName, toolCall.argsJson, pageContent);
          const toolContent = resolved.content;
          readLabel = resolved.label;
          controller.enqueue(ndjson({ phase: "reading", label: readLabel }));

          const followup = [
            ...messages,
            {
              role: "assistant",
              content: "",
              tool_calls: [{ id: toolCall.toolCallId, type: "function", function: { name: toolCall.toolName, arguments: toolCall.argsJson || "{}" } }],
            },
            {
              role: "tool",
              tool_call_id: toolCall.toolCallId,
              name: toolCall.toolName,
              content: toolContent,
            },
          ];

          const second = await fetch(`${base}/chat/completions`, {
            method: "POST",
            headers,
            body: JSON.stringify({ model, messages: followup, temperature: 0.2, max_tokens: 700, stream: true }),
            signal: ac.signal,
          });

          if (!second.ok || !second.body) {
            const detail = await second.text().catch(() => "");
            logError("assistant route: mistral follow-up error", `${second.status} ${detail}`);
            controller.enqueue(ndjson({ error: "The assistant is unreachable right now. Try again in a moment." }));
            return;
          }

          await streamMistralTurn(second, (delta) => {
            sawAnyToken = true;
            controller.enqueue(ndjson({ t: delta }));
          });
        }

        if (!sawAnyToken) {
          controller.enqueue(ndjson({ error: "The assistant returned an empty response. Try rephrasing." }));
        } else {
          controller.enqueue(ndjson({ done: true, readPage: !!toolCall, readLabel }));
        }
      } catch (e) {
        const aborted = e instanceof Error && e.name === "AbortError";
        logError("assistant route failed", e);
        controller.enqueue(
          ndjson({ error: aborted ? "That took too long. Try a shorter question." : "Something went wrong reaching the assistant." }),
        );
      } finally {
        clearTimeout(timer);
        controller.close();
      }
    },
    cancel() {
      clearTimeout(timer);
      ac.abort();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
