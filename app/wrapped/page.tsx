import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { readFileSync } from "fs";
import path from "path";
import { pageMeta } from "@/lib/seo";
import "./wrapped.css";
import Nav from "@/components/Nav";
import Footer from "@/components/Footer";
import WrappedCopy from "@/components/WrappedCopy";
import * as I from "@/components/Icons";

/* Agent Wrapped: a free, Spotify-Wrapped-style card of how someone builds with
   AI coding agents. The prompt (public/wrapped/agent-wrapped-prompt.md) embeds
   a stdlib-only Python script (public/wrapped/agent_wrapped.py) that reads the
   local Kryex Code / Claude Code / Codex / Cursor / Gemini CLI / opencode history, counts,
   and draws the card -- so every card looks the same whichever model runs it.
   Nothing is uploaded. Source of both files: the Kryex sprint folder
   agent-wrapped/ (MASTER-PROMPT.md, agent_wrapped.py). Read at build time. */
export const dynamic = "force-static";

const PROMPT = readFileSync(path.join(process.cwd(), "public", "wrapped", "agent-wrapped-prompt.md"), "utf8");
const INSTRUCTIONS = PROMPT.slice(0, PROMPT.indexOf("```python")).trim();
const SCRIPT_BLOCK = PROMPT.slice(PROMPT.indexOf("```python"));
const SCRIPT_LINES = SCRIPT_BLOCK.slice(SCRIPT_BLOCK.indexOf("\n") + 1, SCRIPT_BLOCK.lastIndexOf("```")).trimEnd().split("\n").length;

export const metadata: Metadata = pageMeta({
  title: "Agent Wrapped 2026: Your Year With AI Coding Agents | Kryex",
  description:
    "Spotify Wrapped for how you build with AI coding agents. Paste one prompt into Kryex Code, Claude Code, Codex, Cursor, Gemini CLI or opencode and get a card to share. Runs on your computer, nothing uploaded, free.",
  path: "/wrapped",
  card: "Your year with AI agents, wrapped.",
  kicker: "Agent Wrapped 2026",
});

const TOOLS = [
  { name: "Kryex Code", how: "Desktop app. Start a Code session in any folder, paste, and approve when it runs Python. Kryex Web runs in the cloud, so use the desktop app." },
  { name: "Claude Code", how: "Terminal, desktop app, VS Code or JetBrains. Start a session in any folder, paste, and approve when it runs Python." },
  { name: "Codex", how: "CLI or app. Paste into a new session and approve the commands it asks to run." },
  { name: "Cursor", how: "Use the chat in Agent mode, not Ask. Click Run when it wants the terminal." },
  { name: "Gemini CLI", how: "Paste it and approve the shell command." },
  { name: "opencode", how: "Paste it and approve the bash command." },
  { name: "Browser chats", how: "ChatGPT, Claude.ai and Gemini on the web can't see your computer, so they can't read your history. Use one of the tools above." },
];

const ARCHETYPES = [
  { name: "The Orchestrator", tag: "You don't prompt. You run a team.", rule: "4 or more agent sessions running at once" },
  { name: "The Shipper", tag: "Ideas in, commits out.", rule: "300+ commits this year" },
  { name: "The Night Owl", tag: "Your best work ships after midnight.", rule: "30%+ of prompts between midnight and 5 AM" },
  { name: "The Marathoner", tag: "Long sessions. Deep focus.", rule: "A single session with 8+ hours of work" },
  { name: "The Novelist", tag: "Your prompts come with a backstory.", rule: "Average prompt of 100+ words" },
  { name: "The Sprinter", tag: "Few words. Big results.", rule: "Average prompt of 12 words or fewer" },
  { name: "The Builder", tag: "Steady hands, real progress.", rule: "Everyone else, shipping steadily" },
];

const FAQ = [
  { q: "What do I need?", a: "A coding agent on your computer and Python 3.8 or newer (Mac and Linux usually have it; on Windows get it from python.org). Chrome or Edge saves the card as a PNG; without them you get an HTML file to screenshot." },
  { q: "Which dates does it cover?", a: "This calendar year. Ask your agent to add --all-time to count everything." },
  { q: "How are commits counted?", a: "Commits made this year under your git name or email, on any branch, in the repos where your agent sessions ran. Each commit counts once." },
  { q: "What are \"hours with agents\"?", a: "Clock time with at least one agent session active, in ten-minute steps. Parallel sessions aren't added up twice." },
  { q: "How are peak hours worked out?", a: "The three hours in a row when you sent the most prompts, in your computer's time zone, counted across every agent you use." },
  { q: "It says no history was found.", a: "Run it on the computer where you use your coding agent. It reads the standard history folders, and honours CLAUDE_CONFIG_DIR and CODEX_HOME if you moved them." },
  { q: "Can I change what's on the card?", a: "You choose the name and whether your go-to prompt is shown. The numbers come straight from your history, so they aren't editable." },
];

export default function WrappedPage() {
  return (
    <>
      <Nav />
      <main id="page-content" className="aw">
        <section className="aw-hero">
          <div className="wrap aw-hero-grid">
            <div>
              <div className="aw-label">Agent Wrapped · 2026</div>
              <h1>Your year with AI agents, <span className="aw-dim">wrapped.</span></h1>
              <p className="aw-sub">
                Spotify Wrapped for how you build with coding agents. Paste one prompt into your agent and get a card
                to share: your archetype, commits, prompts, hours, peak hours and your go-to prompt.
              </p>
              <div className="aw-ctas">
                <WrappedCopy text={PROMPT} />
                <a className="btn btn-outline" href="#how">How it works</a>
              </div>
              <ul className="aw-facts">
                <li>Kryex Code, Claude Code, Codex, Cursor, Gemini CLI and opencode</li>
                <li>Runs 100% on your computer</li>
                <li>Free, about 5 minutes</li>
              </ul>
            </div>
            <figure className="aw-card">
              <Image src="/wrapped/example-card-2026.png" alt="Example Agent Wrapped card: The Orchestrator, 1,366 commits shipped, 5,423 prompts, 767 hours with agents, peak hours 11 PM to 2 AM" width={1080} height={1350} sizes="(max-width: 900px) 92vw, 440px" priority />
              <figcaption>Example: Deepak, Kryex Labs</figcaption>
            </figure>
          </div>
        </section>

        <section className="aw-section" id="how">
          <div className="wrap">
            <div className="aw-label">How it works</div>
            <h2>Three steps. <span className="aw-dim">One prompt for every tool.</span></h2>
            <ol className="aw-steps">
              <li>
                <span className="aw-num">01</span>
                <h3>Copy the prompt</h3>
                <p>It carries a small Python script that does the counting and draws the card, so every card looks right whichever model runs it.</p>
                <WrappedCopy text={PROMPT} label="Copy the prompt" className="btn btn-outline btn-sm" />
              </li>
              <li>
                <span className="aw-num">02</span>
                <h3>Paste it into your coding agent</h3>
                <p>It asks for the name to show, then reads your agents&apos; local history. Big histories take a few minutes.</p>
              </li>
              <li>
                <span className="aw-num">03</span>
                <h3>Share your card</h3>
                <p>You get a 1080×1350 card for LinkedIn and Instagram posts and a 1080×1920 one for stories. Post it with #AgentWrapped.</p>
              </li>
            </ol>

            <div className="aw-tools">
              {TOOLS.map((t) => (
                <div className={`aw-tool${t.name === "Browser chats" ? " aw-tool-muted" : ""}`} key={t.name}>
                  <div className="aw-tool-name">{t.name}</div>
                  <p>{t.how}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="aw-section">
          <div className="wrap">
            <div className="aw-label">The archetypes</div>
            <h2>Which one are you? <span className="aw-dim">The first that fits is yours.</span></h2>
            <ul className="aw-arch">
              {ARCHETYPES.map((a) => (
                <li key={a.name}>
                  <span className="aw-arch-name">{a.name}</span>
                  <span className="aw-arch-tag">{a.tag}</span>
                  <span className="aw-arch-rule">{a.rule}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="aw-section">
          <div className="wrap">
            <div className="aw-label">Private by design</div>
            <h2>Your history never leaves <span className="aw-dim">your computer.</span></h2>
            <div className="aw-privacy">
              <div>
                <I.Lock className="ico" />
                <h3>Nothing is uploaded</h3>
                <p>The script never connects to the internet. Not to us, not to anyone. The card is made on your machine.</p>
              </div>
              <div>
                <I.Check className="ico" />
                <h3>Counts only</h3>
                <p>The card shows numbers. The one piece of text is your most repeated short prompt, and you can turn it off.</p>
              </div>
              <div>
                <I.Code className="ico" />
                <h3>Read it first</h3>
                <p>The whole script is in the prompt and below. It reads Kryex Code&apos;s sessions, ~/.claude/projects, ~/.codex/sessions, ~/.gemini/tmp, Cursor&apos;s state.vscdb and opencode&apos;s database.</p>
              </div>
            </div>
          </div>
        </section>

        <section className="aw-section" id="prompt">
          <div className="wrap">
            <div className="aw-prompt-head">
              <div>
                <div className="aw-label">The prompt</div>
                <h2>Copy all of it, <span className="aw-dim">script included.</span></h2>
              </div>
              <WrappedCopy text={PROMPT} />
            </div>
            <pre className="aw-pre" tabIndex={0}>{INSTRUCTIONS}</pre>
            <details className="aw-script">
              <summary>Show the script ({SCRIPT_LINES} lines of Python, standard library only)</summary>
              <pre className="aw-pre aw-pre-code" tabIndex={0}>{SCRIPT_BLOCK}</pre>
            </details>
            <p className="aw-downloads">
              Or download them: <a href="/wrapped/agent-wrapped-prompt.md" download>the prompt (.md)</a> ·{" "}
              <a href="/wrapped/agent_wrapped.py" download>the script (.py)</a>
            </p>
          </div>
        </section>

        <section className="aw-section">
          <div className="wrap aw-faq-grid">
            <div>
              <div className="aw-label">Questions</div>
              <h2>Good to know.</h2>
            </div>
            <dl className="aw-faq">
              {FAQ.map((f) => (
                <div key={f.q}>
                  <dt>{f.q}</dt>
                  <dd>{f.a}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <section className="aw-section aw-end">
          <div className="wrap">
            <p>
              Agent Wrapped is a free project from Kryex Labs. We build <Link href="/kryex-code">Kryex Code</Link>, a coding
              agent that works with any model.
            </p>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
