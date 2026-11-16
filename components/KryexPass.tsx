"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

/* ═══════════════════════════════════════════════════════════════════════
   Kryex Pass — one pass, every model.

   The idea in one object: the Pass stays exactly the same while the model
   behind it changes. A small ledger under it shows the work — each task on a
   different model, all drawn from one balance. Then the contrast that sells
   it: five accounts, five keys, five bills, against one Pass.

   House rules (memory: designed, not generated): flat surfaces, hairlines,
   mono labels, two-tone headlines; no glows, no gradient text. No prices or
   terms — none are set. Claude models carry versions; other families don't.
   ═══════════════════════════════════════════════════════════════════════ */

const RUNS = [
  // Best first: the card opens on the top models, then every major lab, Chinese labs included.
  { model: "Claude Opus 5.5", maker: "Anthropic", task: "Plan the CSV export" },
  { model: "GPT-6 Astra", maker: "OpenAI", task: "Review the change" },
  { model: "Claude Fable 5.2", maker: "Anthropic", task: "Design the landing page" },
  { model: "Gemini", maker: "Google", task: "Read the 400-page spec" },
  { model: "Kimi K3.1 Pro", maker: "Moonshot AI", task: "Refactor the billing module" },
  { model: "DeepSeek", maker: "DeepSeek", task: "Find the race condition" },
  { model: "GLM", maker: "Zhipu AI", task: "Write the API docs" },
  { model: "Qwen Coder", maker: "Alibaba", task: "Write the migrations" },
  { model: "Claude Sonnet 5.5", maker: "Anthropic", task: "Fix invoice rounding" },
  { model: "Llama", maker: "Meta", task: "Summarise the pull request" },
  { model: "Mistral", maker: "Mistral AI", task: "Translate the error messages" },
  { model: "Claude Haiku 5.5", maker: "Anthropic", task: "Name the commits" },
];

const WITHOUT = [
  { who: "Anthropic", key: "sk-ant-api03-••••••••" },
  { who: "OpenAI", key: "sk-proj-••••••••••" },
  { who: "Google AI Studio", key: "AIzaSy••••••••••" },
  { who: "Moonshot AI", key: "sk-••••••••••••" },
  { who: "DeepSeek", key: "sk-••••••••••••" },
  { who: "Zhipu AI", key: "••••••••.••••••" },
  { who: "Alibaba Cloud", key: "sk-••••••••••••" },
  { who: "Mistral", key: "••••••••••••••••" },
];

function usePrefersReducedMotion() {
  const [r, setR] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setR(mq.matches);
    const on = () => setR(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return r;
}

/* The waitlist (app/api/pass-waitlist): email, and optionally which models
   they'd use most -- demand per provider before Kryex Pass has a price. */
const WAIT_MODELS = ["Claude", "GPT", "Gemini", "Kimi", "DeepSeek", "GLM", "Qwen", "Mistral", "Llama", "Other"];

type WaitErr = { message: string; retry: boolean };
const EMAIL_OK = /^[^\s@<>"'(),;:\\]+@[^\s@<>"'(),;:\\]+\.[^\s@<>"'(),;:\\]+$/;   // same check as the server

function Waitlist() {
  const [email, setEmail] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [state, setState] = useState<"idle" | "sending" | "done">("idle");
  const [already, setAlready] = useState(false);
  const [err, setErr] = useState<WaitErr | null>(null);
  const [honey, setHoney] = useState("");
  const [loadedAt] = useState(() => Date.now());

  const toggle = (m: string) => setPicked((p) => (p.includes(m) ? p.filter((x) => x !== m) : [...p, m]));

  /* The server answers at once (the emails go out after the reply), so this is
     normally well under a second; past 10 s it's treated as a network problem
     the visitor can retry. */
  async function send() {
    if (state === "sending") return;
    const value = email.trim();
    if (!EMAIL_OK.test(value)) {
      setErr({ message: "That doesn't look like an email address. Check it and try again.", retry: false });
      return;
    }
    setErr(null);
    setState("sending");
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 10_000);
    try {
      const r = await fetch("/api/pass-waitlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: value, models: picked, website: honey, loadedAt }),
        signal: ctl.signal,
      });
      const j = await r.json().catch(() => ({}));
      if (r.ok && j.ok) { setAlready(!!j.already); setState("done"); return; }
      setState("idle");
      if (r.status === 429) {
        const wait = Number(r.headers.get("retry-after")) || 0;
        const mins = wait ? Math.max(1, Math.ceil(wait / 60)) : 0;
        setErr({ message: `Too many tries from this connection. Please try again${mins ? ` in ${mins} minute${mins > 1 ? "s" : ""}` : " in a few minutes"}.`, retry: false });
      } else if (r.status === 400) {
        setErr({ message: typeof j.error === "string" ? j.error : "Please check your email address.", retry: false });
      } else {
        setErr({ message: typeof j.error === "string" ? j.error : "Something went wrong on our side.", retry: true });
      }
    } catch {
      setState("idle");
      setErr({ message: ctl.signal.aborted ? "That took too long. Your connection may be slow." : "Couldn't reach Kryex. Check your connection.", retry: true });
    } finally {
      clearTimeout(timer);
    }
  }

  if (state === "done") {
    return (
      <div className="kp-wl-done" role="status">
        <span className="kp-wl-check" aria-hidden="true">✓</span>
        <div>
          <strong>{already ? "You're already on the list." : "You're on the list."}</strong>
          <span>We&apos;ll email {email.trim()} when Kryex Pass opens.</span>
        </div>
      </div>
    );
  }

  return (
    <form className="kp-wl" onSubmit={(e) => { e.preventDefault(); send(); }} noValidate>
      <div className="kp-wl-row">
        <label className="kp-sr" htmlFor="kp-wl-email">Email</label>
        <input
          id="kp-wl-email"
          type="email"
          required
          autoComplete="email"
          placeholder="you@company.com"
          value={email}
          onChange={(e) => { setEmail(e.target.value); if (err && !err.retry) setErr(null); }}
          maxLength={254}
          aria-invalid={!!err && !err.retry}
        />
        <button className="btn btn-primary" type="submit" disabled={state === "sending"}>
          {state === "sending" ? <><span className="kp-spin" aria-hidden="true" />Joining…</> : "Join the waitlist"}
        </button>
      </div>
      {/* Honeypot: hidden from people, filled in by simple bots. */}
      <input className="kp-hp" type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" value={honey} onChange={(e) => setHoney(e.target.value)} />
      {err && (
        <div className="kp-wl-pop" role="alertdialog" aria-live="assertive" aria-label="Couldn't join the waitlist">
          <span className="kp-wl-pop-ico" aria-hidden="true">!</span>
          <p>{err.message}</p>
          <div className="kp-wl-pop-act">
            {err.retry && <button type="button" className="kp-wl-retry" onClick={send} disabled={state === "sending"}>Try again</button>}
            <button type="button" className="kp-wl-x" aria-label="Dismiss" onClick={() => setErr(null)}>×</button>
          </div>
        </div>
      )}
      <fieldset className="kp-wl-models">
        <legend>Which models would you use most? <span>Optional</span></legend>
        <div>
          {WAIT_MODELS.map((m) => (
            <button key={m} type="button" aria-pressed={picked.includes(m)} className={picked.includes(m) ? "on" : ""} onClick={() => toggle(m)}>
              {m}
            </button>
          ))}
        </div>
      </fieldset>
    </form>
  );
}

/* The Pass and its ledger -- shared by /pass and the home page. */
export function PassStage() {
  const reduced = usePrefersReducedMotion();
  const [i, setI] = useState(0);            // the run on the Pass right now
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (reduced || paused) return;
    const t = setInterval(() => setI((n) => (n + 1) % RUNS.length), 2600);
    return () => clearInterval(t);
  }, [reduced, paused]);

  const run = RUNS[i];
  const used = (i + 1) / (RUNS.length + 3);   // one balance, drawn down by every model
  const ledger = RUNS.slice(0, i + 1).slice(-4).reverse();

  return (
    <section className="kp-stage" aria-label="One Kryex Pass, used across models">
      <div className="wrap kp-stage-grid">
        <div className="kp-card-col" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
          <div className="kp-card">
            <div className="kp-card-top">
              <span className="kp-card-brand">
                <span className="kp-mark" aria-hidden="true">K</span>
                Kryex Pass
              </span>
              <span className="kp-card-id">•••• 2026</span>
            </div>

            <div className="kp-card-now">
              <span className="kp-label">Now running</span>
              <span className="kp-model" key={run.model}>{run.model}</span>
              <span className="kp-maker" key={run.maker + i}>{run.maker} · no key on this machine</span>
            </div>

            <div className="kp-card-foot">
              <div className="kp-balance">
                <span className="kp-label">Balance</span>
                <span className="kp-bar"><span style={{ transform: `scaleX(${1 - used})` }} /></span>
              </div>
              <span className="kp-holder">Alex Chen</span>
            </div>
          </div>
          <p className="kp-caption">The card never changes. The model behind it does.</p>
        </div>

        <div className="kp-side">
          <div className="kp-picker" role="tablist" aria-label="Models on the Pass">
            {RUNS.map((r, n) => (
              <button
                key={r.model}
                type="button"
                role="tab"
                aria-selected={n === i}
                className={n === i ? "on" : ""}
                onClick={() => { setI(n); setPaused(true); }}
              >
                {r.model}
              </button>
            ))}
          </div>

          <div className="kp-ledger">
            <div className="kp-ledger-head">
              <span>Today, in Kryex Code</span>
              <span>Paid with</span>
            </div>
            <ol>
              {ledger.map((r) => (
                <li key={r.task}>
                  <span className="kp-task">{r.task}</span>
                  <span className="kp-on">{r.model}</span>
                  <span className="kp-paid">Kryex Pass</span>
                </li>
              ))}
            </ol>
            <div className="kp-ledger-foot">{ledger.length > 1 ? `${new Set(ledger.map((r) => r.maker)).size} providers · 1 pass · 0 keys` : "1 pass · 0 keys"}</div>
          </div>
        </div>
      </div>
    </section>
  );
}

export default function KryexPass() {
  return (
    <>
      {/* ── 1. The promise ───────────────────────────────────────────── */}
      <section className="kp-hero">
        <div className="wrap">
          <span className="kp-eyebrow">Kryex Pass <em>Coming soon</em></span>
          <h1>
            One pass. Any model.
            <br />
            <span className="kp-muted">No markup.</span>
          </h1>
          <p className="kp-sub">
            Pay Kryex once and use Claude, GPT, Gemini, Kimi, DeepSeek, GLM and more inside Kryex Code. No API keys,
            no account with each provider, one bill.
          </p>
          <div className="kp-cta">
            <a className="btn btn-primary" href="#waitlist">Join the waitlist</a>
          </div>
        </div>
      </section>

      <PassStage />

      {/* ── 3. The contrast ──────────────────────────────────────────── */}
      <section className="kp-vs">
        <div className="wrap">
          <h2>
            Today, every model is another account.{" "}
            <span className="kp-muted">With Kryex Pass, it&apos;s one.</span>
          </h2>
          <div className="kp-vs-grid">
            <div className="kp-vs-col">
              <div className="kp-vs-label">Without a pass</div>
              <ul>
                {WITHOUT.map((w) => (
                  <li key={w.who}>
                    <span>{w.who}</span>
                    <code>{w.key}</code>
                  </li>
                ))}
              </ul>
              <div className="kp-vs-sum">8 accounts · 8 keys · 8 bills</div>
            </div>
            <div className="kp-vs-col kp-vs-one">
              <div className="kp-vs-label">With Kryex Pass</div>
              <ul>
                <li>
                  <span>Kryex Pass</span>
                  <code className="kp-signed">Signed in</code>
                </li>
              </ul>
              <div className="kp-unlocks">
                <span className="kp-label">Every model on it</span>
                <div className="kp-unlocks-list">
                  {RUNS.map((r) => <span key={r.model}>{r.model}</span>)}
                  <span className="kp-more">and more</span>
                </div>
              </div>
              <div className="kp-vs-sum">1 account · 0 keys · 1 bill</div>
            </div>
          </div>
        </div>
      </section>

      {/* ── 4. Three facts ───────────────────────────────────────────── */}
      <section className="kp-facts">
        <div className="wrap"><div className="kp-facts-grid">
          <div>
            <span className="kp-num">01</span>
            <h3>No API keys.</h3>
            <p>Sign in to Kryex Code and every model on the Pass is ready. Nothing to paste, nothing to rotate.</p>
          </div>
          <div>
            <span className="kp-num">02</span>
            <h3>Any model, any task.</h3>
            <p>Plan with one, review with another, switch whenever you like. The Pass goes with you.</p>
          </div>
          <div>
            <span className="kp-num">03</span>
            <h3>One bill.</h3>
            <p>One balance across every provider, instead of a separate account and invoice for each.</p>
          </div>
        </div></div>
      </section>

      {/* ── 5. Close ─────────────────────────────────────────────────── */}
      <section className="kp-close" id="waitlist">
        <div className="wrap">
          <h2>Kryex Pass is coming. <span className="kp-muted">Be first in.</span></h2>
          <p className="kp-close-sub">
            Join the waitlist and we&apos;ll email you when it opens. Nothing else.
          </p>
          <Waitlist />
          <p className="kp-meanwhile">
            Until then, Claude Opus 5.5, Sonnet 5.5 and Haiku 5.5 are included free in Kryex Code, no API key
            needed. <Link href="/download">Download Kryex Code</Link>
          </p>
        </div>
      </section>
    </>
  );
}

/* Home page (Individual): the same Pass as /pass, introduced in a sentence,
   with the way in to the waitlist. */
export function KryexPassHome() {
  return (
    <section className="kp-home" id="kryex-pass" aria-labelledby="kp-home-title">
      <div className="wrap">
        <span className="kp-eyebrow">Kryex Pass <em>Coming soon</em></span>
        <h2 id="kp-home-title">
          One pass. Any model. <span className="kp-muted">No markup.</span>
        </h2>
        <p className="kp-sub">
          Pay Kryex once and use Claude, GPT, Gemini, Kimi, DeepSeek, GLM and more inside Kryex Code. No API keys, no
          account with each provider, one bill.
        </p>
        <div className="kp-cta">
          <Link className="btn btn-primary" href="/pass#waitlist">Join the waitlist</Link>
          <Link className="btn btn-outline" href="/pass">See Kryex Pass</Link>
        </div>
      </div>
      <PassStage />
    </section>
  );
}
