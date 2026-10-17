import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import Link from "next/link";
import * as I from "@/components/Icons";
import DocsPageHead from "@/components/DocsPageHead";
import DocsCaseStudy from "@/components/DocsCaseStudy";

export const metadata: Metadata = pageMeta({
  title: "Memory and Project Instructions for Kryex Code — Kryex Docs",
  description:
    "Standing rules loaded every turn, corrections that outlive the session that gave them, and a real record of what's already been tried and failed.",
  path: "/docs/en/memory",
  kicker: "Docs",
});

export default function Memory() {
  return (
    <>
      <DocsPageHead
        icon={I.Brain}
        kicker="Memory"
        title="It doesn't restart from zero every session."
        lede="Two different jobs, kept as separate systems on purpose: standing project instructions describe how the agent should behave, loaded automatically every single turn with no request needed. Everything else on this page is what the agent has actually learned from working in a given repository — corrections it's been given, and failures it's already run into — carried forward into every future session against that same project, not just remembered for the rest of today's conversation."
      />

      <h2 id="project-instructions">Standing project instructions</h2>
      <p>
        A project can carry its own rules file — checked in this order, first match wins:{" "}
        <code>KRYEX.md</code>, <code>AGENTS.md</code>, or <code>.kryexrules</code>, so a
        repository already using a different agentic tool&apos;s convention is picked up with
        zero setup. Capped at 8,000 characters, with a clear truncation note if a file runs
        longer than that.
      </p>
      <div className="docs-role-grid">
        <div className="docs-role">
          <h3>Global</h3>
          <p>One file, machine-wide — how you always want things done, in every repository. Edited from Settings.</p>
        </div>
        <div className="docs-role">
          <h3>Root</h3>
          <p>The active repository&apos;s own file, loaded into every turn&apos;s system prompt for that project.</p>
        </div>
        <div className="docs-role">
          <h3>Nested</h3>
          <p>A subdirectory can carry its own instructions, applied only when a change actually touches that subtree — the closest file to the change wins, same &ldquo;more specific wins&rdquo; rule <Link href="/docs/en/skills#precedence">Skills</Link> use.</p>
        </div>
      </div>
      <p>
        Global and root instructions are both applied at once, unconditionally — one is
        machine-wide habits, the other is this project&apos;s own conventions, and neither
        overrides the other. Editing the file — by hand or by asking the agent to update it — is
        not a special write path: it goes through the identical approval gate as any other file
        change, so a rule can&apos;t be silently rewritten without the same sign-off a normal
        edit requires.
      </p>

      <h2 id="remembered-corrections">Remembered corrections</h2>
      <DocsCaseStudy
        title="A correction given once should hold for every session after it, not just the rest of today's conversation"
        problem="An agent told 'don't do X' mid-session behaves correctly for the rest of that conversation — and then forgets entirely the next time anyone opens a new session against the same project, repeating the exact same mistake a second, third, or tenth time."
        solution="Every real denial paired with feedback on a gated action is recorded as a durable, per-project rule, and re-applied to every future turn against that same project, in every session — not just the one it happened in. Short, non-generalizable feedback ('no', 'cancel') is filtered out rather than stored, and the same correction given twice reinforces one entry instead of piling up duplicates."
        example="A developer denies a write with the feedback 'never touch the migrations folder directly — always go through the migration tool.' Weeks later, in a brand-new session, the agent reaches for the same folder directly and is redirected before it happens, without anyone having to repeat the correction."
        impact="A team's accumulated corrections become durable, project-scoped behavior — genuinely learned, not re-taught every time someone opens a new conversation."
      />
      <p>
        Capped at 30 rules per project, with the least-reinforced rule evicted first if the cap
        is reached — a correction given once and never repeated ages out before one the team
        keeps needing to reinforce.
      </p>

      <h2 id="failed-attempts">It doesn't retry a strategy already proven not to work</h2>
      <DocsCaseStudy
        title="A genuinely new session shouldn't blindly repeat a failure a previous session already exhausted"
        problem="Long agentic sessions can get stuck repeating the same failing approach. Even when a session eventually recovers or the developer starts over, a brand-new conversation against the same project has no memory of what was already tried and confirmed not to work — and can walk straight back into it."
        solution="When the same failure genuinely recurs enough times to be a confirmed dead end — not a one-off — it's recorded per project, and every future session against that project, new conversation or not, carries the same warning in its own context from the start."
        example="One session spends real time discovering that a particular build flag conflicts with the project's config and consistently fails. A completely separate, later session — no shared history, no shared memory of that conversation — starts already aware of the dead end, and doesn't have to rediscover it the hard way."
        impact="A confirmed failure is learned once, for the project, not re-learned by every future session that happens to wander into the same corner."
      />
      <p>
        Capped at 20 recorded failures per project, oldest and least-relevant evicted first.
      </p>

      <h2 id="checkpoints">Checkpoints before anything risky</h2>
      <p>
        Before a genuinely risky action — a destructive edit, delegating a subtask — the agent
        saves a snapshot of what it was about to do and why. If it later gets stuck, recovery
        doesn&apos;t mean continuing to feed the model an already-polluted, stuck trajectory: it
        reinjects the original goal into a clean context alongside that checkpoint&apos;s own
        reason, so the agent restarts from a clear, correct understanding of what it was
        actually trying to do — not from whatever confusion accumulated while it was stuck.
      </p>

      <div className="docs-callout">
        <I.Alert className="ico" />
        <p>
          <strong>Stated honestly:</strong> these are real, structural mechanisms for two
          specific, documented recurring-failure classes — not a claim that the agent can never
          repeat any mistake under any circumstance. Each one exists because a real incident
          showed exactly this failure happening, and each is verified against that exact
          scenario, not a hypothetical one.
        </p>
      </div>
    </>
  );
}
