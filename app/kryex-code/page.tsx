import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import Link from "next/link";
import "../mcp-docs.css";
import "../product.css";
import Nav from "@/components/Nav";
import Footer from "@/components/Footer";
import AskAssistant from "@/components/AskAssistant";
import KryexCodeLive from "@/components/KryexCodeLive";
import Capabilities from "@/components/Capabilities";
import { WorkspaceMap, ModePicker } from "@/components/product/ProductFigures";
import * as I from "@/components/Icons";
import * as BI from "@/components/BrandIcons";
import { WEB_APP_URL, TRY_LABEL } from "@/lib/web-app";

export const metadata: Metadata = pageMeta({
  title: "Kryex Code — AI Coding Agent in Your Browser, on Windows and macOS",
  description:
    "An AI coding agent that plans, edits, runs commands, drives a browser and delegates to subagents on any model. Try it free in your browser at app.kryexlabs.com, or download it for Windows and macOS.",
  path: "/kryex-code",
  card: "The coding agent your security team will approve.",
  kicker: "Kryex Code",
});

/* ═══════════════════════════════════════════════════════════════════════
   Kryex Code — the desktop app. Every feature named here was checked
   against the shipping app (kryex-code-main: prototype/ renderer and
   app/backend/). Deliberately NOT claimed: a git/PR interface (that mode
   is hidden in the app), the hidden status bar, or voice dictation in the
   enterprise build (it ships only in the free build). The feature grid
   and the two workflow demos moved here from the home page.
   ═══════════════════════════════════════════════════════════════════════ */

const TOOLBOX = [
  { Icon: I.Globe, t: "Researches the web, with sources", d: "Searches and reads several pages in parallel, then answers with the sources cited — through the same governed path as any other connection." },
  { Icon: I.Search, t: "Drives a real browser", d: "Navigates, clicks, types, reads the page, checks the console and network requests, takes screenshots, and works across tabs." },
  { Icon: I.Folder, t: "Reads your documents", d: "Pulls the text out of PDF, Word, Excel and PowerPoint files locally, so a spec or a spreadsheet can be part of the task." },
  { Icon: I.Check, t: "Checks every edit", d: "Every file it changes is checked for broken structure before it moves on, offline." },
  { Icon: I.List, t: "Follows your project's rules", d: <>Reads standing instructions from <code>.kryex/KRYEX.md</code> (or an existing <code>AGENTS.md</code>) every turn, and keeps them up to date when you ask.</> },
  { Icon: I.Layers, t: "Sketches before it builds", d: "Renders a quick mockup or diagram inline, so you can agree on the shape before any code is written." },
];

const PROVIDERS: { name: string; Logo?: (p: { className?: string }) => React.ReactElement }[] = [
  { name: "Anthropic", Logo: BI.Anthropic },
  { name: "OpenAI", Logo: BI.OpenAI },
  { name: "Google Gemini", Logo: BI.GoogleGemini },
  { name: "Mistral", Logo: BI.MistralAI },
  { name: "DeepSeek", Logo: BI.DeepSeek },
  { name: "xAI", Logo: BI.XAI },
  { name: "Azure OpenAI", Logo: BI.Azure },
  { name: "AWS Bedrock", Logo: BI.AWS },
  { name: "OpenRouter" },
  { name: "Groq" },
  { name: "Ollama · local", Logo: BI.Ollama },
  { name: "LM Studio · local" },
  { name: "Any OpenAI-compatible endpoint" },
];

export default function KryexCodePage() {
  return (
    <>
      <Nav />
      <main id="page-content">
        <header className="pd-hero">
          <div className="wrap">
            <div className="pd-hero-head">
              <span className="pd-kicker"><I.Terminal className="ico" />Kryex Code · browser, Windows and Mac</span>
              <h1>
                The coding agent your security team will approve.{" "}
                <span className="pd-muted">Full power on the desktop, governed on every call.</span>
              </h1>
              <p className="pd-lede">
                Kryex Code plans the work, edits your code, runs commands, drives a browser, hands
                pieces to sub-agents and remembers your project — on the model you choose. Anything
                that touches a governed system is checked on the server before it runs.
              </p>
              <div className="pd-ctas">
                <a className="btn btn-primary" href={WEB_APP_URL}>
                  {TRY_LABEL}
                  <I.ArrowRight className="ico" />
                </a>
                <Link className="btn btn-outline" href="/download#windows">
                  <BI.WindowsColor className="hero-platform-ico" />
                  Download for Windows
                </Link>
                <Link className="btn btn-outline" href="/download#mac">
                  <BI.Apple className="hero-platform-ico" />
                  Download for Mac
                </Link>
              </div>
              <p className="pd-note">Opens in your browser — nothing to install. Claude Opus 5.5, Sonnet 5.5 and Haiku 5.5 included free.</p>
            </div>
            <div className="pd-stage">
              <KryexCodeLive />
            </div>
          </div>
        </header>

        <section className="pd-sec" id="workspace">
          <div className="wrap">
            <div className="pd-head">
              <span className="pd-eyebrow">The workspace</span>
              <h2 className="pd-h2">Every step the agent takes, <span className="pd-muted">visible in one workspace.</span></h2>
              <p className="pd-sub">
                The conversation sits in the middle. Around it, a dock you arrange yourself: the
                browser, a real terminal, every file it touched, the plan, background jobs,
                sub-agents and a side chat.
              </p>
            </div>
            <WorkspaceMap />
          </div>
        </section>

        <section className="pd-sec" id="modes">
          <div className="wrap pd-split">
            <div className="pd-head">
              <span className="pd-eyebrow">Permission modes</span>
              <h2 className="pd-h2">You decide how far it goes on its own.</h2>
              <p className="pd-sub">
                From asking before every action to running freely, pick the mode that fits the task.
                The mode only changes when the agent stops to ask you — what it&apos;s allowed to
                touch is still decided by your grants on the server.
              </p>
              <Link className="pd-link" href="/security#authorization">
                How modes and grants fit together <I.ArrowRight className="ico" />
              </Link>
            </div>
            <ModePicker />
          </div>
        </section>

        <Capabilities />

        <section className="pd-sec" id="toolbox">
          <div className="wrap">
            <div className="pd-head">
              <span className="pd-eyebrow">Also in the toolbox</span>
              <h2 className="pd-h2">Built for the whole job, <span className="pd-muted">not just the code.</span></h2>
            </div>
            <div className="pd-grid">
              {TOOLBOX.map(({ Icon, t, d }) => (
                <div className="pd-cell" key={t}>
                  <Icon className="ico pd-cell-ico" />
                  <span className="pd-cell-t">{t}</span>
                  <span className="pd-cell-d">{d}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="pd-sec" id="models">
          <div className="wrap pd-split">
            <div className="pd-head">
              <span className="pd-eyebrow">Any model</span>
              <h2 className="pd-h2">Start on free models. <span className="pd-muted">Bring your own whenever you like.</span></h2>
              <p className="pd-sub">
                Claude Opus 5.5, Sonnet 5.5 and Haiku 5.5 are included free, plus GPT, Gemini, Qwen Coder, Mistral and more, with no API
                key needed. Or add your own key for 20+
                providers, point it at your company&apos;s endpoint, or run fully local with Ollama
                or LM Studio. Kryex never marks up your provider&apos;s bill.
              </p>
              <Link className="pd-link" href="/docs/en/bring-your-own-model">
                Bring your own model <I.ArrowRight className="ico" />
              </Link>
            </div>
            <div className="pd-chips" style={{ marginTop: 6 }}>
              {PROVIDERS.map(({ name, Logo }) => (
                <span className="pd-chip" key={name}>
                  {Logo && <Logo />}
                  {name}
                </span>
              ))}
            </div>
          </div>
        </section>

        <section className="pd-sec" id="governed">
          <div className="wrap pd-split">
            <div className="pd-head">
              <span className="pd-eyebrow">Governed by default</span>
              <h2 className="pd-h2">It asks for access. <span className="pd-muted">It never takes it.</span></h2>
              <p className="pd-sub">
                Databases, MCP tools, the browser and web research all go through your
                organization&apos;s grants. When the agent needs more, it asks — and waits.
              </p>
            </div>
            <ul className="pd-bul" style={{ marginTop: 6 }}>
              <li><strong>Requests access in the conversation.</strong> READ, WRITE or ADMIN on a database, a browser or an MCP tool, with the reason attached, straight to an admin.</li>
              <li><strong>Waits on held calls.</strong> When a tool needs approval, the agent follows it live and continues the moment an admin approves.</li>
              <li><strong>Never holds the keys.</strong> Credentials for governed systems stay on the server; the app only sends which tool and which arguments.</li>
              <li><strong>Keeps a local record.</strong> What the agent did on your machine is written to a local audit trail, alongside the server&apos;s own log.</li>
              <li>
                <Link href="/kryex-admin">See what admins control in Kryex Admin</Link>
              </li>
            </ul>
          </div>
        </section>

        <section className="pd-sec" id="platforms">
          <div className="wrap">
            <div className="pd-head">
              <span className="pd-eyebrow">Platforms</span>
              <h2 className="pd-h2">In your browser, or on your desktop. <span className="pd-muted">The same Kryex Code.</span></h2>
            </div>
            <div className="pd-grid four">
              <a className="pd-cell" href={WEB_APP_URL}>
                <I.Globe className="ico pd-cell-ico" />
                <span className="pd-cell-t">In your browser</span>
                <span className="pd-cell-d">Open app.kryexlabs.com and sign in — nothing to install. Your work runs on your own private cloud machine and stays there until you delete it.</span>
              </a>
              <div className="pd-cell">
                <BI.WindowsColor className="pd-cell-ico" />
                <span className="pd-cell-t">Windows</span>
                <span className="pd-cell-d">A 64-bit installer where you choose the install folder. Everything it needs comes bundled.</span>
              </div>
              <div className="pd-cell">
                <BI.Apple className="pd-cell-ico" />
                <span className="pd-cell-t">macOS</span>
                <span className="pd-cell-d">One universal app for both Apple Silicon and Intel Macs.</span>
              </div>
              <div className="pd-cell">
                <I.Server className="ico pd-cell-ico" />
                <span className="pd-cell-t">Managed by your organization</span>
                <span className="pd-cell-d">In an enterprise deployment, IT can point every machine at your own Kryex Server through MDM — Intune, Jamf or Group Policy. (The browser version isn&apos;t part of Enterprise.)</span>
              </div>
            </div>
          </div>
        </section>

        <section className="pd-close">
          <div className="wrap">
            <h2 className="pd-h2">Try it now. <span className="pd-muted">Free, in your browser.</span></h2>
            <div className="pd-ctas">
              <a className="btn btn-primary" href={WEB_APP_URL}>
                {TRY_LABEL}
                <I.ArrowRight className="ico" />
              </a>
              <Link className="btn btn-outline" href="/download">
                <I.Download className="ico" />
                Download for Windows or Mac
              </Link>
            </div>
            <p className="pd-note"><Link href="/enterprise">Kryex for a team or a regulated company →</Link></p>
          </div>
        </section>
      </main>
      <Footer />
      <AskAssistant pageLabel="Kryex Code" />
    </>
  );
}
