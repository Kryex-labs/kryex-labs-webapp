"use client";

import { useEffect, useRef, useState } from "react";

/* ═══════════════════════════════════════════════════════════════════════
   Enterprise demo: Sam's screen, in Kryex Admin — beside Maya's Kryex Code,
   never inside it. A different person on a different machine: Maya's app
   only ever shows her own consent; every grant and approval happens here.

   Driven by the replay in the iframe (replay-host.js posts
   { kind: "kryex-demo-admin", type }): Kryex Server refusing Maya's UPDATE,
   her access request arriving, the held call arriving, and the moments Sam
   decides each one. Same numbers and wording as the recorded session. ═══ */

type Req = "none" | "pending" | "approving" | "approved";
type AuditRow = { at: string; ev: string; text: string; tone: "red" | "amber" | "green" | "" };

const now = () => new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });

export default function AdminScreen() {
  const [request, setRequest] = useState<Req>("none");
  const [held, setHeld] = useState<Req>("none");
  const [hold, setHold] = useState(false);
  const [audit, setAudit] = useState<AuditRow[]>([]);
  const timers = useRef<number[]>([]);

  useEffect(() => {
    const log = (ev: string, text: string, tone: AuditRow["tone"]) =>
      setAudit((a) => [{ at: now(), ev, text, tone }, ...a].slice(0, 6));
    const later = (ms: number, fn: () => void) => { timers.current.push(window.setTimeout(fn, ms)); };
    const on = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.data?.kind !== "kryex-demo-admin") return;
      const { type, which } = e.data as { type: string; which?: string };
      if (type === "denied") log("tool.decision", "maya · UPDATE customers on ledger_prod — DENY (READ < WRITE)", "red");
      if (type === "request") { setRequest("pending"); log("access.request", "#4021 · maya asks for WRITE on ledger_prod", "amber"); }
      if (type === "held") { setHeld("pending"); log("tool.decision", "#4022 · maya · UPDATE on ledger_prod — HELD for approval", "amber"); }
      if (type === "decide" && which === "grant") {
        later(1400, () => setHold(true));
        later(2500, () => setRequest("approving"));
        later(2760, () => { setRequest("approved"); log("approval.decided", "#4021 approved by sam · WRITE, every call held", "green"); });
      }
      if (type === "decide" && which === "approve") {
        later(2000, () => setHeld("approving"));
        later(2260, () => { setHeld("approved"); log("approval.decided", "#4022 approved by sam · ran once · 1 row", "green"); });
      }
    };
    window.addEventListener("message", on);
    const t = timers.current;
    return () => { window.removeEventListener("message", on); t.forEach(clearTimeout); };
  }, []);

  const waiting = (request === "pending" || request === "approving") || (held === "pending" || held === "approving");

  return (
    <aside className="kas" aria-label="Sam's screen: Kryex Admin">
      <div className="kas-bar">
        <span className="kas-logo">K</span>
        <span className="kas-app">Kryex Admin</span>
        <span className="kas-who">Sam · platform admin</span>
      </div>
      <p className="kas-note">Sam&apos;s screen. A different person, on a different machine.</p>

      <div className="kas-sec">
        Approvals {waiting && <span className="kas-count">{(request === "pending" || request === "approving" ? 1 : 0) + (held === "pending" || held === "approving" ? 1 : 0)}</span>}
      </div>

      {request === "none" && held === "none" && (
        <div className="kas-empty">Nothing waiting. Maya&apos;s grant on <code>ledger_prod</code>: <b>READ</b>.</div>
      )}

      {held !== "none" && (
        <div className={`kas-card ${held === "approved" ? "done" : ""}`}>
          <div className="kas-kicker">Held call · #4022</div>
          {held !== "approved" && (
            <>
              <div className="kas-title"><b>Maya</b> via Kryex Code · <code>ledger_prod</code> · <span className="kas-cap">WRITE</span></div>
              <pre>UPDATE customers SET tax_region = &apos;EU-DE&apos;{"\n"}WHERE id = 8842</pre>
            </>
          )}
          {held === "approved" ? (
            <div className="kas-ok">Approved · the UPDATE ran once · 1 row</div>
          ) : (
            <div className="kas-actions"><span>Deny</span><span className={`pri ${held === "approving" ? "press" : ""}`}>Approve and run</span></div>
          )}
        </div>
      )}

      {request !== "none" && (
        <div className={`kas-card ${request === "approved" ? "done" : ""}`}>
          <div className="kas-kicker">Access request · #4021</div>
          {request !== "approved" && (
            <>
              <div className="kas-title"><b>maya@example.com</b> asks for <span className="kas-cap">WRITE</span> on <code>ledger_prod</code></div>
              <blockquote>“Correct customer 8842’s tax_region (EU-FR to EU-DE); the billing address is in Germany.”</blockquote>
              <div className={`kas-check ${hold ? "on" : ""}`}><span className="kas-box" />Hold every call for approval</div>
              <div className="kas-actions"><span>Deny</span><span className={`pri ${request === "approving" ? "press" : ""}`}>Approve</span></div>
            </>
          )}
          {request === "approved" && <div className="kas-ok">Approved · Maya has WRITE on <code>ledger_prod</code>, every call held</div>}
        </div>
      )}

      <div className="kas-sec">Audit log</div>
      {audit.length === 0 ? (
        <div className="kas-empty">Every decision on governed connections lands here.</div>
      ) : (
        <ul className="kas-audit">
          {audit.map((r, i) => (
            <li key={audit.length - i}>
              <span className="kas-at">{r.at}</span>
              <span className={`kas-ev ${r.tone}`}>{r.ev}</span>
              <span className="kas-tx">{r.text}</span>
            </li>
          ))}
        </ul>
      )}
    </aside>
  );
}
