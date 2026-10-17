import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import * as I from "@/components/Icons";
import DocsPageHead from "@/components/DocsPageHead";
import DocsCaseStudy from "@/components/DocsCaseStudy";

export const metadata: Metadata = pageMeta({
  title: "Skills: Reusable Instructions for Kryex Code — Kryex Docs",
  description:
    "A saved, reusable procedure the agent finds and follows on its own — how a team deploys staging, how commit messages are written here — created by a form, an upload, or by just asking.",
  path: "/docs/en/skills",
  kicker: "Docs",
});

export default function Skills() {
  return (
    <>
      <DocsPageHead
        icon={I.Spark}
        kicker="Skills"
        title="Teach it once. It doesn't need re-explaining."
        lede="A skill is a small, named, reusable piece of knowledge — a saved procedure, a style preference, a checklist, a fact about how a particular project works. It's plain text, written the way you'd brief a capable colleague, and the agent finds it and follows it on its own once it's saved — never re-explained turn after turn."
      />

      <h2 id="what-a-skill-is">What a skill actually is</h2>
      <p>
        Not a plugin, a script, or executable code — a skill is instructions, stored under a
        name. Every skill has exactly four real fields:
      </p>
      <div className="docs-table-wrap">
        <table className="docs-table">
          <thead>
            <tr><th>Field</th><th>What it is</th></tr>
          </thead>
          <tbody>
            <tr><td>name</td><td>A short, memorable identifier — what it&apos;s referred to by later.</td></tr>
            <tr><td>trigger</td><td>One sentence describing when this applies. This is what search matches a future request against — it&apos;s never shown to the model as an instruction, only used to find the right skill.</td></tr>
            <tr><td>content</td><td>The actual procedure — up to 6,000 characters of what the model reads and follows once loaded.</td></tr>
            <tr><td>scope</td><td><code>global</code> (every repo) or <code>repo</code> (this one only). A repo-scoped skill overrides a global one of the same name.</td></tr>
          </tbody>
        </table>
      </div>
      <p>
        Up to 60 skills per scope — global, or each individual repo. Reaching the cap doesn&apos;t
        reject a new skill; it evicts the single least-recently-updated one in that scope, so a
        skill kept in active use is never the one that gets pushed out just for being old.
      </p>

      <h2 id="the-tools">Four tools, always available to the agent</h2>
      <div className="docs-table-wrap">
        <table className="docs-table">
          <thead>
            <tr><th>Tool</th><th>What it does</th></tr>
          </thead>
          <tbody>
            <tr><td>save_skill</td><td>Create or update a skill. Saving under an existing name updates it, never duplicates it. Fires only on an explicit request — never on the agent's own initiative.</td></tr>
            <tr><td>search_skills</td><td>Fuzzy-matches a task-shaped query against every skill's name and trigger, this repo's own plus every global one. Returns a short list, not the full content.</td></tr>
            <tr><td>load_skill</td><td>Loads one skill's full content by exact name and follows it — how a match from search_skills actually gets used.</td></tr>
            <tr><td>list_skills</td><td>Lists every saved skill by name, trigger, and scope — no query needed. The answer to "what skills do I even have," a question search_skills can't answer since it needs a task, not a browse request.</td></tr>
          </tbody>
        </table>
      </div>
      <p>
        The intended flow needs no prompting: describe a task, the agent recognizes it might
        match something saved, searches, finds it, loads it, and follows it — or it can be
        triggered directly (&ldquo;use the deploy-staging skill&rdquo;).
      </p>

      <h2 id="creating-a-skill">Four ways to create one</h2>
      <div className="docs-role-grid">
        <div className="docs-role">
          <h3>Ask the agent, mid-conversation</h3>
          <p>&ldquo;Remember this as a skill&rdquo; — the agent generalizes what just happened into a reusable procedure and saves it itself.</p>
        </div>
        <div className="docs-role">
          <h3>Fill out a form</h3>
          <p>Name, trigger, content, written directly — or attach a file and let Kryex&apos;s own offline extractor pull the text from a PDF, Word doc, or plain-text file.</p>
        </div>
        <div className="docs-role">
          <h3>Upload a SKILL.md file</h3>
          <p>The portable convention other tools already use — a skill written for one system reads fine in Kryex, and vice versa. Parsed into an editable review form before it&apos;s actually saved.</p>
        </div>
        <div className="docs-role">
          <h3>Ask Kryex to create one</h3>
          <p>Describe what you want in plain language — &ldquo;create a skill for reconciling ledger entries&rdquo; — and the agent designs and saves it, following a shared baseline for what a well-written skill covers without being boxed into a rigid template.</p>
        </div>
      </div>

      <DocsCaseStudy
        title="A skill can be attached directly to one message — and the client is never trusted with its content"
        problem="If a skill is attached to a message by name, and the client sends that skill's actual saved text along with it, an out-of-date or tampered client could make the agent follow fake content as if it were a real saved skill."
        solution="Attaching a skill sends only its name. The server re-resolves the real, current, enabled content itself — the identical lookup the agent's own search_skills/load_skill tools use — so whatever is actually saved at send-time is what reaches the model, never a stale or spoofed copy."
        example="A skill is attached to a draft message, then edited before the message is actually sent. The old content the client originally saw never reaches the model — the current, just-edited version does, because the server looks it up fresh at send-time rather than trusting anything the client already had."
        impact="A skill's content can never be forged or replayed stale by a compromised or out-of-date client — the same 'server is the only source of truth' principle that governs every other action on Kryex."
      />

      <h2 id="precedence">Repo beats global</h2>
      <p>
        A skill scoped to one repository always wins over a global skill of the same name in
        that repository — the same &ldquo;more specific wins&rdquo; rule Kryex&apos;s standing{" "}
        project instructions use for nested files. A skill written for how <em>this</em> project
        does things never has to fight the general, every-repo version of the same idea.
      </p>

      <div className="docs-callout">
        <I.Check className="ico" />
        <p>
          A fresh install seeds one example skill so the list isn&apos;t empty on day one —
          explicitly labeled as a starting point, meant to be edited or deleted rather than kept
          as-is.
        </p>
      </div>
    </>
  );
}
