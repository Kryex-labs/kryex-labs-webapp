import Link from "next/link";

/* Vendor-neutral by design (user decision: no competitor comparisons on
   the website). Kryex facts only where Kryex is named. No invented
   surveys, statistics or customer quotes. */
export default function Post() {
  return (
    <>
      <p className="bl-lead">
        In most engineering organizations, the question is no longer whether developers will use AI
        coding agents. It&apos;s which one security will approve. When we talk to teams evaluating them,
        the same seven questions come up — and the answers separate an agent you can govern from one you
        can only hope behaves.
      </p>

      <h2 id="why-now">Why this conversation is happening now</h2>
      <p>
        Coding assistants used to suggest code. Coding agents act: they run commands, query databases,
        call internal tools and open pull requests. That moves the risk from what the model says to what
        the agent does — and that&apos;s squarely a security team&apos;s problem. These questions are
        how good security teams get to a decision quickly.
      </p>

      <h2 id="q1">1. When the agent acts, where is the decision made?</h2>
      <p>
        Ask what happens when an agent runs a write against a production database. Is it allowed or
        refused <strong>before</strong> it runs, and by what? A good answer names a component that holds
        the authority and decides at the moment of the action. &ldquo;We log everything&rdquo; is an
        answer to a different question.
      </p>

      <h2 id="q2">2. Can a developer change the policy on their own machine?</h2>
      <p>
        Many controls are settings files on the developer&apos;s laptop. They&apos;re useful for
        defaults, but whoever controls the machine controls the rules. Ask which controls are enforced
        somewhere the developer can&apos;t edit — and which ones only work if nobody changes a file.
      </p>

      <h2 id="q3">3. Where do the credentials live?</h2>
      <p>
        If database passwords and API tokens sit on the developer&apos;s machine, the agent can always
        reach those systems directly, whatever the policy says. The strongest answer is that credentials
        for shared systems never reach the laptop at all.
      </p>

      <h2 id="q4">4. Where do the agent and the models run?</h2>
      <p>
        &ldquo;Self-hosted&rdquo; can mean many things. Ask where the agent&apos;s planning loop runs,
        where inference runs, and what has to be reachable outside your network for any of it to work.
        For regulated teams, the answer that matters is whether everything can run inside your own
        boundary.
      </p>

      <h2 id="q5">5. What happens when a tool changes after you approved it?</h2>
      <p>
        Agents increasingly reach tools through MCP servers, which change like any other dependency. Ask
        whether an approval is tied to a specific tool definition, and what happens when that definition
        changes upstream.
      </p>

      <h2 id="q6">6. Is the audit trail evidence, or just a log?</h2>
      <p>
        Ask what&apos;s recorded — admin logins, or the agent&apos;s actual actions and the decisions
        made about them — and whether the record is tamper-evident. An audit trail is only useful in an
        incident if you can trust it hasn&apos;t been altered.
      </p>

      <h2 id="q7">7. How fine-grained is access?</h2>
      <p>
        Turning a tool on or off for everyone is rarely enough. Ask whether access can be granted per
        person, per system and per level — read, write, admin — and whether the agent can ask for more in
        the flow of work instead of developers finding a way around it.
      </p>

      <h2 id="using-them">Using these questions</h2>
      <p>
        None of these questions favours one vendor&apos;s marketing; they favour architectures where the
        decision, the credentials and the evidence live somewhere the agent can&apos;t reach. That&apos;s
        the design we chose for Kryex: governed actions are authorized on Kryex Server before they run,
        credentials stay on the server, the shell policy is locked on each device, and every decision is
        written to a hash-chained audit log.
      </p>
      <p>
        If you&apos;re building your own evaluation, the{" "}
        <Link href="/ai-coding-agent-governance">AI coding agent governance checklist</Link> and{" "}
        <Link href="/ai-agent-policy-enforcement">where AI agent policy is enforced</Link> go deeper on
        each point.
      </p>
    </>
  );
}
