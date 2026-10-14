"use client";

import { useEffect, useRef, useState } from "react";

/* ═══════════════════════════════════════════════════════════════════════
   Interactive figures for the MCP Connectors docs (styles: app/mcp-docs.css).

   Each figure illustrates one mechanism exactly as the product implements
   it (source: Kryex MCP Connectors — Architecture, Security & Governance).
   Motion only ever shows state changing: where a call is, which tier a
   tool lands in, what drift does to a manifest. Anything that animates on
   its own starts only once the figure is on screen, stops for good when
   the reader takes control, and never runs under prefers-reduced-motion.
   Every figure renders a complete, readable state before any JS runs.
   ═══════════════════════════════════════════════════════════════════════ */

function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(mq.matches);
    const on = () => setReduced(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return reduced;
}

function useInView<T extends HTMLElement>(threshold = 0.35) {
  const ref = useRef<T>(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const obs = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { threshold });
    obs.observe(el);
    return () => obs.disconnect();
  }, [threshold]);
  return { ref, inView };
}

function Caption({ title, where, children }: { title: string; where: string; children: React.ReactNode }) {
  return (
    <>
      <div className="mx-cap">
        <span className="mx-cap-t">{title}</span>
        <span className="mx-cap-k">{where}</span>
      </div>
      <div className="mx-cap-sub">{children}</div>
    </>
  );
}

/* ─────────────────────────────────────────────────────────────────────
   1 · One governed MCP call (organization server)
   ───────────────────────────────────────────────────────────────────── */

type Edge = "" | "on" | "cut" | "wait";
type FlowStep = {
  t: string;
  d: string;
  on: string[];
  e: [Edge, Edge, Edge];
  dead?: boolean;
  where: string;
  rows: [string, string, string][];
  note?: string;
};

const LANE = [
  { id: "agent", k: "Client", v: "Kryex Code" },
  { id: "gw", k: "Kryex Server", v: "Gateway" },
  { id: "pol", k: "Kryex Server", v: "Policy · vault" },
  { id: "mcp", k: "Org server", v: "jira-internal" },
];
const ARGS = '{ "issue": "PAY-412", "status": "Done" }';

const ALLOW: FlowStep[] = [
  {
    t: "Agent sends the call", d: "Tool + arguments + the user's license token. No credential.", on: ["agent"], e: ["on", "", ""], where: "kryex code",
    rows: [["connection", "jira-internal", ""], ["tool", "transition_issue", "WRITE"], ["arguments", ARGS, ""]],
    note: "The desktop never holds the server's credential.",
  },
  {
    t: "Org-scoped lookup", d: "The connection is found in the caller's own organization only.", on: ["gw"], e: ["on", "", ""], where: "kryex server · gateway",
    rows: [["org", "acme (from the token)", ""], ["connection", "jira-internal", "found"]],
    note: "A connection in another tenant can't be named or reached.",
  },
  {
    t: "Quarantine check", d: "Only approved, active tools can run.", on: ["gw"], e: ["on", "on", ""], where: "kryex server · gateway",
    rows: [["tool status", "active · approved at WRITE", "ok"]],
  },
  {
    t: "Grant check", d: "Default deny. The grant must cover the tool's tier.", on: ["pol"], e: ["", "on", ""], where: "kryex server · policy",
    rows: [["grant", "dev-b · transition_issue · WRITE", "ok"], ["mode", "Auto (no approval hold)", ""]],
  },
  {
    t: "Run server-side", d: "Credential decrypted inside Kryex Server; the response is redacted and size-capped.", on: ["pol", "mcp"], e: ["", "on", "on"], where: "kryex server · mcp client",
    rows: [["credential", "decrypted in-process", "never leaves"], ["redaction", "stored values → [REDACTED]", ""], ["response", "4.1 KB of the 200,000-char cap", "ok"]],
  },
  {
    t: "Audit event", d: "tool.decision with an argument hash, never the arguments.", on: ["gw"], e: ["on", "", ""], where: "audit log",
    rows: [["event", "tool.decision", "ALLOW"], ["args_hash", "sha256 3c9e…41b7", ""], ["latency", "612 ms", ""]],
    note: "Append-only and hash-chained.",
  },
];

const HOLD: FlowStep[] = ALLOW.map((s, i) => {
  if (i === 3)
    return {
      ...s, d: "The grant is set to Approval, so the call is held, not run.", e: ["", "on", "wait"],
      rows: [["grant", "dev-b · transition_issue · WRITE", "ok"], ["mode", "Approval", "held"], ["queue", "Governance → Connections", "waiting"]],
      note: "An admin approves, then Kryex runs exactly this call.",
    };
  if (i === 4)
    return { ...s, d: "After approval, the original call runs as-is.", rows: [["approval", "approved by admin@acme", ""], ["replay", "identical call, de-duplicated", "ok"], ["redaction", "stored values → [REDACTED]", ""]] };
  if (i === 5)
    return { ...s, rows: [["event", "approval.decided", "APPROVE"], ["event", "tool.decision", "ALLOW"], ["args_hash", "sha256 3c9e…41b7", ""]] };
  return s;
});

const DENY: FlowStep[] = [
  ...ALLOW.slice(0, 3),
  {
    t: "Grant check", d: "No grant on file. The call is denied with a reason.", on: ["pol"], e: ["", "on", "cut"], dead: true, where: "kryex server · policy",
    rows: [["grant", "none for dev-b on transition_issue", "denied"], ["reason", "default deny", ""]],
    note: "The agent tells the user, and can request access for them.",
  },
  {
    t: "Audit event", d: "Denials are recorded too.", on: ["gw"], e: ["on", "", "cut"], dead: true, where: "audit log",
    rows: [["event", "tool.decision", "DENY"], ["reason", "no grant", ""], ["args_hash", "sha256 3c9e…41b7", ""]],
    note: "Nothing reached jira-internal.",
  },
];

const SCENARIOS = { allow: ALLOW, hold: HOLD, deny: DENY } as const;
type Scenario = keyof typeof SCENARIOS;

function statusTone(s: string) {
  if (/ok|found|ALLOW|APPROVE/.test(s)) return "ok";
  if (/denied|DENY/.test(s)) return "bad";
  if (/held|waiting/.test(s)) return "hold";
  return "";
}

export function McpCallFlow() {
  const reduced = useReducedMotion();
  const { ref, inView } = useInView<HTMLDivElement>();
  const [sc, setSc] = useState<Scenario>("allow");
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const steps = SCENARIOS[sc];
  const s = steps[Math.min(i, steps.length - 1)];
  const playing = inView && !paused && !reduced;

  useEffect(() => {
    if (!playing) return;
    const t = setTimeout(() => setI((n) => (n + 1) % steps.length), 3000);
    return () => clearTimeout(t);
  }, [playing, i, steps.length]);

  return (
    <figure className="mx-fig">
      <Caption title="One governed MCP call" where="Organization server">
        The agent only sends which tool and which arguments. Pick an outcome, then step through
        the call.
      </Caption>
      <div className="mx-frame" ref={ref}>
        <div className="mx-flow">
          <ol className="mx-flow-steps" aria-label="Steps of the call">
            {steps.map((st, n) => (
              <li className={n === i ? "on" : ""} key={st.t + n}>
                <button
                  type="button"
                  aria-current={n === i ? "step" : undefined}
                  onClick={() => {
                    setI(n);
                    setPaused(true);
                  }}
                >
                  <span className="mx-flow-n">0{n + 1}</span>
                  <span className="mx-flow-t">{st.t}</span>
                  <span className="mx-flow-d">{st.d}</span>
                </button>
              </li>
            ))}
          </ol>
          <div className="mx-flow-stage">
            <div className="mx-lane" aria-hidden="true">
              {LANE.map((n, k) => {
                const cls = s.on.includes(n.id)
                  ? "on"
                  : n.id === "mcp" && s.dead
                    ? "dead"
                    : n.id === "mcp" && s.e[2] === "wait"
                      ? "held"
                      : "";
                return (
                  <span key={n.id} style={{ display: "contents" }}>
                    <div className={`mx-node ${cls}`}>
                      <span className="mx-node-k">{n.k}</span>
                      <span className="mx-node-v">{n.v}</span>
                    </div>
                    {k < 3 && <div className={`mx-edge ${s.e[k]}`} />}
                  </span>
                );
              })}
            </div>
            <div className="mx-term">
              <div className="mx-term-top">
                <span>step {i + 1} / {steps.length}</span>
                <span>{s.where}</span>
              </div>
              <div className="mx-term-body in" key={`${sc}-${i}`} aria-live="polite">
                {s.rows.map(([k, v, st]) => (
                  <div className="mx-row" key={k + v}>
                    <span className="mx-row-k">{k}</span>
                    <span className="mx-row-v">{v}</span>
                    <span className={`mx-row-s ${statusTone(st)}`}>{st}</span>
                  </div>
                ))}
                {s.note && <div className="mx-term-note">{s.note}</div>}
              </div>
            </div>
          </div>
        </div>
        <div className="mx-bar">
          <span className="mx-bar-note">Outcome</span>
          {(
            [
              ["allow", "Allowed"],
              ["hold", "Requires approval"],
              ["deny", "No grant"],
            ] as [Scenario, string][]
          ).map(([k, label]) => (
            <button
              type="button"
              className="mx-btn"
              key={k}
              aria-pressed={sc === k}
              onClick={() => {
                setSc(k);
                setI(0);
              }}
            >
              {label}
            </button>
          ))}
          <span className="mx-spacer" />
          {!reduced && (
            <button type="button" className="mx-btn" onClick={() => setPaused((p) => !p)}>
              {paused ? "Play" : "Pause"}
            </button>
          )}
        </div>
      </div>
    </figure>
  );
}

/* ─────────────────────────────────────────────────────────────────────
   2 · AI-assisted tiering with a deterministic floor
   ───────────────────────────────────────────────────────────────────── */

type Tier = "READ" | "WRITE" | "ADMIN";
const RANK: Record<Tier, number> = { READ: 0, WRITE: 1, ADMIN: 2 };

/* The product's own keyword floor (Architecture §4.3), verbatim. */
function floorOf(text: string): Tier {
  if (/delete|drop|remove|destroy|truncate|admin|exec|execute|run|eval|shell|command|grant|revoke|permission|sudo|query|sql/.test(text)) return "ADMIN";
  if (/create|update|write|edit|modify|set|add|insert|upload|publish|send|post|put|rename/.test(text)) return "WRITE";
  return "READ";
}

const TOOLS: { n: string; ai: Tier; why: string; floorWhy?: string }[] = [
  { n: "search_issues", ai: "READ", why: "Returns issues matching a filter." },
  { n: "get_page", ai: "READ", why: "Reads one Confluence page." },
  { n: "create_issue", ai: "WRITE", why: "Creates a new issue." },
  { n: "add_comment", ai: "READ", why: "Looks low impact.", floorWhy: "“add” floors at WRITE" },
  { n: "transition_issue", ai: "WRITE", why: "Moves an issue between statuses." },
  { n: "delete_issue", ai: "WRITE", why: "Removes one issue.", floorWhy: "“delete” floors at ADMIN" },
  { n: "run_export", ai: "READ", why: "Exports results.", floorWhy: "“run” floors at ADMIN" },
];
const CLASSIFIED = TOOLS.map((t) => {
  const fl = floorOf(t.n);
  const final: Tier = RANK[t.ai] >= RANK[fl] ? t.ai : fl;
  return { ...t, final, raised: final !== t.ai };
});

export function McpTierCanvas() {
  const reduced = useReducedMotion();
  const { ref, inView } = useInView<HTMLDivElement>();
  /* Starts fully sorted, so the figure is complete before JS runs and
     for reduced-motion readers; the first time it scrolls into view it
     replays the sort once so the floor's effect is visible. */
  const [placed, setPlaced] = useState(CLASSIFIED.length);
  const played = useRef(false);

  const run = () => {
    if (reduced) {
      setPlaced(CLASSIFIED.length);
      return;
    }
    setPlaced(0);
  };

  useEffect(() => {
    if (inView && !played.current && !reduced) {
      played.current = true;
      setPlaced(0);
    }
  }, [inView, reduced]);

  useEffect(() => {
    if (placed >= CLASSIFIED.length) return;
    const t = setTimeout(() => setPlaced((p) => p + 1), placed === 0 ? 250 : 380);
    return () => clearTimeout(t);
  }, [placed]);

  const shown = CLASSIFIED.slice(0, placed);
  const queue = CLASSIFIED.slice(placed);
  const col = (tier: Tier) => shown.filter((t) => t.final === tier);

  return (
    <figure className="mx-fig">
      <Caption title="AI-assisted tiering, with a safety floor" where="Discovery → review">
        The AI suggests a tier. A keyword floor sets the minimum. The result is the higher of the
        two, so the AI can raise a tool&apos;s risk but never lower it. Every tool still waits for an
        admin.
      </Caption>
      <div className="mx-frame" ref={ref}>
        <div className="mx-queue" aria-hidden="true">
          {queue.map((t) => (
            <span key={t.n}>{t.n}</span>
          ))}
        </div>
        <div className="mx-canvas">
          {(["READ", "WRITE", "ADMIN"] as Tier[]).map((tier) => (
            <div className={`mx-col ${tier.toLowerCase()}`} key={tier}>
              <div className="mx-col-h">
                <b>{tier}</b>
                <span>{col(tier).length}</span>
              </div>
              <div className="mx-col-body">
                {col(tier).map((t) => (
                  <div className={`mx-card ${t.raised ? "raised" : ""}`} key={t.n}>
                    <span className="mx-card-n">{t.n}</span>
                    <span className="mx-card-w">AI: {t.ai} · {t.why}</span>
                    {t.raised && <span className="mx-card-f">floor → {t.final} ({t.floorWhy})</span>}
                    <span><span className="mx-tag q">quarantined</span></span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
        <div className="mx-legend">
          Red border: the floor overruled the AI. Words like delete, exec, run and sql floor at
          ADMIN; create, update, add and send floor at WRITE.
        </div>
        <div className="mx-bar">
          <span className="mx-bar-note">
            {placed < CLASSIFIED.length
              ? `${CLASSIFIED.length} tools discovered · classifying…`
              : "Suggestions ready · an admin approves each tool to activate it"}
          </span>
          <span className="mx-spacer" />
          <button type="button" className="mx-btn primary" onClick={run} disabled={placed < CLASSIFIED.length}>
            Classify again
          </button>
        </div>
      </div>
    </figure>
  );
}

/* ─────────────────────────────────────────────────────────────────────
   3 · Schema drift → re-quarantine
   ───────────────────────────────────────────────────────────────────── */

export function McpDrift() {
  const [drifted, setDrifted] = useState(false);
  const [stage, setStage] = useState(0); // 0 schema, 1 hash, 2 quarantined
  const reduced = useReducedMotion();

  useEffect(() => {
    if (!drifted) {
      setStage(0);
      return;
    }
    if (reduced) {
      setStage(2);
      return;
    }
    setStage(0);
    const a = setTimeout(() => setStage(1), 500);
    const b = setTimeout(() => setStage(2), 1200);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
  }, [drifted, reduced]);

  const q = drifted && stage >= 2;

  return (
    <figure className="mx-fig">
      <Caption title="Schema drift puts a tool back in quarantine" where="Refresh discovery">
        Kryex stores a SHA-256 hash of every approved tool&apos;s input schema. If a later discovery
        finds a different hash, the tool leaves every manifest until an admin re-approves it.
      </Caption>
      <div className="mx-frame">
        <div className="mx-drift">
          <div>
            <div className={`mx-tool ${q ? "q" : ""}`}>
              <div className="mx-tool-top">
                <span className="mx-tool-n">create_repository</span>
                <span className={`mx-tag ${q ? "q" : "write"}`}>{q ? "re-quarantined" : "WRITE · active"}</span>
              </div>
              <pre className="mx-schema">
                {`{\n  "name":        string,\n  "private":     boolean,\n  "description": string${drifted ? "," : ""}\n`}
                {drifted && <span className="add">{`  "visibility":  "public" | "internal"\n`}</span>}
                {"}"}
              </pre>
              <div className="mx-hash">
                schema sha-256{" "}
                {drifted && stage >= 1 ? (
                  <>
                    <s>a91f2c…e04d</s> → <b>7c2e90…1fa8</b>
                  </>
                ) : (
                  <b>a91f2c…e04d</b>
                )}
              </div>
            </div>
          </div>
          <div>
            <div className="mx-sub-h">Dev B&apos;s manifest</div>
            <div className="mx-manifest">
              <div>search_issues <span className="mx-tag read">READ</span></div>
              <div className={q ? "gone" : ""}>create_repository <span className="mx-tag write">WRITE</span></div>
              <div>list_pull_requests <span className="mx-tag read">READ</span></div>
            </div>
            <div className="mx-drift-msg" aria-live="polite">
              {q
                ? "The hash changed, so the tool left every manifest. Calls are refused until an admin re-approves it."
                : "Approved at WRITE. Granted to Dev B."}
            </div>
          </div>
        </div>
        <div className="mx-bar">
          <span className="mx-bar-note">The upstream server ships an update that adds a field</span>
          <span className="mx-spacer" />
          <button type="button" className="mx-btn" onClick={() => setDrifted(false)} disabled={!drifted}>
            Reset
          </button>
          <button type="button" className="mx-btn primary" onClick={() => setDrifted(true)} disabled={drifted}>
            Refresh discovery
          </button>
        </div>
      </div>
    </figure>
  );
}

/* ─────────────────────────────────────────────────────────────────────
   4 · Per-tenant envelope encryption
   ───────────────────────────────────────────────────────────────────── */

export function McpEnvelope() {
  const reduced = useReducedMotion();
  const [acme, setAcme] = useState<"" | "ok">("");
  const [globex, setGlobex] = useState<"none" | "copying" | "failed">("none");

  useEffect(() => {
    if (globex !== "copying") return;
    const t = setTimeout(() => setGlobex("failed"), reduced ? 0 : 700);
    return () => clearTimeout(t);
  }, [globex, reduced]);

  return (
    <figure className="mx-fig">
      <Caption title="Credentials, sealed per tenant" where="Credential custody">
        Each organization has its own 256-bit data key, wrapped by a master key held in the
        deployment&apos;s secret store. Every secret is encrypted with AES-GCM and bound to its
        organization ID, so a copied ciphertext opens nowhere else.
      </Caption>
      <div className="mx-frame">
        <div className="mx-vault">
          <div className="mx-env">
            <div className="mx-env-l"><span>Master key</span><b>deployment secret store</b></div>
            <div className="mx-env l2">
              <div className="mx-env-l"><span>Data key · Acme Corp</span><b>256-bit · wrapped</b></div>
              <div className="mx-env l3">
                <div className="mx-env-l">
                  <span>Secret · jira-internal API key</span>
                  <span className="mx-aad">bound to org_id = acme</span>
                </div>
                <div className="mx-secret">ciphertext 7b1e…c9a2 (AES-GCM)</div>
              </div>
            </div>
          </div>
          <div className="mx-tenants">
            <div className="mx-sub-h">Try to use the ciphertext</div>
            <div className="mx-tenant">
              <span className="mx-tenant-t">Acme Corp</span>
              <div className="mx-cipher">7b1e…c9a2</div>
              <span className={`mx-result ${acme}`} aria-live="polite">
                {acme === "ok" ? "✓ decrypted with Acme's data key · org_id matches" : ""}
              </span>
            </div>
            <div className="mx-tenant">
              <span className="mx-tenant-t">Globex (another tenant)</span>
              {globex !== "none" && <div className="mx-cipher moved">7b1e…c9a2</div>}
              <span className={`mx-result ${globex === "failed" ? "bad" : ""}`} aria-live="polite">
                {globex === "none"
                  ? "No copy yet."
                  : globex === "copying"
                    ? "Decrypting with Globex's key…"
                    : "✕ authentication failed · the bound org_id doesn't match"}
              </span>
            </div>
          </div>
        </div>
        <div className="mx-bar">
          <button type="button" className="mx-btn" onClick={() => setAcme("ok")}>Decrypt as Acme</button>
          <button type="button" className="mx-btn" onClick={() => setGlobex("copying")}>Copy into Globex and decrypt</button>
          <span className="mx-spacer" />
          <button
            type="button"
            className="mx-btn"
            onClick={() => {
              setAcme("");
              setGlobex("none");
            }}
          >
            Reset
          </button>
        </div>
      </div>
    </figure>
  );
}

/* ─────────────────────────────────────────────────────────────────────
   5 · Register-server wizard (Governance → MCP Servers)
   ───────────────────────────────────────────────────────────────────── */

const WIZ = ["Connect", "Discover tools", "Review & register"];
const WIZ_NEXT = ["Discover tools →", "Classify tools →", "Register & activate tools →"];

export function McpRegisterWizard() {
  const [w, setW] = useState(0);

  return (
    <figure className="mx-fig">
      <Caption title="Registering an organization MCP server" where="Governance → MCP Servers">
        The admin console&apos;s three-step wizard. Nothing is saved until you register, and every
        tool starts quarantined.
      </Caption>
      <div className="mx-frame">
        <div className="mx-wiz-steps" role="tablist">
          {WIZ.map((label, n) => (
            <button
              type="button"
              role="tab"
              aria-selected={n === w}
              key={label}
              className={n === w ? "on" : n < w ? "done" : ""}
              onClick={() => setW(n)}
            >
              <span className="mx-wiz-n">STEP {n + 1}</span>
              <span className="mx-wiz-t">{label}</span>
            </button>
          ))}
        </div>
        <div className="mx-wiz-body" role="tabpanel">
          {w === 0 && (
            <div className="mx-form">
              <div className="mx-f">
                <span className="mx-f-l">Name</span>
                <div className="mx-f-in">jira-internal</div>
                <span className="mx-f-h">What the agent calls it.</span>
              </div>
              <div className="mx-f">
                <span className="mx-f-l">Endpoint URL</span>
                <div className="mx-f-in">https://mcp.acme.com/jira/mcp</div>
                <span className="mx-f-h">Must be https://</span>
              </div>
              <div className="mx-f full">
                <span className="mx-f-l">Description</span>
                <div className="mx-f-in">Read and update issues in the PAY project.</div>
                <span className="mx-f-h">Agents see this.</span>
              </div>
              <div className="mx-f full">
                <span className="mx-f-l">Authentication</span>
                <div className="mx-seg">
                  <span>No sign-in + headers</span>
                  <span className="on">Sign in now (OAuth)</span>
                  <span className="soon">Sign in when needed · coming soon</span>
                </div>
              </div>
              <div className="mx-f">
                <span className="mx-f-l">Provider</span>
                <div className="mx-seg">
                  <span className="on">Automatic</span>
                  <span>Built-in</span>
                  <span>Custom OAuth</span>
                </div>
              </div>
              <div className="mx-f">
                <span className="mx-f-l">Grouping model</span>
                <div className="mx-f-in">a model from your LLM config, or floor only</div>
              </div>
            </div>
          )}
          {w === 1 && (
            <>
              <div className="mx-disc">
                {[
                  ["search_issues", "Returns issues matching a filter"],
                  ["create_issue", "Creates an issue"],
                  ["transition_issue", "Moves an issue's status"],
                  ["delete_issue", "Removes an issue"],
                ].map(([n, d], k) => (
                  <div key={n} style={{ animationDelay: `${k * 80}ms` }}>
                    <span><b>{n}</b>{d}</span>
                    <span>discovered</span>
                  </div>
                ))}
              </div>
              <div className="mx-wiz-note">
                Nothing is saved yet. Discovery follows pagination and hashes each tool&apos;s input
                schema.
              </div>
            </>
          )}
          {w === 2 && (
            <>
              <div className="mx-mini">
                <div className="mx-col read">
                  <div className="mx-col-h"><b>READ</b><span>1</span></div>
                  <div className="mx-col-body"><div className="mx-card"><span className="mx-card-n">search_issues</span></div></div>
                </div>
                <div className="mx-col write">
                  <div className="mx-col-h"><b>WRITE</b><span>2</span></div>
                  <div className="mx-col-body">
                    <div className="mx-card"><span className="mx-card-n">create_issue</span></div>
                    <div className="mx-card"><span className="mx-card-n">transition_issue</span></div>
                  </div>
                </div>
                <div className="mx-col admin">
                  <div className="mx-col-h"><b>ADMIN</b><span>1</span></div>
                  <div className="mx-col-body">
                    <div className="mx-card raised"><span className="mx-card-n">delete_issue</span><span className="mx-card-f">floor → ADMIN</span></div>
                  </div>
                </div>
              </div>
              <div className="mx-wiz-note">
                Drag cards between columns. Only the tools you register become usable. Next, give
                people access per tool in the Access tab.
              </div>
            </>
          )}
        </div>
        <div className="mx-bar">
          <span className="mx-bar-note">Example: an internal Jira MCP server</span>
          <span className="mx-spacer" />
          <button type="button" className="mx-btn" onClick={() => setW((n) => Math.max(0, n - 1))} disabled={w === 0}>
            Back
          </button>
          <button type="button" className="mx-btn primary" onClick={() => setW((n) => (n + 1) % 3)}>
            {w === 2 ? "Start over" : WIZ_NEXT[w]}
          </button>
        </div>
      </div>
    </figure>
  );
}

/* ─────────────────────────────────────────────────────────────────────
   6 · Connector People panel (Governance → Connectors → a connector)
   Per-person controls on top of the org rules. Effective access is the
   stricter of the two, and the person is told when an admin blocked a
   tool for their account specifically.
   ───────────────────────────────────────────────────────────────────── */

type Rule = "allowed" | "blocked";
type Person = { id: string; name: string; account: string; last: string };
type PersonState = { signedIn: boolean; off: boolean; blocked: string[] };

const PEOPLE: Person[] = [
  { id: "a", name: "Dev A", account: "@dev-a", last: "2 hours ago" },
  { id: "b", name: "Dev B", account: "@devb-acme", last: "yesterday" },
  { id: "c", name: "Dev C", account: "@dev-c", last: "5 days ago" },
];

const CONNECTOR_TOOLS: { n: string; tier: Tier; org: Rule }[] = [
  { n: "search_code", tier: "READ", org: "allowed" },
  { n: "create_pull_request", tier: "WRITE", org: "allowed" },
  { n: "merge_pull_request", tier: "WRITE", org: "allowed" },
  { n: "delete_repository", tier: "ADMIN", org: "blocked" },
];

const FRESH: Record<string, PersonState> = {
  a: { signedIn: true, off: false, blocked: [] },
  b: { signedIn: true, off: false, blocked: [] },
  c: { signedIn: true, off: false, blocked: [] },
};

export function McpPeoplePanel() {
  const [sel, setSel] = useState("b");
  const [state, setState] = useState<Record<string, PersonState>>(FRESH);
  const p = PEOPLE.find((x) => x.id === sel)!;
  const s = state[sel];
  const update = (patch: Partial<PersonState>) =>
    setState((all) => ({ ...all, [sel]: { ...all[sel], ...patch } }));
  const togglePersonBlock = (tool: string) =>
    update({ blocked: s.blocked.includes(tool) ? s.blocked.filter((t) => t !== tool) : [...s.blocked, tool] });
  const status = (st: PersonState) => (st.off ? "Off for this person" : st.signedIn ? "Signed in" : "Signed out");

  let msg = "Switch a tool's “This person” rule to block it for this one person.";
  if (!s.signedIn) msg = "Revoked: the sign-in is removed from Kryex and revoked at GitHub too. They'd have to connect again.";
  else if (s.off) msg = "Turned off for this person: they can't use or reconnect this connector. Nobody else is affected.";
  else if (s.blocked.length) msg = "If the agent tries a blocked tool, the person is told an admin blocked it for their account.";

  return (
    <figure className="mx-fig">
      <Caption title="Per-person control on a connector" where="Connectors → a connector → People">
        See who signed in, with which account, and when they last used it. Act on one person
        without touching anyone else. When the org rule and the person&apos;s rule disagree, the
        stricter one wins.
      </Caption>
      <div className="mx-frame">
        <div className="mx-people">
          <div className="mx-people-list" aria-label="People signed in to GitHub">
            <div className="mx-sub-h">GitHub · People</div>
            {PEOPLE.map((x) => {
              const st = state[x.id];
              return (
                <button
                  type="button"
                  aria-pressed={x.id === sel}
                  key={x.id}
                  className={`mx-person ${x.id === sel ? "on" : ""}`}
                  onClick={() => setSel(x.id)}
                >
                  <span className="mx-person-n">{x.name}</span>
                  <span className="mx-person-a">{st.signedIn ? x.account : "no sign-in"}</span>
                  <span className="mx-person-l">last used {x.last}</span>
                  <span className={`mx-person-s ${st.off ? "off" : st.signedIn ? "" : "out"}`}>{status(st)}</span>
                </button>
              );
            })}
          </div>

          <div className="mx-people-detail">
            <div className="mx-people-head">
              <div className="mx-people-who">
                <span className="mx-person-n">{p.name}</span>
                <span className="mx-person-a">
                  {s.signedIn ? `${p.account} at GitHub` : "No GitHub sign-in"} · last used {p.last}
                </span>
              </div>
              <div className="mx-people-actions">
                <button type="button" className="mx-btn" disabled={!s.signedIn} onClick={() => update({ signedIn: false })}>
                  Revoke
                </button>
                <button type="button" className="mx-btn" aria-pressed={s.off} onClick={() => update({ off: !s.off })}>
                  {s.off ? "Turn back on" : "Turn off for them"}
                </button>
              </div>
            </div>

            <div className="mx-rules" role="table" aria-label="Tool rules for this person">
              <div className="mx-rules-r head" role="row">
                <span role="columnheader">Tool</span>
                <span role="columnheader">Org rule</span>
                <span role="columnheader">This person</span>
                <span role="columnheader">Effective</span>
              </div>
              {CONNECTOR_TOOLS.map((t) => {
                const personBlocked = s.blocked.includes(t.n);
                const eff = s.off ? "off" : t.org === "blocked" ? "org" : personBlocked ? "person" : "allowed";
                const effLabel =
                  eff === "allowed" ? "Allowed" : eff === "org" ? "Blocked · org" : eff === "person" ? "Blocked · this person" : "Connector off";
                return (
                  <div className="mx-rules-r" role="row" key={t.n}>
                    <span role="cell" className="mx-rules-tool">
                      <span className="mx-mono">{t.n}</span>
                      <span className={`mx-tag ${t.tier.toLowerCase()}`}>{t.tier}</span>
                    </span>
                    <span role="cell" className={`mx-rule ${t.org}`}>{t.org === "allowed" ? "Allowed" : "Blocked"}</span>
                    <span role="cell">
                      <button
                        type="button"
                        className={`mx-switch ${personBlocked ? "blocked" : ""}`}
                        aria-pressed={personBlocked}
                        aria-label={`Block ${t.n} for ${p.name}`}
                        onClick={() => togglePersonBlock(t.n)}
                      >
                        {personBlocked ? "Blocked" : "Allowed"}
                      </button>
                    </span>
                    <span role="cell" className={`mx-eff ${eff}`}>{effLabel}</span>
                  </div>
                );
              })}
            </div>

            <div className="mx-people-msg" aria-live="polite">{msg}</div>
          </div>
        </div>
        <div className="mx-bar">
          <span className="mx-bar-note">Example connector: GitHub</span>
          <span className="mx-spacer" />
          <button type="button" className="mx-btn" onClick={() => setState(FRESH)}>
            Reset
          </button>
        </div>
      </div>
    </figure>
  );
}

/* ─────────────────────────────────────────────────────────────────────
   7 · Account actions, lightest to strongest (Sign-ups → a person)
   ───────────────────────────────────────────────────────────────────── */

const ACTIONS = [
  { id: "suspend", t: "Suspend", d: "Stops Kryex use and nothing else. Reactivate lets them back in later." },
  {
    id: "revoke",
    t: "Revoke access",
    d: "Suspends them, signs out every machine, and removes every connector sign-in. GitHub, Atlassian and the others are told to revoke the sign-in too, where they support it.",
  },
  {
    id: "block",
    t: "Block",
    d: "Everything Revoke access does, plus sign-in is blocked and their email goes on the block list, so a new account with the same email is refused. A tickbox also blocks the last IP they used. Unblock undoes it; they stay suspended until reactivated.",
  },
  {
    id: "delete",
    t: "Delete permanently",
    d: "Confirmed by typing their email. Removes their sign-in account and everything Kryex holds about them: machines, connector sign-ins, usage and grants. Feedback is kept without their name, and the audit history stays. Optionally blocks the email from signing up again.",
  },
];

type Cell = "yes" | "no" | "opt";
const EFFECTS: { e: string; v: Cell[] }[] = [
  { e: "Stops Kryex use", v: ["yes", "yes", "yes", "yes"] },
  { e: "Signs out every machine", v: ["no", "yes", "yes", "yes"] },
  { e: "Removes connector sign-ins", v: ["no", "yes", "yes", "yes"] },
  { e: "Blocks sign-in and the email", v: ["no", "no", "yes", "opt"] },
  { e: "Blocks the last IP used", v: ["no", "no", "opt", "no"] },
  { e: "Removes everything Kryex holds about them", v: ["no", "no", "no", "yes"] },
];

export function McpAccountActions() {
  const [a, setA] = useState(1);
  const act = ACTIONS[a];

  return (
    <figure className="mx-fig">
      <Caption title="Account actions, from lightest to strongest" where="Sign-ups → a person → Account actions">
        Each step does everything the one before it does, and more. Pick one to see exactly what it
        changes.
      </Caption>
      <div className="mx-frame">
        <div className="mx-acts" role="tablist" aria-label="Account actions">
          {ACTIONS.map((x, i) => (
            <button
              type="button"
              role="tab"
              aria-selected={i === a}
              key={x.id}
              className={`mx-act ${i === a ? "on" : ""} ${x.id === "delete" ? "danger" : ""}`}
              onClick={() => setA(i)}
            >
              <span className="mx-act-n">0{i + 1}</span>
              <span className="mx-act-t">{x.t}</span>
            </button>
          ))}
        </div>
        <div className="mx-acts-body" role="tabpanel">
          <div className="mx-acts-desc" key={act.id} aria-live="polite">{act.d}</div>
          <div className="mx-matrix-wrap">
            <div className="mx-matrix" role="table" aria-label="What each action does">
              <div className="mx-matrix-r head" role="row">
                <span role="columnheader">Effect</span>
                {ACTIONS.map((x, i) => (
                  <span role="columnheader" key={x.id} className={i === a ? "on" : ""}>{x.t}</span>
                ))}
              </div>
              {EFFECTS.map((row) => (
                <div className="mx-matrix-r" role="row" key={row.e}>
                  <span role="cell" className="mx-matrix-e">{row.e}</span>
                  {row.v.map((c, i) => (
                    <span role="cell" key={i} className={`mx-cell ${c} ${i === a ? "on" : ""}`}>
                      {c === "yes" ? "✓" : c === "opt" ? "Optional" : "—"}
                    </span>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
        <div className="mx-bar">
          <span className="mx-bar-note">
            Admins can&apos;t be blocked or deleted until their admin role is removed, and nobody can act
            on their own account.
          </span>
        </div>
      </div>
    </figure>
  );
}
