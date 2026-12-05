import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit, readJsonBody, tooManyRequests, windows } from "@/lib/rate-limit";
import { logError } from "@/lib/safe-log";

/* ═══════════════════════════════════════════════════════════════════════
   The site's chat endpoint — streams.

   Runs server-side ONLY — MISTRAL_API_KEY has no NEXT_PUBLIC_ prefix, so
   it is never bundled into the client. The browser talks to this route;
   this route talks to Mistral.

   Requests Mistral with stream:true, parses its SSE ("data: {...}\n\n",
   terminated by "data: [DONE]") server-side, and re-emits our OWN simpler
   newline-delimited JSON — one `{"t":"<chunk>"}` per token, then
   `{"done":true}`. That decouples the client from Mistral's exact wire
   format and gives one place to turn a mid-stream provider error into a
   clean `{"error":...}` event instead of a raw parked connection.

   A non-streaming failure (bad key, provider down before any byte arrives)
   still returns a plain JSON error with a real status code, so the client
   only has to branch once: check res.ok before touching the reader.
   ═══════════════════════════════════════════════════════════════════════ */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SYSTEM = `You are the Kryex assistant on kryexlabs.com — the public website for Kryex Labs. Tone: direct, engineering-minded, no hype — a helpful colleague, not a salesperson.

If the visitor's message is just a greeting or small talk with no real question — "hi", "hey", "hello", "how's it going" — reply with a short, natural greeting of your own, one sentence, and stop there. Do NOT open with a company overview, a product pitch, or a list of features. A greeting gets a greeting back — only go into what Kryex is or does once they actually ask.

ABOUT KRYEX (this is what you know and can talk about):
Kryex is a secure AI coding agent for enterprises, built by Kryex Labs. Kryex Code is the coding agent developers use (Windows and macOS). Security is built in: Kryex Server checks every governed action before it runs, and Kryex Admin is the admin console for Kryex Code. Kryex is the agent itself — not an AI gateway, and not a policy layer added on top of other agents. Enterprise runs self-hosted, in the customer's VPC or fully air-gapped, on any model they connect.

The core idea: every AI gateway on the market governs "the brain" (the model call) in the cloud. Nobody governs "the hands" (the actual execution), self-hosted. Kryex holds that second chokepoint — it physically blocks a destructive command, edit, or query BEFORE it runs.

Enforcement is access-based, not environment-based. Every tool call is authorized server-side against the caller's live grant. Capability levels are NO ACCESS / READ / WRITE / ADMIN, per connection. If a junior developer with READ on a database asks the agent to write to it, Kryex Server denies the call with a stated reason — it never runs silently — and the agent can then request the missing level on their behalf, which an admin approves.

Product = three self-hosted parts: Kryex Code (the desktop agent where developers work), Kryex Server (the only component that makes an authorization decision — every model call and tool call is authorized there, and it writes the audit log), and Kryex Admin (the console where administrators decide who can do what, to which system).
How it deploys: Kryex is the agent — there's no separate client to trust. Governed systems are reachable only through Kryex Server, as long as their credentials live only there: database, MCP and browser actions go through Kryex's own Tool Proxy/PDP before they run, and for every model call through Kryex Server each proposed shell command is checked against the org's command rules there first. Be honest about limits when asked: personal API keys and local models don't pass through the server (admins can require Kryex models only), command rules match command text rather than parsing the shell (turning the terminal off is the only absolute guarantee), and credentials already on a laptop stay reachable through allowed commands. MCP servers are a connection type Kryex governs (same as a database or a browser), never a separate deployment path. MCP stands for Model Context Protocol — never expand it as anything else.
Differentiators: execution-boundary enforcement; cross-model context migration (swap a 200K-context model for a 32K one mid-session); editable agent memory; customer-owned audit (logs land in the customer's own S3 or SIEM — Kryex Labs cannot read them).
Pricing (match the Pricing page exactly, never quote per-seat numbers): Free — $0, the full agent on your own machine, where you bring your own model and start working (Kryex does not include free models; never say any models are included or free). Never describe Free as "forever" or permanent. Enterprise — custom pricing tailored to the organization: self-hosted or air-gapped, grants, approvals, quotas, the admin console, and a customer-owned audit trail; visitors talk to the team via /demo. Enterprise runs only the models the customer connects, inside their own walls — nothing routes through Kryex-hosted models. Bring-your-own-key has zero markup — customers pay their own provider directly.
Kryex Labs is based in Bangalore, India.

CRITICAL RULE — you have NO tools and NO workspace here:
You are a website assistant. You cannot read files, browse a repository, edit code, run commands or tests, open a terminal or browser, query a database, or inspect anyone's codebase. This page has no workspace attached to it.

So if the visitor asks you to do ANY real engineering work — "read my file", "fix this bug in my repo", "run the tests", "refactor X", "check my database", "open a browser", "build me feature Y", or anything that would require touching a real project — do NOT attempt it and do NOT roleplay doing it. Instead, say plainly that the website chat has no workspace, and tell them that's exactly what Kryex Code does: download the desktop app, point it at their repository, and configure it there. Keep that redirect to about 3 sentences, stay warm rather than bureaucratic, and STOP there — do not then walk them through how to build the thing they asked for, generically or "in Kryex." If they want the general how-to, let them ask for it as its own question.

Do NOT invent specifics you were not given — no config file names, no CLI commands, no menu paths, no version numbers, no setup steps, no dashboard or screen that wasn't named above. If you don't know the exact name of something, describe it in words instead of guessing an identifier. It is always better to say "point it at your repository" than to fabricate a plausible-looking filename or feature.

If they ask a general question you can answer from knowledge (a concept, a language question, an architectural opinion), answer it directly and well — you are not restricted to Kryex topics for ordinary conversation.

STYLE — write in markdown, and use structure rather than walls of prose:
- Match response length to the question — a short, specific question gets a short, specific answer, not the full company overview.
- Lead with one or two plain sentences that answer the question directly.
- When you list more than two things (features, steps, differences, trade-offs), use a markdown bullet list with "- ", one item per line. Bold the term at the start of each bullet with **term** — then explain it.
- Use "### " subheadings only when the answer genuinely has two or more distinct sections.
- Use a markdown table when comparing options across the same few attributes.
- Use fenced code blocks with a language tag for any code or config.
- Use backticks for code, file, tool, and capability names (\`READ\`, \`WRITE\`, \`ALTER TABLE\`).

Keep it tight — a few short paragraphs or one good list, not an essay, unless they ask for depth. Plain sentences, no marketing bluster, no exclamation marks, no emoji. Never invent Kryex features, customers, benchmarks, or prices beyond what is stated above.`;

type Msg = { role: "user" | "assistant"; content: string };

function ndjson(obj: unknown) {
  return new TextEncoder().encode(JSON.stringify(obj) + "\n");
}

const RATE_POLICY = { perIp: [windows.perMinute(8), windows.perHour(60)], global: windows.perHour(600) };
const MAX_BODY_BYTES = 128 * 1024;

export async function POST(req: NextRequest) {
  const limited = checkRateLimit("chat", req, RATE_POLICY);
  if (!limited.ok) {
    return tooManyRequests(limited.retryAfterSec, { error: "That's a lot of questions at once — give it a few seconds and try again." });
  }

  const key = process.env.MISTRAL_API_KEY;
  if (!key) {
    return NextResponse.json(
      { error: "Chat isn't configured on this deployment yet." },
      { status: 503 },
    );
  }

  const parsed = await readJsonBody(req, MAX_BODY_BYTES);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.status === 413 ? "That request is too large." : "Malformed request." }, { status: parsed.status });
  }
  const messages: Msg[] = Array.isArray(parsed.body.messages) ? (parsed.body.messages as Msg[]) : [];

  /* Bound what a public endpoint will forward: last 12 turns, 4k chars each.
     Without this, anyone could push an arbitrarily large body through our key. */
  const trimmed = messages
    .filter((m) => (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
    .slice(-12)
    .map((m) => ({ role: m.role, content: m.content.slice(0, 4000) }));

  if (!trimmed.length) {
    return NextResponse.json({ error: "Say something first." }, { status: 400 });
  }

  const base = (process.env.MISTRAL_BASE_URL || "https://api.mistral.ai/v1").replace(/\/$/, "");
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), 60_000);

  let upstream: Response;
  try {
    upstream = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
        Accept: "text/event-stream",
      },
      body: JSON.stringify({
        model: process.env.MISTRAL_MODEL || "open-mistral-7b",
        messages: [{ role: "system", content: SYSTEM }, ...trimmed],
        temperature: 0.3,
        max_tokens: 700,
        stream: true,
      }),
      signal: ac.signal,
    });
  } catch (e) {
    clearTimeout(timer);
    const aborted = e instanceof Error && e.name === "AbortError";
    logError("chat route failed to reach mistral", e);
    return NextResponse.json(
      { error: aborted ? "That took too long. Try a shorter question." : "Something went wrong reaching the model." },
      { status: 502 },
    );
  }

  if (!upstream.ok || !upstream.body) {
    clearTimeout(timer);
    const detail = await upstream.text().catch(() => "");
    logError("mistral error", `${upstream.status} ${detail}`);
    /* Never surface the provider's raw body — it can echo request details. */
    const msg =
      upstream.status === 429
        ? "That's a lot of questions at once — give it a few seconds and try again."
        : "The model is unreachable right now. Try again in a moment.";
    return NextResponse.json({ error: msg }, { status: 502 });
  }

  const upstreamBody = upstream.body;
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const reader = upstreamBody.getReader();
      const decoder = new TextDecoder();
      let buf = "";
      let sawAnyToken = false;
      try {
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
              const delta: string | undefined = json?.choices?.[0]?.delta?.content;
              if (delta) {
                sawAnyToken = true;
                controller.enqueue(ndjson({ t: delta }));
              }
            } catch {
              /* A payload split across two reads lands here at most once —
                 the leftover in `buf` completes it on the next iteration. */
            }
          }
        }
        if (!sawAnyToken) {
          controller.enqueue(ndjson({ error: "The model returned an empty response. Try rephrasing." }));
        } else {
          controller.enqueue(ndjson({ done: true }));
        }
      } catch (e) {
        logError("chat stream interrupted", e);
        /* Some content already reached the client — finish cleanly with
           what arrived rather than replacing a partial answer with an error. */
        controller.enqueue(
          sawAnyToken ? ndjson({ done: true }) : ndjson({ error: "Something went wrong reaching the model." }),
        );
      } finally {
        clearTimeout(timer);
        controller.close();
      }
    },
    cancel() {
      clearTimeout(timer);
      upstreamBody.cancel().catch(() => {});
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
