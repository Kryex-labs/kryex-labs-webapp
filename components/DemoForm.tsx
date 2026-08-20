"use client";

import { useEffect, useState } from "react";
import * as I from "./Icons";

/* Instant confirmation, background send — direct feedback: the visitor
   should never sit watching a spinner for the ~10s+ an SMTP round trip
   can take. The UI confirms the moment the form is submitted; the
   actual email send happens in the background afterward and its result
   is never blocking (a failure is logged, not surfaced as a stuck
   spinner — the request was already accepted). */
export default function DemoForm() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [company, setCompany] = useState("");
  const [message, setMessage] = useState("");
  const [website, setWebsite] = useState(""); // honeypot — see below
  const [sent, setSent] = useState(false);
  const [toast, setToast] = useState(false);
  const [sentEmail, setSentEmail] = useState("");
  const [loadedAt] = useState(() => Date.now());

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(false), 5000);
    return () => clearTimeout(t);
  }, [toast]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (sent) return;

    /* Honeypot + elapsed-time are sent alongside the real fields — the
       route decides what to do with them. The UI shows the same success
       state either way (real submission or silently-dropped bot), so a
       bot gets no signal telling it which fields to avoid next time. */
    const payload = { name, email, company, message, website, loadedAt };
    setSentEmail(email);
    setSent(true);
    setToast(true);

    fetch("/api/contact", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }).catch((err) => {
      // The visitor already sees confirmation — a delivery failure here
      // is ours to notice and fix, not theirs to wait on or retry.
      console.error("Demo request failed to send:", err);
    });
  };

  return (
    <>
      {toast && (
        <div className="demo-toast" role="status">
          <I.Check className="ico ico-sm" />
          Request sent — we&apos;ll be in touch within one business day.
        </div>
      )}

      {sent ? (
        <div className="demo-form demo-sent">
          <span className="demo-sent-ico">
            <I.Check className="ico" />
          </span>
          <h3>Request received.</h3>
          <p>
            We&apos;ll follow up at <strong>{sentEmail}</strong> within one business day.
          </p>
        </div>
      ) : (
        <form className="demo-form" onSubmit={submit}>
          {/* Honeypot — invisible to a real visitor (off-screen, not
              display:none, since some bots skip hidden fields), but a
              simple form-filling bot fills every input it finds. Any
              value here means the submission gets silently dropped
              server-side without exposing the fact anywhere the bot's
              response can see. */}
          <div className="demo-field-trap" aria-hidden="true">
            <label htmlFor="demo-website">Website</label>
            <input
              id="demo-website"
              name="website"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
              tabIndex={-1}
              autoComplete="off"
            />
          </div>

          <div className="demo-field">
            <label htmlFor="demo-name">Name</label>
            <input id="demo-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" required />
          </div>
          <div className="demo-field">
            <label htmlFor="demo-email">Work email</label>
            <input id="demo-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@company.com" required />
          </div>
          <div className="demo-field">
            <label htmlFor="demo-company">Company</label>
            <input id="demo-company" value={company} onChange={(e) => setCompany(e.target.value)} placeholder="Optional" />
          </div>
          <div className="demo-field">
            <label htmlFor="demo-message">Tell us about your environment</label>
            <textarea
              id="demo-message"
              rows={4}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Self-hosted requirements, which agents your team uses, and what's blocking adoption today."
              required
            />
          </div>

          <button type="submit" className="btn btn-primary demo-submit">
            Request a demo
            <I.ArrowRight className="ico ico-sm" />
          </button>
        </form>
      )}
    </>
  );
}
