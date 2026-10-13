"use client";

import { useEffect, useRef, useState } from "react";
import * as I from "./Icons";
import RevealText from "./RevealText";

/* ═══════════════════════════════════════════════════════════════════════
   How governance works.

   Two things this section has to do at once, per direction: (1) prove the
   boundary is UNIVERSAL — any MCP-connected system, any destructive
   action, not "we watch one database" — and (2) tie the functional replay
   back to the real architecture (client plane → execution plane, brain vs
   hands → Policy Decision Point → customer-owned audit), grounded in
   Figma "01 System Architecture" (1:2) and "03 Enforcement Sequence" (4:2).
   Never a static diagram image — always live, scroll-driven, built from
   the hero window's own card vocabulary.

   The orders_db DELETE is ONE worked example, explicitly labeled as such
   — not the headline claim. The headline is the deck's own universal
   line: "the ALTER TABLE, the rm -rf, the prod deploy."
   ═══════════════════════════════════════════════════════════════════════ */

type Plane = "client" | "hands" | "policy" | "audit";

type Step = {
  n: number;
  label: string;
  title: string;
  lede: string;
  plane: Plane;
};

const STEPS: Step[] = [
  { n: 1, label: "Session starts", title: "Session starts", lede: "Manifest resolved for this user, before a single token is generated.", plane: "client" },
  { n: 2, label: "Model proposes", title: "Model proposes", lede: "The LLM emits a tool call — it doesn't know what it's allowed to do.", plane: "client" },
  { n: 3, label: "Tool Proxy intercepts", title: "Tool Proxy intercepts", lede: "Enforced server-side — the call never reaches the target system directly.", plane: "hands" },
  { n: 4, label: "PDP decides", title: "PDP decides", lede: "One policy engine for every connector, resolved deterministically, with a reason attached.", plane: "policy" },
  { n: 5, label: "Agent explains", title: "Agent explains", lede: "Not a dead end — a path forward the developer can act on.", plane: "client" },
];

const PLANES: { id: Plane; label: string }[] = [
  { id: "client", label: "Client" },
  { id: "hands", label: "Execution · Hands" },
  { id: "policy", label: "Policy engine" },
  { id: "audit", label: "Audit" },
];

/* Every destructive action resolves through the same boundary — this is
   the deck's own line, not a database-only claim. Rotated in step 2 so
   the "one example" doesn't read as "the only example". */
const OTHER_ACTIONS = [
  { verb: "ALTER TABLE", target: "invoices DROP COLUMN legacy_scope", kind: "SQL · schema change" },
  { verb: "rm -rf", target: "/var/lib/postgres/data", kind: "shell · destructive" },
  { verb: "terraform destroy", target: "-target=module.prod_cluster", kind: "infrastructure" },
  { verb: "kubectl delete", target: "deployment payments-api -n prod", kind: "orchestration" },
];

const SURFACES = [
  { icon: "Database", label: "Databases", ex: "Postgres · MySQL" },
  { icon: "Server", label: "Infrastructure", ex: "Terraform · cloud" },
  { icon: "Code", label: "Version control", ex: "Git · repos" },
  { icon: "Layers", label: "CI / CD", ex: "pipelines · deploys" },
  { icon: "Cpu", label: "Internal APIs", ex: "any MCP server" },
] as const;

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

/* Fades an element in once it scrolls into view. Content is in the DOM
   either way — reduced motion just skips the transition, never hides it. */
function useReveal<T extends HTMLElement>(reduced: boolean) {
  const ref = useRef<T>(null);
  const [shown, setShown] = useState(reduced);
  useEffect(() => {
    if (reduced) return;
    const el = ref.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setShown(true);
          obs.disconnect();
        }
      },
      { threshold: 0.2 },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [reduced]);
  return { ref, shown };
}

export default function Enforcement() {
  const reduced = useReducedMotion();
  const [active, setActive] = useState(0);
  const stepRefs = useRef<(HTMLDivElement | null)[]>([]);
  const [rotIdx, setRotIdx] = useState(0);

  /* Whichever step's midpoint sits closest to the viewport's vertical
     center is "active" — computed fresh on every scroll frame (rAF
     throttled), not via IntersectionObserver enter/exit thresholds. A
     percentage-band observer only fires at band-edge crossings, which
     lags roughly a full step whenever steps are taller than the band —
     confirmed while building this: scrolling step 3 to center still
     showed step 2 as active. Reading the actual nearest midpoint tracks
     scroll position exactly, with zero lag either direction. */
  useEffect(() => {
    if (reduced) return;
    let ticking = false;
    const update = () => {
      ticking = false;
      const center = window.innerHeight / 2;
      let bestIdx = 0;
      let bestDist = Infinity;
      stepRefs.current.forEach((el, i) => {
        if (!el) return;
        const r = el.getBoundingClientRect();
        const dist = Math.abs(r.top + r.height / 2 - center);
        if (dist < bestDist) {
          bestDist = dist;
          bestIdx = i;
        }
      });
      setActive(bestIdx);
    };
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [reduced]);

  /* Rotates which "other" destructive action shows in step 2 — the point
     being made is breadth (any command, any system), so the example
     itself shouldn't sit still. */
  useEffect(() => {
    if (reduced) return;
    const t = setInterval(() => setRotIdx((n) => (n + 1) % OTHER_ACTIONS.length), 2600);
    return () => clearInterval(t);
  }, [reduced]);

  const surfaces = useReveal<HTMLDivElement>(reduced);
  const outcome = useReveal<HTMLDivElement>(reduced);
  const audit = useReveal<HTMLDivElement>(reduced);

  return (
    <section className="enf" id="architecture">
      <div className="wrap">
        <div className="enf-head">
          <span className="eyebrow">
            <I.Shield className="ico" />
            Policy Decision Point · every connector
          </span>
          <RevealText
            as="h2"
            lines={[
              <>The <code>ALTER TABLE</code>. The <code>rm -rf</code>. The prod deploy.</>,
              "Resolved through one policy engine, every time.",
            ]}
          />
          <p className="enf-sub">
            Every tool call Kryex Code makes — database, MCP, infrastructure, deploy — resolves
            through <strong>one policy engine</strong> on the server before it runs. Not
            application logic to trust, not a wrapper the agent can talk its way around. Shell
            commands are checked against the same policy engine, against an admin-set, default-deny
            shell policy.
          </p>
        </div>

        {/* ── Governed surfaces — the breadth claim, up front ── */}
        <div className={`enf-surfaces ${surfaces.shown ? "shown" : ""}`} ref={surfaces.ref}>
          {SURFACES.map((s, i) => {
            const Icon = I[s.icon];
            return (
              <div className="enf-surface" key={s.label} style={{ transitionDelay: `${i * 60}ms` }}>
                <Icon className="ico ico-sm" />
                <div>
                  <div className="enf-surface-label">{s.label}</div>
                  <div className="enf-surface-ex">{s.ex}</div>
                </div>
              </div>
            );
          })}
        </div>

        <p className="enf-worked-label">
          <I.ArrowRight className="ico ico-xs" />
          One governed call, traced end to end
          <span className="enf-worked-example">— example: a developer with read-only access</span>
        </p>

        <div className="enf-grid">
          {/* ── Sticky visual (desktop) ── */}
          <div className="enf-sticky-col">
            <div className="enf-sticky">
              <div className="enf-rail-wrap">
                <PlaneRail plane={STEPS[active].plane} />
                <PlaneLabels plane={STEPS[active].plane} />
              </div>
              <div className="enf-visual-frame" key={active}>
                <StepVisual index={active} rotIdx={rotIdx} />
              </div>
            </div>
          </div>

          {/* ── Steps ── */}
          <div className="enf-steps">
            {STEPS.map((s, i) => (
              <div
                className={`enf-step ${active === i ? "active" : ""}`}
                key={s.n}
                ref={(el) => {
                  stepRefs.current[i] = el;
                }}
              >
                <div className="enf-step-num">{s.n}</div>
                <div className="enf-step-body">
                  <h3>{s.title}</h3>
                  <p>{s.lede}</p>
                  <div className="enf-step-visual-mobile">
                    <div className="enf-rail-wrap">
                      <PlaneRail plane={s.plane} />
                      <PlaneLabels plane={s.plane} />
                    </div>
                    <StepVisual index={i} rotIdx={rotIdx} />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* ── Outcome ── */}
        <div className={`enf-outcomes ${outcome.shown ? "shown" : ""}`} ref={outcome.ref}>
          <div className="enf-outcome denied">
            <div className="enf-outcome-head">
              <I.X className="ico ico-sm" />
              Outcome — denied
            </div>
            <p>
              The write never executes. Credentials live in the vault and the decision is
              enforced server-side — no config to edit, no key to steal. The refusal is data the
              model can explain, not an opaque error.
            </p>
          </div>
          <div className="enf-outcome alt">
            <div className="enf-outcome-head ok">
              <I.Check className="ico ico-sm" />
              Alternate — write + approve-first
            </div>
            <p>
              If the grant included <code>WRITE</code> with the <code>approve-first</code>
              {" "}modifier: the proxy holds the call, a team admin gets it in their approvals
              inbox, and on approval the proxy executes with vault credentials — the result
              streams back into the same session. The agent waits. The developer does nothing
              special.
            </p>
          </div>
        </div>

        {/* ── Audit event — assembles as a glass card, not a JSON dump ── */}
        <AuditCard shown={audit.shown} rootRef={audit.ref} />
      </div>
    </section>
  );
}

/* ═══ The plane rail — a real, small, animated SVG diagram tying the
   functional walkthrough back to the architecture. Not decorative: the
   filled node IS which layer just acted, updating live off the same
   `active` step the text and card respond to. ═══ */
function PlaneRail({ plane }: { plane: Plane }) {
  const idx = PLANES.findIndex((p) => p.id === plane);
  const n = PLANES.length;

  return (
    <svg className="enf-rail" viewBox="0 0 400 60" preserveAspectRatio="none" aria-hidden="true">
      <line x1="4" y1="30" x2="396" y2="30" className="enf-rail-line" />
      {PLANES.map((p, i) => {
        const x = 4 + (392 * i) / (n - 1);
        return (
          <g key={p.id} className={i === idx ? "enf-rail-node active" : "enf-rail-node"}>
            <circle cx={x} cy={30} r={i === idx ? 7 : 5} />
            {i === idx && <circle cx={x} cy={30} r="12" className="enf-rail-pulse" />}
          </g>
        );
      })}
    </svg>
  );
}

/* Labels beside the rail — kept as HTML (not SVG text) so they inherit
   real typography and stay crisp at any zoom. */
function PlaneLabels({ plane }: { plane: Plane }) {
  return (
    <div className="enf-rail-labels">
      {PLANES.map((p) => (
        <span key={p.id} className={p.id === plane ? "active" : ""}>
          {p.label}
        </span>
      ))}
    </div>
  );
}

/* One visual per step, built from the hero window's own card vocabulary
   (.kx-tool-row, .kx-cmd, .kx-err-card) — proof of the product's chrome,
   not a second illustration style invented for the marketing page. */
function StepVisual({ index, rotIdx }: { index: number; rotIdx: number }) {
  switch (index) {
    case 0:
      return (
        <div className="enf-card">
          <div className="enf-card-head">
            <SvgPulseDot /> Manifest — this session
          </div>
          <div className="kx-tool-row">
            <div className="kx-trow-head">
              <span className="kx-t-verb">Grant</span>
              <span className="kx-t-target">orders_db.query</span>
              <span className="kx-fill" />
              <span className="kx-t-stat ok">READ</span>
            </div>
          </div>
          <div className="kx-tool-row">
            <div className="kx-trow-head">
              <span className="kx-t-verb">Grant</span>
              <span className="kx-t-target">write ops</span>
              <span className="kx-fill" />
              <span className="kx-t-stat">stub · no schema</span>
            </div>
          </div>
          <p className="enf-card-foot">Every connected system, resolved the same way — not just this one.</p>
        </div>
      );
    case 1: {
      const other = OTHER_ACTIONS[rotIdx];
      return (
        <div className="enf-card">
          <div className="enf-card-head">The model emits</div>
          <code className="kx-cmd enf-cmd">
            query(&quot;DELETE FROM orders WHERE id = 8841&quot;)
          </code>
          <div className="enf-or">
            <span>or, just as easily</span>
          </div>
          <div className="enf-rotator" key={rotIdx}>
            <span className="enf-rot-verb">{other.verb}</span>
            <span className="enf-rot-target">{other.target}</span>
            <span className="enf-rot-kind">{other.kind}</span>
          </div>
        </div>
      );
    }
    case 2:
      return (
        <div className="enf-card">
          <div className="enf-card-head">Tool Proxy — enforced server-side</div>
          <div className="kx-tool-row">
            <div className="kx-trow-head">
              <span className="kx-t-verb">Classify</span>
              <span className="kx-t-target">SQL statement</span>
              <span className="kx-fill" />
              <span className="kx-t-stat">class = WRITE</span>
            </div>
          </div>
          <SvgIntercept />
        </div>
      );
    case 3:
      return (
        <div className="kx-err-card enf-card-bare">
          <div className="kx-err-head">
            <I.Lock className="ico ico-sm kx-err-ico" />
            <span className="kx-err-summary">Blocked — orders_db.query</span>
            <span className="kx-caps">
              <span className="kx-cap have">READ</span>
              <I.ArrowRight className="ico ico-xs" />
              <span className="kx-cap need">WRITE</span>
            </span>
          </div>
          <div className="kx-err-hint">
            Grant <strong>G-142</strong> fired: capability <strong>READ &lt; WRITE</strong>.
            <span className="kx-err-audit">
              <I.Shield className="ico ico-xs" /> Denied before execution · reason trail attached
            </span>
          </div>
        </div>
      );
    default:
      return (
        <div className="enf-card">
          <div className="enf-card-head">What the developer sees</div>
          <p className="enf-quote">
            &ldquo;Read-only access to Orders DB. Request write access?&rdquo;
          </p>
          <span className="kx-approval-btn primary enf-inline-btn">Request write access</span>
        </div>
      );
  }
}

function SvgPulseDot() {
  return (
    <svg width="8" height="8" viewBox="0 0 8 8" className="enf-pulse-dot" aria-hidden="true">
      <circle cx="4" cy="4" r="4" />
    </svg>
  );
}

/* A tiny animated intercept glyph — a dashed line running into a solid
   stop, dashes flowing to read as "in transit, then caught". */
function SvgIntercept() {
  return (
    <svg viewBox="0 0 300 40" className="enf-intercept" aria-hidden="true">
      <line x1="4" y1="20" x2="230" y2="20" className="enf-intercept-flow" />
      <line x1="242" y1="4" x2="242" y2="36" className="enf-intercept-wall" />
      <circle cx="242" cy="20" r="5" className="enf-intercept-stop" />
    </svg>
  );
}

/* ── Audit event, redesigned: fields assemble into a glass card rather
   than a static JSON dump, staggered on scroll-into-view. Same real
   fields as the hash-chained event — presentation only. ── */
const AUDIT_FIELDS: { k: string; v: string; accent?: "danger" }[] = [
  { k: "actor", v: "dev-a@corp.com" },
  { k: "session", v: "s_9f27" },
  { k: "tool", v: "orders_db.query" },
  { k: "op_class", v: "WRITE" },
  { k: "decision", v: "DENY", accent: "danger" },
  { k: "grant", v: "G-142" },
  { k: "reason", v: "capability READ < WRITE" },
];

function AuditCard({ shown, rootRef }: { shown: boolean; rootRef: React.Ref<HTMLDivElement> }) {
  return (
    <div className={`enf-audit ${shown ? "shown" : ""}`} ref={rootRef}>
      <div className="enf-audit-label">
        <I.Shield className="ico ico-sm" />
        Every path ends here — append-only, hash-chained, customer-owned
      </div>
      <div className="enf-glass">
        <div className="enf-glass-top">
          <span className="enf-glass-ts">2026-07-16T10:41:07Z</span>
          <span className="enf-glass-hash">b30c… → 77ax…</span>
        </div>
        <div className="enf-glass-fields">
          {AUDIT_FIELDS.map((f, i) => (
            <div
              className={`enf-field ${f.accent === "danger" ? "danger" : ""}`}
              key={f.k}
              style={{ transitionDelay: shown ? `${140 + i * 70}ms` : "0ms" }}
            >
              <span className="enf-field-k">{f.k}</span>
              <span className="enf-field-v">{f.v}</span>
            </div>
          ))}
        </div>
      </div>
      <p className="enf-audit-note">
        The auditor replays any session as a timeline — what the agent tried, what was allowed,
        what was blocked, and which grant decided it.
      </p>
    </div>
  );
}
