"use client";

import { useState } from "react";
import * as I from "./Icons";
import { useReducedMotion, useReveal } from "./useReveal";
import RevealText from "./RevealText";

/* ═══════════════════════════════════════════════════════════════════════
   The audit chain — grounded in product doc §15 "Audit, Compliance, and
   the Customer-Owned Evidence Trail": append-only, hash-chained, no code
   path that updates or deletes a row, evidence the customer owns and
   Kryex Labs cannot read.

   REVISED (2026-08-08): the first version led with the raw field grid —
   `actor: dev-b@corp.com`, `op_class: WRITE` — as the primary way to read
   each event. Deepak's complaint was specific and correct: that reads as
   metadata, not information, exactly the failure mode his Claude Docs
   screenshot doesn't have — real technical detail presented as prose
   with hierarchy (bold terms inline, real sentences), not a dump styled
   to look technical. Fixed by putting a plain-English headline + one
   sentence of explanation FIRST for every event, with the exact
   `.enf-glass` field grid demoted to an optional "View raw event"
   expansion — the technical proof is still one click away for anyone
   who wants it, but reading the story no longer requires parsing a
   key-value table first. Progressive disclosure, not dumbing down.

   Still reuses the real `.enf-glass`/`.enf-field` chrome from
   Enforcement.tsx for that expanded detail — the instruction to keep the
   same high-level chrome as the home page applies to the technical
   layer, not the primary reading layer, which is new here on purpose.
   ═══════════════════════════════════════════════════════════════════════ */

type Field = { k: string; v: string; accent?: "danger" | "ok" };

type Event = {
  ts: string;
  hash: string;
  prevHash: string | null;
  icon: keyof typeof I;
  tone: "ok" | "danger" | "neutral";
  headline: string;
  detail: string;
  fields: Field[];
};

const CHAIN: Event[] = [
  {
    ts: "2026-08-05T09:12:03Z",
    hash: "a91f2c…",
    prevHash: null,
    icon: "Check",
    tone: "ok",
    headline: "Dev B reads the orders database.",
    detail: "Allowed — grant G-118 gives Dev B READ on orders_db.",
    fields: [
      { k: "actor", v: "dev-b@corp.com" },
      { k: "tool", v: "orders_db.query" },
      { k: "op_class", v: "READ" },
      { k: "decision", v: "ALLOW", accent: "ok" },
      { k: "grant", v: "G-118" },
    ],
  },
  {
    ts: "2026-08-05T09:14:41Z",
    hash: "6c024d…",
    prevHash: "a91f2c…",
    icon: "Lock",
    tone: "danger",
    headline: "Dev B's agent tries to write to the same database.",
    detail: "Blocked before it ran — there is no grant on file that permits a write.",
    fields: [
      { k: "actor", v: "dev-b@corp.com" },
      { k: "tool", v: "orders_db.query" },
      { k: "op_class", v: "WRITE" },
      { k: "decision", v: "DENY", accent: "danger" },
      { k: "reason", v: "no grant on file" },
    ],
  },
  {
    ts: "2026-08-05T09:15:02Z",
    hash: "e774a1…",
    prevHash: "6c024d…",
    icon: "Send",
    tone: "neutral",
    headline: "Dev B requests write access, with a reason.",
    detail: "“Hotfix — bad price on order 43.” Lands directly in the admin's approvals inbox.",
    fields: [
      { k: "actor", v: "dev-b@corp.com" },
      { k: "event", v: "access_request" },
      { k: "resource", v: "orders_db" },
      { k: "requested", v: "WRITE" },
      { k: "justification", v: "hotfix — bad price on order 43" },
    ],
  },
  {
    ts: "2026-08-05T09:22:18Z",
    hash: "10bf3e…",
    prevHash: "e774a1…",
    icon: "Check",
    tone: "ok",
    headline: "An admin grants WRITE, scoped to Dev B's own team.",
    detail: "The grant is bounded — team/payments only, not the whole database.",
    fields: [
      { k: "actor", v: "admin@corp.com" },
      { k: "event", v: "grant_created" },
      { k: "principal", v: "dev-b@corp.com" },
      { k: "capability", v: "WRITE", accent: "ok" },
      { k: "scope", v: "team/payments" },
    ],
  },
];

export default function AuditChain() {
  const reduced = useReducedMotion();
  const reveal = useReveal<HTMLDivElement>(reduced);
  const [expanded, setExpanded] = useState<number | null>(null);

  return (
    <section className="sec-audit" id="audit">
      <div className="wrap">
        <div className={`sec-audit-inner ${reveal.shown ? "shown" : ""}`} ref={reveal.ref}>
          <span className="sec-eyebrow">The evidence trail</span>
          <RevealText as="h2" lines={["Every decision writes one event. The chain proves none were edited."]} />
          <p className="sec-sub">
            Append-only, hash-chained — each event&apos;s hash incorporates the one before it, the
            same tamper-evidence construction built to survive an audit challenge of &ldquo;how do
            we know this log wasn&apos;t altered after the fact?&rdquo; There is no code path in
            Kryex that updates or deletes an audit row. One real session, four linked events:
          </p>

          <div className="sec-chain">
            {CHAIN.map((event, i) => {
              const Icon = I[event.icon] as (p: { className?: string }) => React.ReactElement;
              const isOpen = expanded === i;
              return (
                <div className="sec-chain-item" key={event.hash} style={{ ["--i" as string]: i }}>
                  {i > 0 && (
                    <div className="sec-chain-link">
                      <span className="sec-chain-link-line" />
                      <span className="sec-chain-link-label">
                        prev_hash <I.ArrowRight className="ico ico-xs" /> {event.prevHash}
                      </span>
                    </div>
                  )}

                  <div className="sec-event">
                    <span className={`sec-event-ico ${event.tone}`}>
                      <Icon className="ico" />
                    </span>
                    <div className="sec-event-body">
                      <div className="sec-event-top">
                        <h3>{event.headline}</h3>
                        <span className="sec-event-ts">{event.ts.replace("T", " ").replace("Z", " UTC")}</span>
                      </div>
                      <p>{event.detail}</p>
                      <button
                        type="button"
                        className="sec-event-toggle"
                        onClick={() => setExpanded(isOpen ? null : i)}
                        aria-expanded={isOpen}
                      >
                        <I.ChevronDown className={`ico ico-xs ${isOpen ? "open" : ""}`} />
                        {isOpen ? "Hide raw event" : "View raw event"}
                      </button>

                      {isOpen && (
                        <div className="enf-glass sec-chain-card">
                          <div className="enf-glass-top">
                            <span className="enf-glass-ts">{event.ts}</span>
                            <span className="enf-glass-hash">{event.hash}</span>
                          </div>
                          <div className="enf-glass-fields">
                            {event.fields.map((f) => (
                              <div className={`enf-field open ${f.accent ?? ""}`} key={f.k}>
                                <span className="enf-field-k">{f.k}</span>
                                <span className="enf-field-v">{f.v}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <p className="sec-audit-footer">
            <I.Lock className="ico ico-xs" />
            In a self-hosted deployment this table lives in your database. Kryex Labs does not
            store or have access to your audit data, and has no operational dependency on ever
            seeing it.
          </p>
        </div>
      </div>
    </section>
  );
}
