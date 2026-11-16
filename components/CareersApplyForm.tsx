"use client";

import { useState } from "react";

/* The application form on a careers role page. Posts to /api/careers-apply (honeypot + minimum fill time + rate limits
   on the server). The sample post is the one task we ask for instead of a cover letter. */

const YEARS = ["1st year", "2nd year", "3rd year", "4th year", "5th year", "Postgraduate", "Graduated"];
const POST_MAX = 3000;

type Props = { role: string; roleTitle: string };

export default function CareersApplyForm({ role, roleTitle }: Props) {
  const [f, setF] = useState({ name: "", email: "", phone: "", college: "", year: "", linkedin: "", samples: "", post: "", why: "" });
  const [honey, setHoney] = useState("");
  const [loadedAt] = useState(() => Date.now());
  const [state, setState] = useState<"idle" | "sending" | "done">("idle");
  const [err, setErr] = useState("");
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setF({ ...f, [k]: e.target.value });

  async function send() {
    setErr("");
    if (!f.name.trim() || !f.email.trim() || !f.college.trim() || !f.year || !f.post.trim()) {
      setErr("Please fill in your name, email, college, year and the sample post.");
      return;
    }
    if (f.post.trim().length < 200) { setErr("The sample post looks very short — write the post you'd really publish (at least 200 characters)."); return; }
    setState("sending");
    try {
      const r = await fetch("/api/careers-apply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...f, role, website: honey, loadedAt }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { setState("idle"); setErr(j.error || "Something went wrong. Please try again."); return; }
      setState("done");
    } catch {
      setState("idle");
      setErr("Couldn't send your application — check your connection and try again.");
    }
  }

  if (state === "done") {
    return (
      <div className="careers-done" role="status">
        <span className="careers-done-check" aria-hidden="true">✓</span>
        <div>
          <b>Application sent.</b>
          <p>Thanks for applying for {roleTitle}. We read every application and you&apos;ll hear from us within a week. A copy is on its way to your inbox.</p>
        </div>
      </div>
    );
  }

  return (
    <form className="careers-form" onSubmit={(e) => { e.preventDefault(); send(); }} noValidate>
      <div className="careers-row">
        <label>Full name<input value={f.name} onChange={set("name")} maxLength={100} autoComplete="name" required /></label>
        <label>Email<input type="email" value={f.email} onChange={set("email")} maxLength={254} autoComplete="email" required /></label>
      </div>
      <div className="careers-row">
        <label>Phone <em>(optional)</em><input type="tel" value={f.phone} onChange={set("phone")} maxLength={20} autoComplete="tel" /></label>
        <label>Year
          <select value={f.year} onChange={set("year")} required>
            <option value="">Choose…</option>
            {YEARS.map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
        </label>
      </div>
      <label>College &amp; course<input value={f.college} onChange={set("college")} maxLength={160} placeholder="e.g. Christ University, BA Journalism" required /></label>
      <label>LinkedIn profile <em>(optional)</em><input type="url" value={f.linkedin} onChange={set("linkedin")} maxLength={300} placeholder="https://www.linkedin.com/in/…" /></label>
      <label>Anything you&apos;ve written <em>(optional — links to posts, a blog, a portfolio)</em>
        <textarea value={f.samples} onChange={set("samples")} maxLength={1000} rows={2} />
      </label>
      <label>Your sample post about Kryex Code
        <span className="careers-hint">Try it first, then write the LinkedIn post you&apos;d publish: what you tried, what surprised you, why a developer should care. No filler.</span>
        <textarea value={f.post} onChange={set("post")} maxLength={POST_MAX} rows={9} required />
        <span className={`careers-count${f.post.length > POST_MAX - 200 ? " near" : ""}`}>{f.post.length.toLocaleString()} / {POST_MAX.toLocaleString()}</span>
      </label>
      <label>Why this role? <em>(optional, a few lines)</em>
        <textarea value={f.why} onChange={set("why")} maxLength={800} rows={3} />
      </label>
      <input className="careers-hp" type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" value={honey} onChange={(e) => setHoney(e.target.value)} />
      {err && <p className="careers-err" role="alert">{err}</p>}
      <button className="btn btn-primary careers-submit" type="submit" disabled={state === "sending"}>
        {state === "sending" ? "Sending…" : "Send application"}
      </button>
      <p className="careers-privacy">We use what you send only to consider your application, and delete it within 6 months if we don&apos;t hire you.</p>
    </form>
  );
}
