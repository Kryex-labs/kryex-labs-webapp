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
  const [sent, setSent] = useState(false);
  const [toast, setToast] = useState(false);
  const [sentEmail, setSentEmail] = useState("");

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(false), 5000);
    return () => clearTimeout(t);
  }, [toast]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (sent) return;

    const payload = { name, email, company, message };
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
