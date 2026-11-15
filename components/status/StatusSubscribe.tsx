"use client";

import { useEffect, useState } from "react";

/* Subscribe to status emails (app/api/status-subscribe -> Kryex Cloud). Double opt-in: the person gets a
   confirmation email first. Also shows the result of the confirm / unsubscribe links (?subscribed=1 /
   ?unsubscribed=1), read in the browser so the page itself stays cached. */
const EMAIL_OK = /^[^\s@<>"'(),;:\\]+@[^\s@<>"'(),;:\\]+\.[^\s@<>"'(),;:\\]+$/;

export function StatusNotice() {
  const [msg, setMsg] = useState("");
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    if (q.get("subscribed") === "1") setMsg("You're subscribed. We'll email you when something affects Kryex, and when it's fixed.");
    else if (q.get("unsubscribed") === "1") setMsg("You're unsubscribed. You won't get any more status emails.");
  }, []);
  if (!msg) return null;
  return (
    <div className="sp-notice" role="status">
      <span className="sp-notice-check" aria-hidden="true">✓</span>
      <span>{msg}</span>
      <button type="button" aria-label="Dismiss" onClick={() => setMsg("")}>×</button>
    </div>
  );
}

export default function StatusSubscribe() {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "done">("idle");
  const [err, setErr] = useState<{ message: string; retry: boolean } | null>(null);
  const [honey, setHoney] = useState("");
  const [loadedAt] = useState(() => Date.now());

  async function send() {
    if (state === "sending") return;
    const value = email.trim();
    if (!EMAIL_OK.test(value)) { setErr({ message: "That doesn't look like an email address. Check it and try again.", retry: false }); return; }
    setErr(null);
    setState("sending");
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 10_000);
    try {
      const r = await fetch("/api/status-subscribe", {
        method: "POST", headers: { "Content-Type": "application/json" }, signal: ctl.signal,
        body: JSON.stringify({ email: value, website: honey, loadedAt }),
      });
      const j = await r.json().catch(() => ({}));
      if (r.ok && j.ok) { setState("done"); return; }
      setState("idle");
      if (r.status === 429) setErr({ message: "Too many tries from this connection. Please try again in a few minutes.", retry: false });
      else if (r.status === 400) setErr({ message: typeof j.error === "string" ? j.error : "Please check your email address.", retry: false });
      else setErr({ message: typeof j.error === "string" ? j.error : "Something went wrong on our side.", retry: true });
    } catch {
      setState("idle");
      setErr({ message: ctl.signal.aborted ? "That took too long. Your connection may be slow." : "Couldn't reach Kryex. Check your connection.", retry: true });
    } finally {
      clearTimeout(t);
    }
  }

  if (state === "done") {
    return (
      <div className="sp-sub-done" role="status">
        <span className="sp-notice-check" aria-hidden="true">✓</span>
        <div>
          <strong>Check your inbox.</strong>
          <span>We sent a confirmation link to {email.trim()}. Click it and you&apos;re subscribed.</span>
        </div>
      </div>
    );
  }

  return (
    <form className="sp-sub" onSubmit={(e) => { e.preventDefault(); send(); }} noValidate>
      <div className="sp-sub-row">
        <label className="sp-sr" htmlFor="sp-sub-email">Email</label>
        <input id="sp-sub-email" type="email" required autoComplete="email" placeholder="you@company.com" maxLength={254}
          value={email} onChange={(e) => { setEmail(e.target.value); if (err && !err.retry) setErr(null); }} aria-invalid={!!err && !err.retry} />
        <button className="btn btn-primary" type="submit" disabled={state === "sending"}>
          {state === "sending" ? "Subscribing…" : "Subscribe"}
        </button>
      </div>
      <input className="sp-hp" type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" value={honey} onChange={(e) => setHoney(e.target.value)} />
      {err && (
        <div className="sp-err" role="alert">
          <span>{err.message}</span>
          {err.retry && <button type="button" onClick={send}>Try again</button>}
        </div>
      )}
      <p className="sp-sub-fine">Incidents, maintenance and fixes only. One click to unsubscribe from any email.</p>
    </form>
  );
}
