import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import * as I from "@/components/Icons";
import DocsPageHead from "@/components/DocsPageHead";
import DocsCaseStudy from "@/components/DocsCaseStudy";

export const metadata: Metadata = pageMeta({
  title: "Context Management for Long Coding Sessions — Kryex Docs",
  description:
    "Auto-compression, editable working memory, cross-model context migration, and finding each model's real context limit instead of guessing.",
  path: "/docs/en/context-intelligence",
  kicker: "Docs",
});

export default function ContextIntelligence() {
  return (
    <>
      <DocsPageHead
        icon={I.Bell}
        kicker="What's New"
        title="A session that survives running out of room."
        lede="Long agentic sessions accumulate tool calls, file contents, and command output until the model's context window fills. Kryex's context engine is built to make that failure structurally rare, and — when it does happen — transparent and correctable rather than invisible. Five real capabilities, each a case study below: not an eight-line paragraph, the actual problem, how Kryex solves it, and what it means in practice."
      />

      <h2 id="the-problem">The problem in practice</h2>
      <p>
        Once a model&apos;s context window fills, either the call fails outright, or — with a
        naive approach — the oldest turns get silently dropped, often taking the very instruction
        the developer gave at the start of the task with them. Every one of the capabilities below
        exists to make that specific failure mode either not happen, or be visibly recoverable when
        it does.
      </p>

      <h2 id="context-finder">Context Finder — no guessed limits, no arbitrary ceiling</h2>
      <DocsCaseStudy
        title="Every AI coding agent has to answer one question: how much context can this model actually hold?"
        problem={
          <>
            Almost every agent tool answers this with a single hardcoded number — a generic
            &ldquo;200K context limit&rdquo; applied to every model, regardless of what that model
            actually supports. That number is either wrong or wasteful: a model that genuinely
            supports 300K or 350K tokens gets throttled at 200K for no reason, losing real capacity
            the developer is paying for and the model can actually use. A model that&apos;s weaker
            than assumed fails unexpectedly once the real ceiling is hit, because the agent never
            found out where that ceiling actually was.
          </>
        }
        solution={
          <>
            Kryex doesn&apos;t set a fixed limit and doesn&apos;t guess. It resolves the{" "}
            <em>effective</em> context window for whichever model is active through a layered
            strategy: an explicit administrator- or user-set override takes precedence if one
            exists; otherwise Kryex uses what it has actually calibrated from real observed
            failures for that specific model (see Discovery mode below — the model itself tells
            Kryex where its real ceiling is, the first time it&apos;s pushed there); and only when
            neither is available does it fall back to a conservative static default. The ceiling is{" "}
            <strong>discovered</strong>, not assumed.
          </>
        }
        example="Two developers on the same team use different models — one on a 200K-context model, one on a 350K-context model Kryex hasn't seen before. Kryex doesn't cap the second developer's model at 200K just because that's a common industry number. It lets that session run until it either observes the model's real behavior or has an explicit calibration for it, and compresses at roughly 70% of the model's actual window from then on — not an arbitrary shared ceiling applied to every model regardless of what it can really do."
        impact="No developer is throttled below what their model can actually do, and no session fails on a model whose real limit was never verified. The ceiling reflects the model, not a guess about the model."
      />

      <h2 id="compression-modes">How the ceiling gets used: three compression modes</h2>
      <p>
        Once Kryex knows (or is finding out) a model&apos;s real ceiling, it runs a calibrated,
        three-mode compression policy rather than compressing on a fixed schedule.
      </p>
      <div className="docs-role-grid" style={{ gridTemplateColumns: "1fr" }}>
        <div className="docs-role">
          <h3>Discovery mode</h3>
          <p>
            For a model Kryex hasn&apos;t yet observed the real failure point of, it doesn&apos;t
            pre-emptively compress at all — it lets the conversation grow until the model itself
            reports a genuine token-limit error. That real failure <em>is</em> the calibration
            signal for every session after it.
          </p>
        </div>
        <div className="docs-role">
          <h3>Calibrated mode</h3>
          <p>
            Once a real ceiling has been observed, compression triggers pre-emptively at roughly
            70% of that model&apos;s effective context window — comfortably before the hard limit,
            so the developer never sees the failure at all in normal use.
          </p>
        </div>
        <div className="docs-role">
          <h3>Force mode</h3>
          <p>
            If a call fails anyway, the emergency-recovery path forces a compression pass
            immediately, escalating aggressiveness on repeated failures — half the recent
            conversation kept verbatim, then a quarter, then a tenth — so one insufficiently
            aggressive pass doesn&apos;t fail the same way twice.
          </p>
        </div>
      </div>
      <p>
        A hard kill switch (<code>KRYEX_DISABLE_COMPRESSION</code>) exists for administrators who
        want this off entirely. When compression runs, it never cuts mid-tool-cycle — the cutoff
        snaps to a clean conversational boundary so a tool call is never separated from its result
        — and it auto-pins the developer&apos;s most recent instruction before compressing, so the
        agent never loses sight of what it&apos;s currently doing.
      </p>

      <h2 id="adaptive-tools">Tool definitions scale to the model too</h2>
      <p>
        The conversation isn&apos;t the only thing competing for context — every tool&apos;s full
        schema does too, and a large tool surface can burn a meaningful slice of a small model&apos;s
        window before a single real token of conversation exists. Kryex loads tool definitions
        adaptively rather than dumping the whole catalog in up front: <code>always</code> keeps a
        tool&apos;s schema loaded, <code>on_demand</code> loads it only when the agent actually
        reaches for it, and <code>auto</code> decides per tool based on the model&apos;s own real
        calibrated window (see Context Finder above). A local semantic search (
        <code>search_tools</code>) means a paraphrased request still finds the right tool even when
        its full definition isn&apos;t currently loaded — nothing is lost by not loading everything
        by default.
      </p>

      <h2 id="editable-memory">Editable working memory</h2>
      <DocsCaseStudy
        title="The agent's summary of its own past work can be wrong — and normally, nobody can fix that"
        problem="Once a long session gets compressed, the agent's understanding of everything before the cutoff is only as good as its own summary of it. If that summary drifted from what actually happened or what actually matters, every later step in the session inherits that mistake — and in most agent tools, there's no way to correct it. The agent just keeps silently misremembering its own earlier work."
        solution="The compressed summary in Kryex isn't a black box. It's stored, versioned per compression round, and editable by the developer directly. A full compression history is kept per session, so a developer can inspect exactly what any given round condensed, and correct it if the agent got it wrong."
        example="An agent compresses a session and summarizes 'refactored the auth module to use JWT' — but the actual decision was to keep JWT for one legacy endpoint and switch everything else to session cookies. The developer edits the summary directly. Every subsequent step in the session runs against the corrected version, not the agent's original (wrong) one."
        impact="The single most common failure mode in long-running agent sessions — the agent quietly misremembering its own earlier work — has an actual fix, not just a hope that the summary was right."
      />

      <h2 id="cross-model-migration">Cross-model context migration</h2>
      <DocsCaseStudy
        title="Switching models mid-task shouldn't mean starting over"
        problem="A developer mid-session realizes a cheaper, faster, or more capable model would serve the rest of the task better — but in most tools, changing the active model means losing the conversation, because the new model's context window doesn't match the old one, and there's no mechanism to reconcile that."
        solution="A developer can swap the active model mid-session — for example, moving from a 200K-context model to one with a 32K window — and the session survives the swap. The context engine resizes the compression to fit the new model's actual window rather than failing outright or silently truncating, and anything the developer pinned stays intact through the transition."
        example="A developer starts a large refactor on a high-context model to explore the whole codebase, then switches to a smaller, cheaper model to grind through the mechanical part of the change once the plan is set. The session — and everything pinned in it — carries over."
        impact="The model becomes a configuration choice made per-task, not a one-way door a developer is locked into because of accumulated conversation history. This is called out in the product's own competitive positioning as a capability that exists nowhere else in the market today."
      />

      <div className="docs-callout">
        <I.Check className="ico" />
        <p>
          All four of these work together: Context Finder decides the real ceiling, the three
          compression modes manage it, editable memory keeps what survives accurate, and
          cross-model migration means none of it is lost if the model itself changes mid-session.
        </p>
      </div>
    </>
  );
}
